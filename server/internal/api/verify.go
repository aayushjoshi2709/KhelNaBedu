package api

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"log"
	"math/big"
	"net/http"
	"regexp"
	"strings"
	"time"
)

// Email verification. A new account gets a six-digit code by email and
// cannot play until it is confirmed. Codes live in Redis so any instance can
// check them.

const (
	codeTTL     = 10 * time.Minute
	codeResend  = 30 * time.Second
	codeMaxTry  = 5
	keyCode     = "gr:vc:%d"  // the code
	keyCodeTry  = "gr:vct:%d" // wrong guesses for the current code
	keyCodeGate = "gr:vcg:%d" // resend rate limit
)

// None of the characters a mail service may read as a list, a name or a
// comment, and no dot at the end: those would let one victim's address sign up
// any number of accounts.
var emailRe = regexp.MustCompile(`^[^@\s,;:<>()\[\]"\\]+@[^@\s,;:<>()\[\]"\\]+\.[^@\s,;:<>()\[\]"\\.]{2,}$`)

func validEmail(e string) bool { return len(e) <= 254 && emailRe.MatchString(e) }

func newCode() string {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		panic(err)
	}
	return fmt.Sprintf("%06d", n.Int64())
}

// sendCode makes a fresh code for the account and emails it (see mailCode).
func (a *App) sendCode(uid int64, email string) error {
	ctx := context.Background()
	ok, err := a.rdb.SetNX(ctx, fmt.Sprintf(keyCodeGate, uid), 1, codeResend).Result()
	if err != nil {
		return err
	}
	if !ok {
		return errTooSoon
	}
	return a.sendNewCode(ctx, mailSignUp, email, fmt.Sprintf(keyCode, uid), fmt.Sprintf(keyCodeTry, uid), "confirmation")
}

var errTooSoon = fmt.Errorf("wait")

func (a *App) verifyEmail(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var in struct {
		Code string `json:"code"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&in) != nil {
		fail(w, 400, "Bad request")
		return
	}
	ctx := r.Context()
	tries, err := a.countTry(ctx, fmt.Sprintf(keyCodeTry, c.UID), codeTTL)
	if err != nil {
		log.Printf("verify %d: %v", c.UID, err)
		fail(w, 500, "Could not check the code. Try again")
		return
	}
	if tries > codeMaxTry {
		a.rdb.Del(ctx, fmt.Sprintf(keyCode, c.UID))
		fail(w, 429, "Too many wrong codes. Ask for a new code")
		return
	}
	want, err := a.rdb.Get(ctx, fmt.Sprintf(keyCode, c.UID)).Result()
	if err != nil {
		fail(w, 400, "That code has expired. Ask for a new code")
		return
	}
	if subtle.ConstantTimeCompare([]byte(want), []byte(strings.TrimSpace(in.Code))) != 1 {
		fail(w, 400, "That code is not right")
		return
	}
	if _, err := a.db.Exec(`UPDATE users SET verified = TRUE WHERE id = $1`, c.UID); err != nil {
		fail(w, 500, "Could not confirm. Try again")
		return
	}
	a.rdb.Del(ctx, fmt.Sprintf(keyCode, c.UID), fmt.Sprintf(keyCodeTry, c.UID))
	u, err := a.user(c.UID)
	if err != nil {
		fail(w, 500, "Could not confirm. Try again")
		return
	}
	writeJSON(w, 200, u)
}

func (a *App) resendCode(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	u, err := a.user(c.UID)
	if err == nil && u.Verified {
		fail(w, 400, "Already confirmed. Log out, then log in")
		return
	}
	if err != nil || u.Email == "" {
		fail(w, 400, "Could not send a code. Try again")
		return
	}
	switch err := a.sendCode(c.UID, u.Email); err {
	case nil:
		writeJSON(w, 200, map[string]any{"ok": true})
	case errTooSoon:
		fail(w, 429, "Wait a few seconds before asking again")
	case errMailLimit:
		fail(w, 429, "Too many codes sent today. Try again tomorrow")
	default:
		log.Printf("send code: %v", err)
		fail(w, 502, "Could not send the email. Try again")
	}
}

// countTry counts one guess against key and returns how many there have been.
// A guess counts even if the caller has hung up, and if Redis cannot count it
// that is an error: a limit that cannot be kept must not stand open.
func (a *App) countTry(ctx context.Context, key string, ttl time.Duration) (int64, error) {
	ctx = context.WithoutCancel(ctx)
	pipe := a.rdb.TxPipeline()
	n := pipe.Incr(ctx, key)
	pipe.ExpireNX(ctx, key, ttl)
	if _, err := pipe.Exec(ctx); err != nil {
		return 0, fmt.Errorf("count tries: %w", err)
	}
	return n.Val(), nil
}
