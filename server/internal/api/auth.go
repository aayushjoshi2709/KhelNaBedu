package api

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"log"
	"net/http"
	"regexp"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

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

// auth is the caller of a request: a good token for an account that is still
// there.
func (a *App) auth(r *http.Request) (claims, bool) {
	tok := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	if tok == "" {
		tok = r.URL.Query().Get("token")
	}
	c, ok := a.verify(tok)
	return c, ok && a.exists(c.UID)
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
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&c) != nil {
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
	sent := true
	if err := a.sendCode(id, c.Email); err != nil {
		log.Printf("send code: %v", err)
		sent = false // the app must not say one is on its way
	}
	writeJSON(w, 200, map[string]any{"token": a.sign(id, c.Username), "codeSent": sent,
		"user": User{ID: id, Name: c.Username, Email: c.Email, Level: 1, NextAt: 50}})
}

func (a *App) login(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&c) != nil {
		fail(w, 400, "Bad request")
		return
	}
	var u User
	var hash, last string
	var streak int
	// The box takes a username or an email address. The field keeps its old name
	// for the apps already installed. No account is id 0.
	id, _, _ := a.findLogin(c.Username)
	tries := a.loginKey(id, c.Username)
	wait, err := a.passTry(r.Context(), tries)
	if err != nil {
		log.Printf("log in: %v", err)
		fail(w, 500, "Could not log you in. Try again")
		return
	}
	if wait > 0 {
		tooManyTries(w, wait, otherWayIn(c.Username))
		return
	}
	err = a.db.QueryRow(`SELECT id, username, pass, wins, played, ad_free, coalesce(email, ''), verified`+progressCols+` FROM users WHERE id = $1`,
		id).Scan(&u.ID, &u.Name, &hash, &u.Wins, &u.Played, &u.AdFree, &u.Email, &u.Verified, &u.XP, &streak, &last, &u.Gain, &u.Bonus, &u.Coins, &u.Frame, &u.Freezes)
	u.progress(streak, last)
	if err != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(c.Password)) != nil {
		fail(w, 401, "Wrong username, email or password")
		return
	}
	a.passForget(tries)
	writeJSON(w, 200, map[string]any{"token": a.sign(u.ID, u.Name), "user": u})
}
