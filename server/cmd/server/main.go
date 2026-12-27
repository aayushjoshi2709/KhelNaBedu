// Command server runs one KhelNaBedu backend instance.
//
// Configuration comes from the environment so the same binary runs as one
// instance on a laptop or as many behind a load balancer:
//
//	PORT           listen port (default 8080)
//	DATABASE_URL   Postgres, shared by all instances
//	REDIS_URL      Redis, shared by all instances
//	JWT_SECRET     token signing key, must be the same on every instance
//	TURN_URL, TURN_USER, TURN_PASS   optional TURN relay for voice
//	DEV_PURCHASES  set to 1 to grant purchases without store verification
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
}
