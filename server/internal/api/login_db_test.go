package api

import (
	"encoding/base64"
	"encoding/json"
	"net/http/httptest"
	"testing"
	"time"
)

// /api/me tells a login whose account is gone from one that is merely refused:
// only for the first does the app forget the name it offers at sign-in.
func TestMeSaysWhenTheAccountIsGone(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	me := func(token string) (int, string) {
		r := httptest.NewRequest("GET", "/api/me", nil)
		r.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		a.Handler().ServeHTTP(w, r)
		var out struct{ Error string }
		json.Unmarshal(w.Body.Bytes(), &out)
		return w.Code, out.Error
	}
	good := a.sign(amy, "amy")
	p, _ := json.Marshal(claims{amy, "amy", time.Now().Add(-time.Hour).Unix()})
	body := base64.RawURLEncoding.EncodeToString(p)
	stale := body + "." + a.mac(body)

	if code, why := me(good); code != 200 {
		t.Fatalf("a good login: %d %q", code, why)
	}
	if _, err := a.db.Exec(`DELETE FROM users WHERE id = $1`, amy); err != nil {
		t.Fatal(err)
	}
	if code, why := me(good); code != 401 || why != accountIsGone {
		t.Errorf("a login for a gone account: %d %q", code, why)
	}
	for _, token := range []string{stale, "not.ours", ""} {
		if code, why := me(token); code != 401 || why != "Please log in again" {
			t.Errorf("token %q: %d %q", token, code, why)
		}
	}
}

// Log in takes the username or the account's email address, in any case.
func TestLogInByNameOrEmail(t *testing.T) {
	a := deletionApp(t)
	a.testAccount(t, "Amy_1", "secret1") // email Amy_1@example.com
	a.testAccount(t, "gina", "")         // signs in with Google: no password
	// The names nobody has are counted under keys that outlive a test run.
	a.passForget(a.loginKey(0, "nobody@example.com"), a.loginKey(0, ""))
	logIn := func(login, password string) (int, map[string]any) {
		return a.as(t, 0, "POST", "/api/login", map[string]string{"username": login, "password": password})
	}
	for _, login := range []string{"Amy_1", "amy_1", " amy_1@Example.com ", "AMY_1@EXAMPLE.COM"} {
		code, out := logIn(login, "secret1")
		if code != 200 {
			t.Fatalf("log in as %q: %d %v", login, code, out)
		}
		if user, _ := out["user"].(map[string]any); user["name"] != "Amy_1" {
			t.Fatalf("log in as %q gave %v", login, out["user"])
		}
	}
	for _, c := range []struct{ login, password string }{
		{"amy_1@example.com", "secret2"}, // wrong password
		{"nobody@example.com", "secret1"},
		{"", "secret1"},
		{"gina@example.com", ""},
		{"gina", "anything"},
	} {
		if code, out := logIn(c.login, c.password); code != 401 || out["error"] != "Wrong username, email or password" {
			t.Fatalf("log in as %q with %q: %d %v", c.login, c.password, code, out)
		}
	}
}
