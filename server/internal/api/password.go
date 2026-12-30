package api

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"

	"golang.org/x/crypto/bcrypt"
)

// Password reset by emailed code, and password change while logged in.

const (
	keyReset     = "gr:pr:%d"  // the reset code
	keyResetTry  = "gr:prt:%d" // wrong guesses for the current code
	keyResetGate = "gr:prg:%d" // resend rate limit
)

// findLogin looks an account up by username or email.
func (a *App) findLogin(login string) (id int64, email string, ok bool) {
	login = strings.TrimSpace(login)
	if login == "" {
		return 0, "", false
	}
	err := a.db.QueryRow(`SELECT id, coalesce(email, '') FROM users
		WHERE lower(username) = lower($1) OR lower(email) = lower($1) ORDER BY (lower(username) = lower($1)) DESC LIMIT 1`, login).Scan(&id, &email)
	return id, email, err == nil
}

// passwordForgot emails a reset code. The answer is the same whether or not
// the account exists, so it cannot be used to find out who has an account.
func (a *App) passwordForgot(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Login string `json:"login"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&in) != nil || strings.TrimSpace(in.Login) == "" {
		fail(w, 400, "Type your username or email")
		return
	}
	// The code is sent without the answer waiting for it. An account just
	// mailed is not mailed again, so a slower or faster answer would tell
	// whether the address typed goes with the username typed before it.
	if id, email, ok := a.findLogin(in.Login); ok && email != "" {
		ctx := context.WithoutCancel(r.Context())
		a.mailing.Add(1)
		go func() {
			defer a.mailing.Done()
			if err := a.sendReset(ctx, id, email); err != nil {
				log.Printf("send reset code: %v", err)
			}
		}()
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

// WaitForMail lets codes still on their way go before the server stops, for as
// long as ctx allows.
func (a *App) WaitForMail(ctx context.Context) {
	done := make(chan struct{})
	go func() { a.mailing.Wait(); close(done) }()
	select {
	case <-done:
	case <-ctx.Done():
	}
}

// sendReset emails a fresh reset code, unless one has only just gone or the
// inbox has had its codes for the day.
func (a *App) sendReset(ctx context.Context, id int64, email string) error {
	if fresh, err := a.rdb.SetNX(ctx, fmt.Sprintf(keyResetGate, id), 1, codeResend).Result(); err != nil || !fresh {
		return err
	}
	return a.sendNewCode(ctx, mailReset, email, fmt.Sprintf(keyReset, id), fmt.Sprintf(keyResetTry, id), "password reset")
}

// One answer to a wrong code, to a name nobody has and to too many tries. If
// they differed, a stranger could find which email goes with a username.
const badResetCode = "That code is wrong or too old. Check it, or go back for a new one"

func (a *App) passwordReset(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Login    string `json:"login"`
		Code     string `json:"code"`
		Password string `json:"password"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048)).Decode(&in) != nil {
		fail(w, 400, "Bad request")
		return
	}
	if len(in.Password) < 6 || len(in.Password) > 72 {
		fail(w, 400, "Password must be 6-72 characters")
		return
	}
	id, _, ok := a.findLogin(in.Login)
	if !ok {
		fail(w, 400, badResetCode)
		return
	}
	ctx := r.Context()
	tries, err := a.countTry(ctx, fmt.Sprintf(keyResetTry, id), codeTTL)
	if err != nil {
		log.Printf("reset %d: %v", id, err)
		fail(w, 500, "Could not check the code. Try again")
		return
	}
	if tries > codeMaxTry {
		a.rdb.Del(ctx, fmt.Sprintf(keyReset, id))
		fail(w, 400, badResetCode)
		return
	}
	want, err := a.rdb.Get(ctx, fmt.Sprintf(keyReset, id)).Result()
	if err != nil || subtle.ConstantTimeCompare([]byte(want), []byte(strings.TrimSpace(in.Code))) != 1 {
		fail(w, 400, badResetCode)
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		fail(w, 500, "Could not change the password. Try again")
		return
	}
	// The code came by email, so the email is confirmed too.
	if _, err := a.db.Exec(`UPDATE users SET pass = $2, verified = TRUE WHERE id = $1`, id, string(hash)); err != nil {
		fail(w, 500, "Could not change the password. Try again")
		return
	}
	a.rdb.Del(ctx, fmt.Sprintf(keyReset, id), fmt.Sprintf(keyResetTry, id))
	a.passForget(fmt.Sprintf(keyLoginName, id), fmt.Sprintf(keyLoginMail, id), fmt.Sprintf(keyChangeTry, id))
	u, err := a.user(id)
	if err != nil {
		fail(w, 500, "Could not change the password. Try again")
		return
	}
	writeJSON(w, 200, map[string]any{"token": a.sign(u.ID, u.Name), "user": u})
}

func (a *App) passwordChange(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var in struct {
		Current  string `json:"current"`
		Password string `json:"password"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048)).Decode(&in) != nil {
		fail(w, 400, "Bad request")
		return
	}
	if len(in.Password) < 6 || len(in.Password) > 72 {
		fail(w, 400, "New password must be 6-72 characters")
		return
	}
	var hash string
	if a.db.QueryRow(`SELECT pass FROM users WHERE id = $1`, c.UID).Scan(&hash) != nil {
		fail(w, 401, "Please log in again")
		return
	}
	// An account made with Google, Apple or Facebook has no password yet and
	// may set its first one without a current password.
	if hash != "" {
		// Someone holding the phone must not be able to find the password here.
		wait, err := a.passTry(r.Context(), fmt.Sprintf(keyChangeTry, c.UID))
		if err != nil {
			log.Printf("change password %d: %v", c.UID, err)
			fail(w, 500, "Could not change the password. Try again")
			return
		}
		if wait > 0 {
			tooManyTries(w, wait, "")
			return
		}
		if bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Current)) != nil {
			fail(w, 400, "Current password is not right")
			return
		}
	}
	next, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		fail(w, 500, "Could not change the password. Try again")
		return
	}
	if _, err := a.db.Exec(`UPDATE users SET pass = $2 WHERE id = $1`, c.UID, string(next)); err != nil {
		fail(w, 500, "Could not change the password. Try again")
		return
	}
	a.passForget(fmt.Sprintf(keyLoginName, c.UID), fmt.Sprintf(keyLoginMail, c.UID), fmt.Sprintf(keyChangeTry, c.UID))
	writeJSON(w, 200, map[string]any{"ok": true})
}
