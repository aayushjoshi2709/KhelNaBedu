package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestQuietHours(t *testing.T) {
	india := func(hour, minute int) time.Time { return time.Date(2026, 3, 5, hour, minute, 0, 0, ist) }
	for at, quiet := range map[time.Time]bool{
		india(22, 59): false,
		india(23, 0):  true,
		india(3, 0):   true,
		india(7, 59):  true,
		india(8, 0):   false,
		india(14, 0):  false,
	} {
		if got := quietAt(at, 330); got != quiet {
			t.Errorf("%s in India: quiet %v, want %v", at.Format("15:04"), got, quiet)
		}
	}
	// The same moment by a clock five hours behind UTC.
	if !quietAt(time.Date(2026, 3, 5, 4, 0, 0, 0, time.UTC), -300) || quietAt(time.Date(2026, 3, 5, 14, 0, 0, 0, time.UTC), -300) {
		t.Error("quiet hours should follow the player's clock")
	}
}

func TestSettingsChangeOnlyWhatIsNamed(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	check := func(body map[string]any, want string) {
		t.Helper()
		method := "POST"
		if body == nil {
			method = "GET"
		}
		code, out := a.as(t, amy, method, "/api/settings", body)
		got := fmt.Sprint(code, out["hidden"], out["invites"], out["friends"], out["quiet"])
		if got != want {
			t.Errorf("%s %v: got %s, want %s", method, body, got, want)
		}
	}
	tz := func(want string) {
		t.Helper()
		var got string
		if err := a.db.QueryRow(`SELECT coalesce(quiet_tz::text, 'off') FROM users WHERE id = $1`, amy).Scan(&got); err != nil || got != want {
			t.Errorf("quiet clock %q, want %q (%v)", got, want, err)
		}
	}
	check(nil, "200 false true true false")
	check(map[string]any{"invites": false}, "200 false false true false")
	check(map[string]any{"hidden": true}, "200 true false true false")
	check(map[string]any{"quiet": true, "tz": -300}, "200 true false true true")
	tz("-300")
	check(map[string]any{"friends": false}, "200 true false false true")
	tz("-300")
	check(map[string]any{"quiet": false}, "200 true false false false")
	tz("off")
	check(map[string]any{"quiet": true, "tz": 100000}, "200 true false false true")
	tz("330") // a clock no phone has: India's is used
	// A clock on its own corrects the one kept, and only while quiet hours are on.
	check(map[string]any{"tz": 60}, "200 true false false true")
	tz("60")
	check(map[string]any{"tz": -100000}, "200 true false false true")
	tz("60")
	check(map[string]any{"hidden": true}, "200 true false false true")
	tz("60")
	check(map[string]any{"quiet": false}, "200 true false false false")
	check(map[string]any{"tz": 60}, "200 true false false false")
	tz("off")
	check(map[string]any{"hidden": false, "invites": true, "friends": true, "quiet": false}, "200 false true true false")
	if code, _ := a.as(t, 0, "GET", "/api/settings", nil); code != 401 {
		t.Errorf("without logging in: %d", code)
	}
}

// pushes stands in for the push service and hands on what it is sent.
func pushes(t *testing.T) <-chan []pushMsg {
	t.Helper()
	got := make(chan []pushMsg, 10)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var m []pushMsg
		json.NewDecoder(r.Body).Decode(&m)
		got <- m
		w.Write([]byte(`{"data":[]}`))
	}))
	t.Cleanup(srv.Close)
	t.Setenv("PUSH_URL", srv.URL)
	return got
}

func sent(t *testing.T, got <-chan []pushMsg, want bool) []pushMsg {
	t.Helper()
	wait := 200 * time.Millisecond
	if want {
		wait = 5 * time.Second
	}
	select {
	case m := <-got:
		if !want {
			t.Errorf("a push went out: %+v", m)
		}
		return m
	case <-time.After(wait):
		if want {
			t.Error("no push went out")
		}
		return nil
	}
}

func TestPushesFollowThePlayersChoices(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	got := pushes(t)
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[bo]', $1)`, bo); err != nil {
		t.Fatal(err)
	}
	// try pushes to bo: whether they count as told, and whether anything is sent.
	try := func(kind string, reached, buzzed bool) {
		t.Helper()
		a.rdb.Del(context.Background(), fmt.Sprintf("gr:push:%s:%d:%d", kind, amy, bo))
		if ok := a.notify(bo, amy, kind, "t", "b", nil); ok != reached {
			t.Errorf("%s: reached %v, want %v", kind, ok, reached)
		}
		sent(t, got, buzzed)
	}
	try("invite", true, true)
	try("request", true, true)
	a.as(t, bo, "POST", "/api/settings", map[string]any{"invites": false})
	try("invite", false, false)
	try("answer", false, false)
	try("request", true, true)
	try("accepted", true, true)
	a.as(t, bo, "POST", "/api/settings", map[string]any{"invites": true, "friends": false})
	try("invite", true, true)
	try("request", false, false)
	try("accepted", false, false)
	// Quiet hours stop every kind at night and none by day, by the player's
	// clock: five hours behind UTC here.
	a.as(t, bo, "POST", "/api/settings", map[string]any{"friends": true, "quiet": true, "tz": -300})
	night := time.Date(2026, 3, 5, 4, 0, 0, 0, time.UTC) // 11 p.m. for bo
	day := time.Date(2026, 3, 5, 14, 0, 0, 0, time.UTC)  // 9 a.m.
	for _, kind := range []string{"invite", "answer", "request", "accepted"} {
		_, atNight := a.wantsPush(bo, kind, night)
		_, byDay := a.wantsPush(bo, kind, day)
		if !atNight || byDay {
			t.Errorf("%s with quiet hours on: quiet at night %v, by day %v", kind, atNight, byDay)
		}
	}
	// And what is pushed now goes by them: the clock given is the one that
	// makes it 1 a.m. for bo at this moment.
	now := time.Now().UTC()
	offset := (1-now.Hour())*60 - now.Minute()
	if offset < -12*60 {
		offset += 24 * 60
	}
	a.as(t, bo, "POST", "/api/settings", map[string]any{"tz": offset})
	// Nothing buzzes now. An invite still counts as reaching them, so that the
	// answer does not tell the friend it is night there.
	try("invite", true, false)
	try("answer", true, false)
	try("request", false, false)
}

func TestSomeoneAppearingOfflineIsNotShownOrGivenAway(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE)`, amy, bo); err != nil {
		t.Fatal(err)
	}
	if _, err := a.db.Exec(`INSERT INTO recent (a, b) VALUES ($1, $2)`, amy, bo); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	host, _, err := a.wsClient(t, srv, amy)
	if err != nil {
		t.Fatal(err)
	}
	defer host.Close()
	guest, _, err := a.wsClient(t, srv, bo)
	if err != nil {
		t.Fatal(err)
	}
	defer guest.Close()
	guest.WriteJSON(map[string]any{"t": "create", "name": "Test", "game": "tictactoe"})
	table := until(t, guest, "a table", typed("joined"))["room"].(string)
	// bo as amy sees them, among friends and among people played with lately.
	seen := func() string {
		t.Helper()
		_, out := a.as(t, amy, "GET", "/api/friends", nil)
		f := out["friends"].([]any)[0].(map[string]any)
		r := out["recent"].([]any)[0].(map[string]any)
		return fmt.Sprintf("%v %q %v %q", f["online"], f["room"], r["online"], r["room"])
	}
	shown := fmt.Sprintf("%v %q %v %q", true, table, true, table)
	deadline := time.Now().Add(5 * time.Second)
	for seen() != shown {
		if time.Now().After(deadline) {
			t.Fatalf("bo never showed as at a table: %s", seen())
		}
		time.Sleep(20 * time.Millisecond)
	}
	got := pushes(t)
	a.as(t, bo, "POST", "/api/settings", map[string]any{"hidden": true})
	if s := seen(); s != `false "" false ""` {
		t.Fatalf("appearing offline, bo is seen as %s", s)
	}

	// Without a phone to push to, the answer is the one for someone offline,
	// and nothing arrives.
	host.WriteJSON(map[string]any{"t": "invite", "to": bo})
	m := until(t, host, "an answer", func(m map[string]any) bool { return m["t"] == "invited" || m["t"] == "error" })
	if m["msg"] != "They are offline. Try again later" {
		t.Fatalf("inviting someone hidden with no phone: %v", m)
	}
	sent(t, got, false) // by now anything published for bo has been delivered
	guest.WriteJSON(map[string]any{"t": "ping"})
	until(t, guest, "the pong", func(m map[string]any) bool {
		if m["t"] == "invite" {
			t.Fatalf("a refused invite arrived: %v", m)
		}
		return m["t"] == "pong"
	})

	// With one, the push goes, the answer is again the one for someone
	// offline, and the invite reaches them in the app as well.
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[bo]', $1)`, bo); err != nil {
		t.Fatal(err)
	}
	host.WriteJSON(map[string]any{"t": "invite", "to": bo})
	m = until(t, host, "an answer", func(m map[string]any) bool { return m["t"] == "invited" || m["t"] == "error" })
	if m["t"] != "invited" || m["push"] != true {
		t.Fatalf("inviting someone hidden: %v", m)
	}
	until(t, guest, "the invite", typed("invite"))
	sent(t, got, true)

	// Seen again, they are invited as anyone online is.
	a.as(t, bo, "POST", "/api/settings", map[string]any{"hidden": false})
	a.rdb.Del(context.Background(), fmt.Sprintf("gr:inv:%d:%d", amy, bo))
	host.WriteJSON(map[string]any{"t": "invite", "to": bo})
	m = until(t, host, "an answer", func(m map[string]any) bool { return m["t"] == "invited" || m["t"] == "error" })
	if m["t"] != "invited" || m["push"] != nil {
		t.Fatalf("inviting someone online: %v", m)
	}
	until(t, guest, "the invite", typed("invite"))
	sent(t, got, false)
}
