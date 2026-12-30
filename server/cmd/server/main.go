// Command server runs one KhelNaBedu backend instance.
//
// Configuration comes from the environment so the same binary runs as one
// instance on a laptop or as many behind a load balancer:
//
//	PORT           listen port (default 8080)
//	DATABASE_URL   Postgres, shared by all instances
//	REDIS_URL      Redis, shared by all instances
//	JWT_SECRET     token signing key, must be the same on every instance
//	TURN_URL       optional TURN relay for voice, e.g. turn:203.0.113.7:3478
//	TURN_SECRET    the relay's secret (coturn --static-auth-secret), used to
//	               give each signed-in player a short-lived login for it
//	DEV_PURCHASES  set to 1 to grant purchases without store verification
//	ADS_ENABLED    set to 1 to show ads in the phone apps (default off)
//	DELETED_KEEP_DAYS  how long sign-up details of a deleted account are
//	                   kept (default 180, 0 keeps none)
package main

import (
	"context"
	"database/sql"
	"gameroom/server/internal/api"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/redis/go-redis/v9"
)

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func main() {
	secret := os.Getenv("JWT_SECRET")
	if len(secret) < 16 {
		log.Fatal("JWT_SECRET must be set (16+ characters) and identical on every instance")
	}

	db, err := sql.Open("pgx", env("DATABASE_URL", "postgres://localhost:5432/gameroom?sslmode=disable"))
	if err != nil {
		log.Fatal(err)
	}
	maxConns, _ := strconv.Atoi(env("DB_MAX_CONNS", "10"))
	db.SetMaxOpenConns(maxConns)
	db.SetMaxIdleConns(maxConns)
	if err := api.Migrate(db); err != nil {
		log.Fatalf("database: %v", err)
	}

	opt, err := redis.ParseURL(env("REDIS_URL", "redis://localhost:6379/0"))
	if err != nil {
		log.Fatalf("REDIS_URL: %v", err)
	}
	rdb := redis.NewClient(opt)
	if err := rdb.Ping(context.Background()).Err(); err != nil {
		log.Fatalf("redis: %v", err)
	}

	app := api.New(db, rdb, []byte(secret))

	// India's IT Rules 2021, rule 3(1)(h), ask for registration details to be
	// kept 180 days after an account goes: say so if told to keep them less.
	if n, err := strconv.Atoi(env("DELETED_KEEP_DAYS", "")); err == nil && n >= 0 && n < 180 {
		log.Printf("warning: DELETED_KEEP_DAYS=%d is under the 180 days India's IT Rules ask for", n)
	}
	if why := api.AppleRevokeProblem(); why != "" {
		log.Printf("warning: Sign in with Apple is on, but deleting an account will not withdraw Apple's access: %s", why)
	}
	if os.Getenv("TURN_URL") != "" && os.Getenv("TURN_SECRET") == "" {
		log.Print("warning: TURN_URL is set but TURN_SECRET is not, so voice gets no relay")
	}

	// What was set aside from deleted accounts, and the record of who played
	// together, are erased once their time is up.
	go func() {
		for {
			if err := app.PurgeDeleted(); err != nil {
				log.Printf("purge deleted accounts: %v", err)
			}
			if err := app.PurgePairs(); err != nil {
				log.Printf("purge games played together: %v", err)
			}
			time.Sleep(6 * time.Hour)
		}
	}()

	srv := &http.Server{Addr: ":" + env("PORT", "8080"), Handler: app.Handler(), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		log.Printf("instance %s listening on %s", app.Hub().Inst(), srv.Addr)
		if err := srv.ListenAndServe(); err != http.ErrServerClosed {
			log.Fatal(err)
		}
	}()

	// On scale-down the platform sends SIGTERM: stop taking traffic, hand
	// players over to the other instances, then exit.
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGTERM, syscall.SIGINT)
	<-stop
	log.Printf("instance %s draining", app.Hub().Inst())
	app.Hub().Drain()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	srv.Shutdown(ctx)
	app.WaitForMail(ctx)
}
