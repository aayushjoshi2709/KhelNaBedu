package api

import (
	"crypto/hmac"
	"crypto/sha1"
	"encoding/base64"
	"net/http"
	"os"
	"strconv"
	"time"
)

// Logins for the voice relay (coturn, deploy/k8s/turn.yaml). There is no fixed
// password: each signed-in player gets their own, which lapses, and coturn
// checks it with the secret it shares with the backend (--use-auth-secret).

// turnTTL is how long a login lasts. coturn looks at the expiry only when a
// connection first asks for a relay, so a call already up carries on past it.
// The app asks for a new login halfway through.
const turnTTL = 6 * time.Hour

// turnLogin is a login in coturn's form: the name is "<expiry>:<user id>" and
// the password is the base64 HMAC-SHA1 of the name. coturn drops the expiry
// when it counts --user-quota, so the quota is per player however many logins
// they have been given.
func turnLogin(secret string, uid int64, expires time.Time) (username, password string) {
	username = strconv.FormatInt(expires.Unix(), 10) + ":" + strconv.FormatInt(uid, 10)
	m := hmac.New(sha1.New, []byte(secret))
	m.Write([]byte(username))
	return username, base64.StdEncoding.EncodeToString(m.Sum(nil))
}

// relay is the caller's entry for the voice relay. There is none if the server
// has no relay, or the caller could not sit at a table anyway: signed out, or
// the email not confirmed (as in ws).
func (a *App) relay(r *http.Request) (map[string]any, bool) {
	addr, secret := os.Getenv("TURN_URL"), os.Getenv("TURN_SECRET")
	if addr == "" || secret == "" {
		return nil, false
	}
	c, ok := a.auth(r)
	if !ok {
		return nil, false
	}
	if u, err := a.user(c.UID); err != nil || !u.Verified {
		return nil, false
	}
	username, password := turnLogin(secret, c.UID, time.Now().Add(turnTTL))
	return map[string]any{"urls": addr, "username": username, "credential": password}, true
}
