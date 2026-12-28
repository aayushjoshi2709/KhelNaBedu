package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"
)

// The expected password was made the way coturn checks it, outside Go:
// printf '%s' '1735400000:42' | openssl dgst -sha1 -hmac north -binary | base64
func TestTurnLogin(t *testing.T) {
	name, password := turnLogin("north", 42, time.Unix(1735400000, 0))
	if name != "1735400000:42" || password != "SOessFsgtgD9C8bc6Rc2n+P3pyQ=" {
		t.Errorf("login = %q %q", name, password)
	}
}

// relayConfig is what /api/config answers to the holder of token.
func relayConfig(t *testing.T, a *App, token string) (ice []map[string]string, ttl int, body string) {
	t.Helper()
	r := httptest.NewRequest("GET", "/api/config", nil)
	if token != "" {
		r.Header.Set("Authorization", "Bearer "+token)
	}
	w := httptest.NewRecorder()
	a.config(w, r)
	if w.Code != http.StatusOK || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("config: %d, Cache-Control %q", w.Code, w.Header().Get("Cache-Control"))
	}
	var out struct {
		IceServers []map[string]string `json:"iceServers"`
		TurnTTL    int                 `json:"turnTtl"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	return out.IceServers, out.TurnTTL, w.Body.String()
}

// stunOnly fails the test if the caller was given anything of the relay.
func stunOnly(t *testing.T, a *App, who, token string) {
	t.Helper()
	ice, ttl, body := relayConfig(t, a, token)
	if len(ice) != 1 || !strings.HasPrefix(ice[0]["urls"], "stun:") || ttl != 0 ||
		strings.Contains(body, "credential") || strings.Contains(body, "relay.test") || strings.Contains(body, "old-password") {
		t.Errorf("%s was given more than STUN: %s", who, body)
	}
}

func relayEnv(t *testing.T) {
	t.Setenv("STUN_URL", "")
	t.Setenv("TURN_URL", "turn:relay.test:3478")
	t.Setenv("TURN_SECRET", "test-turn-secret")
	// The fixed login of before, still in the secret on a server set up then.
	t.Setenv("TURN_USER", "khelnabedu")
	t.Setenv("TURN_PASS", "old-password")
}

// Needs no database, so it runs everywhere: without a good token nothing about
// the relay is given out.
func TestConfigSignedOutGetsStunOnly(t *testing.T) {
	relayEnv(t)
	a := &App{secret: []byte("test-secret")}
	forger := &App{secret: []byte("another-secret")}
	stunOnly(t, a, "no token", "")
	stunOnly(t, a, "a made-up token", "made.up")
	stunOnly(t, a, "a forged token", forger.sign(1, "amy"))
}

func TestConfigGivesPlayersTheirOwnRelayLogin(t *testing.T) {
	a := testApp(t)
	relayEnv(t)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")

	for _, p := range []struct {
		name string
		id   int64
	}{{"amy", amy}, {"bo", bo}} {
		before := time.Now()
		ice, ttl, body := relayConfig(t, a, a.sign(p.id, p.name))
		if len(ice) != 2 || ice[1]["urls"] != "turn:relay.test:3478" || ttl != int(turnTTL.Seconds()) {
			t.Fatalf("%s: %s", p.name, body)
		}
		expiry, id, _ := strings.Cut(ice[1]["username"], ":")
		at, err := strconv.ParseInt(expiry, 10, 64)
		if err != nil || id != strconv.FormatInt(p.id, 10) {
			t.Fatalf("%s: username %q, want <expiry>:%d", p.name, ice[1]["username"], p.id)
		}
		if at < before.Add(turnTTL).Unix() || at > time.Now().Add(turnTTL).Unix() {
			t.Errorf("%s: login lapses at %d, not %v from now", p.name, at, turnTTL)
		}
		if _, password := turnLogin("test-turn-secret", p.id, time.Unix(at, 0)); ice[1]["credential"] != password {
			t.Errorf("%s: password does not match the username", p.name)
		}
		if strings.Contains(body, "old-password") {
			t.Errorf("%s was given the old fixed password", p.name)
		}
	}

	// Signed in is not enough where the table connection would be refused.
	eve := a.testAccount(t, "eve", "secret1")
	if _, err := a.db.Exec(`UPDATE users SET verified = FALSE WHERE id = $1`, eve); err != nil {
		t.Fatal(err)
	}
	stunOnly(t, a, "an unconfirmed account", a.sign(eve, "eve"))
	stunOnly(t, a, "a deleted account", a.sign(eve+1000, "gone"))

	// A server with no secret gives no relay, and not the old password either.
	t.Setenv("TURN_SECRET", "")
	stunOnly(t, a, "a player of a server with no secret", a.sign(amy, "amy"))
}
