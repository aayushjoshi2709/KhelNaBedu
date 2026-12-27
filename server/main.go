package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"os/signal"
	"regexp"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
)

type App struct {
	db     *sql.DB
	rdb    *redis.Client
	secret []byte
	hub    *Hub
}

type User struct {
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	Wins     int    `json:"wins"`
	Played   int    `json:"played"`
	AdFree   bool   `json:"adFree"`
	Email    string `json:"email"`
	Verified bool   `json:"verified"`
	// Progress: see rewards.go.
	XP      int  `json:"xp"`
	Level   int  `json:"level"`
	LevelAt int  `json:"levelAt"` // XP where this level started
	NextAt  int  `json:"nextAt"`  // XP where the next level starts
	Streak  int  `json:"streak"`  // days in a row, 0 if it has lapsed
	Today   bool `json:"today"`   // already played today
	Gain    int  `json:"gain"`    // XP from the last finished game
	Bonus   int  `json:"bonus"`   // the lucky part of that
}

// progressCols are selected after the other user columns and read by progress.
const progressCols = `, xp, streak, coalesce(last_play::text, ''), last_gain, last_bonus`

// progress fills the derived progress fields from the stored ones.
func (u *User) progress(streak int, last string) {
	u.Level, u.LevelAt, u.NextAt = levelOf(u.XP)
	day := today()
	u.Streak, u.Today = shownStreak(streak, last, day), last == day
}

type claims struct {
	UID  int64  `json:"uid"`
	Name string `json:"name"`
	Exp  int64  `json:"exp"`
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

// Configuration comes from the environment so the same binary runs as one
// instance on a laptop or as many behind a load balancer:
//
//	PORT           listen port (default 8080)
//	DATABASE_URL   Postgres, shared by all instances
//	REDIS_URL      Redis, shared by all instances
//	JWT_SECRET     token signing key, must be the same on every instance
//	TURN_URL, TURN_USER, TURN_PASS   optional TURN relay for voice
//	DEV_PURCHASES  set to 1 to grant purchases without store verification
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
	if err := migrate(db); err != nil {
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

	app := &App{db: db, rdb: rdb, secret: []byte(secret), hub: newHub(rdb)}
	app.hub.onResult = app.recordResult
	app.hub.areFriends = app.areFriends
	app.hub.blocked = app.blockedWith

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", app.health)
	mux.HandleFunc("GET /api/config", app.config)
	mux.HandleFunc("POST /api/register", app.register)
	mux.HandleFunc("POST /api/login", app.login)
	mux.HandleFunc("GET /api/me", app.me)
	mux.HandleFunc("GET /api/games", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, games) })
	mux.HandleFunc("GET /api/rooms", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, app.hub.list()) })
	mux.HandleFunc("GET /api/leaderboard", app.leaderboard)
	mux.HandleFunc("GET /api/missions", app.missions)
	mux.HandleFunc("POST /api/purchase", app.purchase)
	mux.HandleFunc("GET /api/friends", app.friends)
	mux.HandleFunc("POST /api/friends/add", app.friendAdd)
	mux.HandleFunc("POST /api/friends/remove", app.friendRemove)
	mux.HandleFunc("POST /api/friends/fav", app.friendFav)
	mux.HandleFunc("GET /api/blocks", app.blocks)
	mux.HandleFunc("POST /api/block", app.block)
	mux.HandleFunc("POST /api/unblock", app.unblock)
	mux.HandleFunc("POST /api/oauth", app.oauth)
	mux.HandleFunc("POST /api/password/forgot", app.passwordForgot)
	mux.HandleFunc("POST /api/password/reset", app.passwordReset)
	mux.HandleFunc("POST /api/password/change", app.passwordChange)
	mux.HandleFunc("POST /api/verify", app.verifyEmail)
	mux.HandleFunc("POST /api/verify/resend", app.resendCode)
	mux.HandleFunc("GET /ws", app.ws)

	srv := &http.Server{Addr: ":" + env("PORT", "8080"), Handler: cors(mux), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		log.Printf("instance %s listening on %s", app.hub.inst, srv.Addr)
		if err := srv.ListenAndServe(); err != http.ErrServerClosed {
			log.Fatal(err)
		}
	}()

	// On scale-down the platform sends SIGTERM: stop taking traffic, hand
	// players over to the other instances, then exit.
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGTERM, syscall.SIGINT)
	<-stop
	log.Printf("instance %s draining", app.hub.inst)
	app.hub.drain()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	srv.Shutdown(ctx)
}

// migrate creates the schema. The advisory lock stops instances that start
// together from racing each other.
func migrate(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`SELECT pg_advisory_xact_lock(726354)`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS users (
		id BIGSERIAL PRIMARY KEY,
		username TEXT NOT NULL,
		pass TEXT NOT NULL,
		wins INTEGER NOT NULL DEFAULT 0,
		played INTEGER NOT NULL DEFAULT 0,
		ad_free BOOLEAN NOT NULL DEFAULT FALSE,
		created TIMESTAMPTZ NOT NULL DEFAULT now())`); err != nil {
		return err
	}
	// Accounts made before email verification existed count as verified.
	if _, err := tx.Exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT,
		ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT TRUE`); err != nil {
		return err
	}
	if _, err := tx.Exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS streak INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS last_play DATE,
		ADD COLUMN IF NOT EXISTS last_gain INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS last_bonus INTEGER NOT NULL DEFAULT 0`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS identities (
		provider TEXT NOT NULL,
		sub TEXT NOT NULL,
		user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		created TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (provider, sub))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower ON users (lower(email)) WHERE email IS NOT NULL`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS users_wins ON users (wins DESC) WHERE played > 0`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS friends (
		a BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		b BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		accepted BOOLEAN NOT NULL DEFAULT FALSE,
		created TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (a, b))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS friends_b ON friends (b)`); err != nil {
		return err
	}
	// fav_a: a marked b as a favourite; fav_b: b marked a.
	if _, err := tx.Exec(`ALTER TABLE friends ADD COLUMN IF NOT EXISTS fav_a BOOLEAN NOT NULL DEFAULT FALSE,
		ADD COLUMN IF NOT EXISTS fav_b BOOLEAN NOT NULL DEFAULT FALSE`); err != nil {
		return err
	}
	// Friend streak: days in a row the two played a game together.
	if _, err := tx.Exec(`ALTER TABLE friends ADD COLUMN IF NOT EXISTS streak INT NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS last_play DATE`); err != nil {
		return err
	}
	// daily: what a player did on one day, for the daily missions.
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS daily (
		uid BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		day DATE NOT NULL,
		games INT NOT NULL DEFAULT 0, people INT NOT NULL DEFAULT 0,
		friend INT NOT NULL DEFAULT 0, wins INT NOT NULL DEFAULT 0,
		PRIMARY KEY (uid, day))`); err != nil {
		return err
	}
	// recent: who a player last finished a game with, newest first on Home.
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS recent (
		a BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		b BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		at TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (a, b))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS blocks (
		a BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		b BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		created TIMESTAMPTZ NOT NULL DEFAULT now(),
		PRIMARY KEY (a, b))`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE INDEX IF NOT EXISTS blocks_b ON blocks (b)`); err != nil {
		return err
	}
	if _, err := tx.Exec(`CREATE TABLE IF NOT EXISTS reports (
		id BIGSERIAL PRIMARY KEY,
		by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		about BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		reason TEXT NOT NULL,
		created TIMESTAMPTZ NOT NULL DEFAULT now())`); err != nil {
		return err
	}
	return tx.Commit()
}

// health is for the load balancer: a draining instance reports unhealthy so
// no new connections are routed to it.
func (a *App) health(w http.ResponseWriter, r *http.Request) {
	if a.hub.draining.Load() {
		fail(w, 503, "draining")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if a.db.PingContext(ctx) != nil || a.rdb.Ping(ctx).Err() != nil {
		fail(w, 503, "dependency down")
		return
	}
	writeJSON(w, 200, map[string]string{"status": "ok", "instance": a.hub.inst})
}

// config tells clients how to set up voice. Phones on mobile data usually
// cannot reach each other directly, so production needs a TURN relay.
func (a *App) config(w http.ResponseWriter, r *http.Request) {
	ice := []map[string]any{{"urls": env("STUN_URL", "stun:stun.l.google.com:19302")}}
	if u := os.Getenv("TURN_URL"); u != "" {
		ice = append(ice, map[string]any{"urls": u, "username": os.Getenv("TURN_USER"), "credential": os.Getenv("TURN_PASS")})
	}
	writeJSON(w, 200, map[string]any{"iceServers": ice, "signIn": append([]string{}, oauthProviders()...)})
}

func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(204)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

// ---- tokens ----

func (a *App) sign(uid int64, name string) string {
	p, _ := json.Marshal(claims{uid, name, time.Now().Add(30 * 24 * time.Hour).Unix()})
	body := base64.RawURLEncoding.EncodeToString(p)
	return body + "." + a.mac(body)
}

func (a *App) mac(body string) string {
	m := hmac.New(sha256.New, a.secret)
	m.Write([]byte(body))
	return base64.RawURLEncoding.EncodeToString(m.Sum(nil))
}

func (a *App) verify(tok string) (claims, bool) {
	var c claims
	body, sig, ok := strings.Cut(tok, ".")
	if !ok || !hmac.Equal([]byte(sig), []byte(a.mac(body))) {
		return c, false
	}
	raw, err := base64.RawURLEncoding.DecodeString(body)
	if err != nil || json.Unmarshal(raw, &c) != nil || c.Exp < time.Now().Unix() {
		return c, false
	}
	return c, true
}

func (a *App) auth(r *http.Request) (claims, bool) {
	tok := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if tok == "" {
		tok = r.URL.Query().Get("token")
	}
	return a.verify(tok)
}

// ---- accounts ----

var nameRe = regexp.MustCompile(`^[A-Za-z0-9_]{3,16}$`)

type credentials struct {
	Email    string `json:"email"`
	Username string `json:"username"`
	Password string `json:"password"`
}

func (a *App) register(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if json.NewDecoder(r.Body).Decode(&c) != nil {
		fail(w, 400, "Bad request")
		return
	}
	c.Username = strings.TrimSpace(c.Username)
	if !nameRe.MatchString(c.Username) {
		fail(w, 400, "Username must be 3-16 letters, numbers or _")
		return
	}
	if len(c.Password) < 6 || len(c.Password) > 72 {
		fail(w, 400, "Password must be 6-72 characters")
		return
	}
	c.Email = strings.ToLower(strings.TrimSpace(c.Email))
	if !validEmail(c.Email) {
		fail(w, 400, "Enter a real email address")
		return
	}
	var n int
	a.db.QueryRow(`SELECT count(*) FROM users WHERE lower(username) = lower($1)`, c.Username).Scan(&n)
	if n > 0 {
		fail(w, 409, "That username is taken")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(c.Password), bcrypt.DefaultCost)
	if err != nil {
		fail(w, 500, "Could not create account")
		return
	}
	var id int64
	if a.db.QueryRow(`INSERT INTO users (username, pass, email, verified) VALUES ($1, $2, $3, FALSE) RETURNING id`,
		c.Username, string(hash), c.Email).Scan(&id) != nil {
		fail(w, 409, "That email already has an account. Log in instead")
		return
	}
	if err := a.sendCode(id, c.Email); err != nil {
		log.Printf("send code: %v", err)
	}
	writeJSON(w, 200, map[string]any{"token": a.sign(id, c.Username), "user": User{ID: id, Name: c.Username, Email: c.Email, Level: 1, NextAt: 50}})
}

func (a *App) login(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if json.NewDecoder(r.Body).Decode(&c) != nil {
		fail(w, 400, "Bad request")
		return
	}
	var u User
	var hash, last string
	var streak int
	err := a.db.QueryRow(`SELECT id, username, pass, wins, played, ad_free, coalesce(email, ''), verified`+progressCols+` FROM users WHERE lower(username) = lower($1)`,
		strings.TrimSpace(c.Username)).Scan(&u.ID, &u.Name, &hash, &u.Wins, &u.Played, &u.AdFree, &u.Email, &u.Verified, &u.XP, &streak, &last, &u.Gain, &u.Bonus)
	u.progress(streak, last)
	if err != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(c.Password)) != nil {
		fail(w, 401, "Wrong username or password")
		return
	}
	writeJSON(w, 200, map[string]any{"token": a.sign(u.ID, u.Name), "user": u})
}

func (a *App) me(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	u, err := a.user(c.UID)
	if err != nil {
		fail(w, 401, "Please log in again")
		return
	}
	writeJSON(w, 200, u)
}

func (a *App) user(id int64) (User, error) {
	var u User
	var last string
	var streak int
	err := a.db.QueryRow(`SELECT id, username, wins, played, ad_free, coalesce(email, ''), verified`+progressCols+` FROM users WHERE id = $1`, id).
		Scan(&u.ID, &u.Name, &u.Wins, &u.Played, &u.AdFree, &u.Email, &u.Verified, &u.XP, &streak, &last, &u.Gain, &u.Bonus)
	u.progress(streak, last)
	return u, err
}

// purchase unlocks the ad-free upgrade for the signed-in account.
//
// Real money must never be trusted from the client: a production build has to
// check the store purchase token with Google Play (or Apple) before granting.
// That check is not wired yet, so outside DEV_PURCHASES=1 this refuses.
func (a *App) purchase(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var in struct {
		Product string `json:"product"`
		Token   string `json:"token"`
	}
	if json.NewDecoder(r.Body).Decode(&in) != nil || in.Product != "remove_ads" {
		fail(w, 400, "Unknown product")
		return
	}
	if os.Getenv("DEV_PURCHASES") != "1" {
		fail(w, 501, "Purchases are not set up on this server yet")
		return
	}
	if _, err := a.db.Exec(`UPDATE users SET ad_free = TRUE WHERE id = $1`, c.UID); err != nil {
		fail(w, 500, "Could not save the purchase")
		return
	}
	u, _ := a.user(c.UID)
	writeJSON(w, 200, u)
}

func (a *App) leaderboard(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(`SELECT id, username, wins, played, ad_free FROM users
		WHERE played > 0 ORDER BY wins DESC, played ASC LIMIT 20`)
	if err != nil {
		fail(w, 500, "Could not load leaderboard")
		return
	}
	defer rows.Close()
	out := []User{}
	for rows.Next() {
		var u User
		if rows.Scan(&u.ID, &u.Name, &u.Wins, &u.Played, &u.AdFree) == nil {
			out = append(out, u)
		}
	}
	writeJSON(w, 200, out)
}

// ---- websocket ----

var upgrader = websocket.Upgrader{
	ReadBufferSize:  4096,
	WriteBufferSize: 4096,
	CheckOrigin:     func(*http.Request) bool { return true },
}

func (a *App) ws(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	if u, err := a.user(c.UID); err != nil || !u.Verified {
		fail(w, 403, "Confirm your email first")
		return
	}
	if a.hub.draining.Load() {
		fail(w, 503, "Server is restarting, reconnect")
		return
	}
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	cl := &Client{id: c.UID, name: c.Name, cid: randID(8), conn: conn, send: make(chan []byte, 128), hub: a.hub}
	a.hub.conns.Add(1)
	a.hub.register(cl)
	go cl.writePump()
	cl.readPump()
}
