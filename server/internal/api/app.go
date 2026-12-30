package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"gameroom/server/internal/games"
	"gameroom/server/internal/realtime"
	"log"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/redis/go-redis/v9"
)

type App struct {
	db     *sql.DB
	rdb    *redis.Client
	secret []byte
	hub    *realtime.Hub

	mailing *sync.WaitGroup // codes still on their way out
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
	// Games counts every game recorded for the player, practice included.
	// It moves exactly when a game is paid, which is how the app knows that
	// Gain belongs to the game that just ended. Only /api/me fills it.
	Games int `json:"games"`
	// Coins are earned with XP and spent in the shop: see shop.go.
	Coins   int    `json:"coins"`
	Frame   string `json:"frame"`   // the avatar frame being worn, "" for none
	Freezes int    `json:"freezes"` // streak freezes held: each covers one missed day
}

// progressCols are selected after the other user columns and read by progress.
const progressCols = `, xp, streak, coalesce(last_play::text, ''), last_gain, last_bonus, coins, frame, freezes`

// progress fills the derived progress fields from the stored ones.
func (u *User) progress(streak int, last string) {
	u.Level, u.LevelAt, u.NextAt = levelOf(u.XP)
	day := today()
	covered, _ := frozen(last, day, u.Freezes)
	u.Streak, u.Today = shownStreak(streak, covered, day), last == day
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

// New wires the HTTP side to the live tables.
func New(db *sql.DB, rdb *redis.Client, secret []byte) *App {
	a := &App{db: db, rdb: rdb, secret: secret, hub: realtime.NewHub(rdb), mailing: &sync.WaitGroup{}}
	a.hub.OnResult = a.recordResult
	a.hub.AreFriends = a.areFriends
	a.hub.Notify = a.notify
	a.hub.Blocked = a.blockedWith
	a.hub.Frame = a.frameOf
	a.hub.Exists = a.exists
	a.hub.Hidden = a.appearsOffline
	a.hub.Opened = a.inviteOpened
	return a
}

// Hub is the live side: tables and connections.
func (a *App) Hub() *realtime.Hub { return a.hub }

// Handler serves every route.
func (a *App) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", a.health)
	mux.HandleFunc("GET /api/config", a.config)
	mux.HandleFunc("POST /api/register", a.register)
	mux.HandleFunc("POST /api/login", a.login)
	mux.HandleFunc("GET /api/me", a.me)
	mux.HandleFunc("GET /api/games", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, games.All) })
	mux.HandleFunc("GET /api/rooms", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, a.hub.List()) })
	mux.HandleFunc("GET /api/leaderboard", a.leaderboard)
	mux.HandleFunc("GET /api/missions", a.missions)
	mux.HandleFunc("GET /api/week", a.weekly)
	mux.HandleFunc("POST /api/purchase", a.purchase)
	mux.HandleFunc("GET /api/friends", a.friends)
	mux.HandleFunc("POST /api/friends/add", a.friendAdd)
	mux.HandleFunc("POST /api/friends/remove", a.friendRemove)
	mux.HandleFunc("POST /api/friends/fav", a.friendFav)
	mux.HandleFunc("GET /api/blocks", a.blocks)
	mux.HandleFunc("POST /api/block", a.block)
	mux.HandleFunc("POST /api/unblock", a.unblock)
	mux.HandleFunc("POST /api/oauth", a.oauth)
	mux.HandleFunc("POST /api/password/forgot", a.passwordForgot)
	mux.HandleFunc("POST /api/password/reset", a.passwordReset)
	mux.HandleFunc("POST /api/password/change", a.passwordChange)
	mux.HandleFunc("POST /api/verify", a.verifyEmail)
	mux.HandleFunc("POST /api/verify/resend", a.resendCode)
	mux.HandleFunc("POST /api/push/register", a.pushRegister)
	mux.HandleFunc("POST /api/push/subscribe", a.authed(a.pushSubscribe))
	mux.HandleFunc("POST /api/push/unregister", a.pushUnregister)
	mux.HandleFunc("GET /api/account/delete", a.authed(a.deletionAsk))
	mux.HandleFunc("POST /api/account/delete", a.authed(a.deleteAccount))
	mux.HandleFunc("GET /api/settings", a.authed(a.getSettings))
	mux.HandleFunc("POST /api/settings", a.authed(a.setSettings))
	mux.HandleFunc("GET /api/shop", a.authed(a.shop))
	mux.HandleFunc("POST /api/shop/buy", a.authed(a.shopBuy))
	mux.HandleFunc("POST /api/shop/wear", a.authed(a.shopWear))
	mux.HandleFunc("POST /api/shop/freeze", a.authed(a.shopFreeze))
	mux.HandleFunc("GET /ws", a.ws)
	return cors(mux)
}

// health is for the load balancer: a draining instance reports unhealthy so
// no new connections are routed to it.
func (a *App) health(w http.ResponseWriter, r *http.Request) {
	if a.hub.Draining() {
		fail(w, 503, "draining")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if a.db.PingContext(ctx) != nil || a.rdb.Ping(ctx).Err() != nil {
		fail(w, 503, "dependency down")
		return
	}
	writeJSON(w, 200, map[string]string{"status": "ok", "instance": a.hub.Inst()})
}

// adsOn is the switch for ads in the apps: off unless ADS_ENABLED says
// otherwise. The apps ask when they start and on reconnect, so switching ads on
// needs no new build of them. The published web app has no ad network and draws
// none either way.
func adsOn() bool {
	on, _ := strconv.ParseBool(os.Getenv("ADS_ENABLED"))
	return on
}

// config tells clients which optional parts are on and how to set up voice.
// Phones on mobile data usually cannot reach each other directly, so production
// needs a TURN relay. Anyone may ask, but only a signed-in player is given a
// login for it (see turn.go).
func (a *App) config(w http.ResponseWriter, r *http.Request) {
	ice := []map[string]any{{"urls": env("STUN_URL", "stun:stun.l.google.com:19302")}}
	out := map[string]any{"signIn": append([]string{}, oauthProviders()...), "keepDays": keepDays(), "ads": adsOn()}
	if pushURL() != "off" {
		out["webPush"] = a.sitePublicKey() // what a browser subscribes with
	}
	if relay, ok := a.relay(r); ok {
		ice = append(ice, relay)
		out["turnTtl"] = int(turnTTL / time.Second) // seconds the login lasts
	}
	out["iceServers"] = ice
	w.Header().Set("Cache-Control", "no-store") // it can carry a login
	writeJSON(w, 200, out)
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

// accountIsGone is what /api/me says of a login still in date for an account
// that is not there: the app then forgets the name too (GONE in api.ts).
const accountIsGone = "This account has been deleted"

func (a *App) me(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		why := "Please log in again"
		// Only a token that is ours and in date gets this far with a name in it.
		if c.UID != 0 && c.Exp >= time.Now().Unix() {
			why = accountIsGone
		}
		fail(w, 401, why)
		return
	}
	// The app forgets its login on 401: a fault on our side must not read as one.
	u, err := a.user(c.UID)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		fail(w, 401, accountIsGone)
		return
	case err != nil:
		log.Printf("me %d: %v", c.UID, err)
		fail(w, 503, "Could not load your account")
		return
	}
	writeJSON(w, 200, u)
}

func (a *App) user(id int64) (User, error) {
	var u User
	var last string
	var streak int
	// One statement, so the count of games and what the last one earned are
	// always from the same moment: the app takes a higher count to mean that
	// the gain it came with belongs to the game that just ended.
	err := a.db.QueryRow(`SELECT id, username, wins, played, ad_free, coalesce(email, ''), verified`+progressCols+`,
		(SELECT COALESCE(SUM(games), 0) FROM daily WHERE uid = users.id) FROM users WHERE id = $1`, id).
		Scan(&u.ID, &u.Name, &u.Wins, &u.Played, &u.AdFree, &u.Email, &u.Verified, &u.XP, &streak, &last, &u.Gain, &u.Bonus, &u.Coins, &u.Frame, &u.Freezes, &u.Games)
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
		fail(w, 501, "You can't buy this yet. Try again later")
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
	// Public: nothing here about who has paid.
	rows, err := a.db.Query(`SELECT id, username, wins, played FROM users
		WHERE played > 0 ORDER BY wins DESC, played ASC LIMIT 20`)
	if err != nil {
		fail(w, 500, "Could not load leaderboard")
		return
	}
	defer rows.Close()
	out := []User{}
	for rows.Next() {
		var u User
		if rows.Scan(&u.ID, &u.Name, &u.Wins, &u.Played) == nil {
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
	if a.hub.Draining() {
		fail(w, 503, "Server is restarting, reconnect")
		return
	}
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	a.hub.Serve(conn, c.UID, c.Name, r.URL.Query().Get("away") == "1")
}
