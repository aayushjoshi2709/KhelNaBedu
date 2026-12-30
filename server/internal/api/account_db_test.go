package api

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"golang.org/x/crypto/bcrypt"
)

// deletionApp is a test app whose user ids are its own. Redis keys are named
// by user id and would otherwise carry over from one test to the next, and
// live connections are told of a deleted account over pub/sub, which every
// database of one Redis shares, a development server's included.
func deletionApp(t *testing.T) *App {
	t.Helper()
	a := testApp(t)
	var from [4]byte
	rand.Read(from[:])
	if _, err := a.db.Exec(`SELECT setval(pg_get_serial_sequence('users', 'id'), $1)`,
		int64(1e9)+int64(binary.BigEndian.Uint32(from[:]))); err != nil {
		t.Fatal(err)
	}
	return a
}

// testAccount is a confirmed account. An empty password makes one like a
// Google sign-in makes.
func (a *App) testAccount(t *testing.T, name, password string) int64 {
	t.Helper()
	hash := ""
	if password != "" {
		b, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.MinCost)
		if err != nil {
			t.Fatal(err)
		}
		hash = string(b)
	}
	var id int64
	if err := a.db.QueryRow(`INSERT INTO users (username, pass, email) VALUES ($1, $2, $3) RETURNING id`,
		name, hash, name+"@example.com").Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

func (a *App) as(t *testing.T, uid int64, method, path string, body any) (int, map[string]any) {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		json.NewEncoder(&buf).Encode(body)
	}
	r := httptest.NewRequest(method, path, &buf)
	if uid != 0 {
		r.Header.Set("Authorization", "Bearer "+a.sign(uid, a.username(uid)))
	}
	w := httptest.NewRecorder()
	a.Handler().ServeHTTP(w, r)
	out := map[string]any{}
	json.Unmarshal(w.Body.Bytes(), &out)
	return w.Code, out
}

func (a *App) count(t *testing.T, query string, args ...any) int {
	t.Helper()
	var n int
	if err := a.db.QueryRow(query, args...).Scan(&n); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return n
}

// Every place a player's id is stored, as "rows about this player".
var aboutPlayer = map[string]string{
	"users":      `SELECT count(*) FROM users WHERE id = $1`,
	"identities": `SELECT count(*) FROM identities WHERE user_id = $1`,
	"friends":    `SELECT count(*) FROM friends WHERE a = $1 OR b = $1`,
	"blocks":     `SELECT count(*) FROM blocks WHERE a = $1 OR b = $1`,
	"declines":   `SELECT count(*) FROM declines WHERE a = $1 OR b = $1`,
	"recent":     `SELECT count(*) FROM recent WHERE a = $1 OR b = $1`,
	"pair_days":  `SELECT count(*) FROM pair_days WHERE a = $1 OR b = $1`,
	"daily":      `SELECT count(*) FROM daily WHERE uid = $1`,
	"devices":    `SELECT count(*) FROM devices WHERE uid = $1`,
	"owned":      `SELECT count(*) FROM owned WHERE uid = $1`,
	"reports":    `SELECT count(*) FROM reports WHERE by = $1 OR about = $1`,
}

func TestDeleteAccountRemovesEverything(t *testing.T) {
	a := deletionApp(t)
	// bo is made first, so that amy comes second in a pair with bo and first
	// in one with cat: both columns of pair_days are looked at.
	bo := a.testAccount(t, "bo", "secret1")
	amy := a.testAccount(t, "amy", "secret1")
	cat := a.testAccount(t, "cat", "secret1")
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := a.db.Exec(query, args...); err != nil {
			t.Fatalf("%s: %v", query, err)
		}
	}
	exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE), ($3, $1, FALSE), ($2, $3, TRUE)`, amy, bo, cat)
	exec(`INSERT INTO blocks (a, b) VALUES ($1, $2), ($3, $1)`, amy, cat, bo)
	exec(`INSERT INTO declines (a, b) VALUES ($1, $2), ($2, $3)`, bo, amy, cat)
	exec(`INSERT INTO recent (a, b) VALUES ($1, $2), ($2, $1), ($2, $3)`, amy, bo, cat)
	exec(`INSERT INTO pair_days (a, b, day) VALUES ($2, $1, CURRENT_DATE), ($1, $3, CURRENT_DATE), ($2, $3, CURRENT_DATE)`, amy, bo, cat)
	exec(`INSERT INTO daily (uid, day, games) VALUES ($1, CURRENT_DATE, 2), ($2, CURRENT_DATE, 1)`, amy, bo)
	exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1), ('ExponentPushToken[bo]', $2)`, amy, bo)
	exec(`INSERT INTO owned (uid, item) VALUES ($1, 'violet')`, amy)
	exec(`INSERT INTO identities (provider, sub, user_id) VALUES ('google', 'g-amy', $1)`, amy)
	exec(`INSERT INTO reports (by, about, reason) VALUES ($1, $2, 'spam'), ($3, $1, 'rude'), ($2, $3, 'other')`, amy, bo, cat)
	codes := []string{fmt.Sprintf(keyCode, amy), fmt.Sprintf(keyReset, amy), fmt.Sprintf(keyResetGate, amy)}
	for _, k := range codes {
		a.rdb.Set(context.Background(), k, "123456", time.Minute)
	}
	oldToken := a.sign(amy, "amy")

	if code, out := a.as(t, amy, "POST", "/api/account/delete", map[string]any{"password": "secret1"}); code != 200 {
		t.Fatalf("delete: %d %v", code, out)
	}

	for table, query := range aboutPlayer {
		if n := a.count(t, query, amy); n != 0 {
			t.Errorf("%s still has %d rows about the deleted account", table, n)
		}
	}
	for _, k := range codes {
		if n, _ := a.rdb.Exists(context.Background(), k).Result(); n != 0 {
			t.Errorf("%s was left behind", k)
		}
	}
	// Other people's things are untouched, apart from what pointed at amy.
	if n := a.count(t, `SELECT count(*) FROM friends WHERE a = $1 AND b = $2`, bo, cat); n != 1 {
		t.Error("another friendship was lost")
	}
	if n := a.count(t, `SELECT count(*) FROM daily WHERE uid = $1`, bo); n != 1 {
		t.Error("another player's games were lost")
	}
	if n := a.count(t, `SELECT count(*) FROM reports WHERE about = $1 AND by IS NULL AND reason = 'spam'`, bo); n != 1 {
		t.Error("a report the deleted account made about someone else should stay, unsigned")
	}
	if n := a.count(t, `SELECT count(*) FROM reports WHERE by = $1 AND about = $2`, bo, cat); n != 1 {
		t.Error("an unrelated report was lost")
	}
	_, list := a.as(t, bo, "GET", "/api/friends", nil)
	if b, _ := json.Marshal(list); strings.Contains(string(b), "amy") {
		t.Errorf("amy is still in a friend's lists: %s", b)
	}

	// The set-aside record: sign-up details and the reports about the account.
	var username, email, providers, reports string
	if err := a.db.QueryRow(`SELECT username, email, providers, reports::text FROM deleted_accounts WHERE uid = $1`, amy).
		Scan(&username, &email, &providers, &reports); err != nil {
		t.Fatal(err)
	}
	if username != "amy" || email != "amy@example.com" || providers != "google:g-amy" {
		t.Errorf("record = %q %q %q", username, email, providers)
	}
	if !strings.Contains(reports, `"rude"`) || !strings.Contains(reports, fmt.Sprint(cat)) || strings.Contains(reports, "spam") {
		t.Errorf("reports about the account = %s", reports)
	}

	// The token that was good a moment ago opens nothing.
	for _, call := range [][2]string{{"GET", "/api/me"}, {"GET", "/api/friends"}, {"GET", "/api/missions"}, {"GET", "/api/shop"}, {"GET", "/api/account/delete"}} {
		r := httptest.NewRequest(call[0], call[1], nil)
		r.Header.Set("Authorization", "Bearer "+oldToken)
		w := httptest.NewRecorder()
		a.Handler().ServeHTTP(w, r)
		if w.Code != 401 {
			t.Errorf("%s %s with a deleted account's token: %d, want 401", call[0], call[1], w.Code)
		}
	}
	// The name and the email are free again.
	if code, out := a.as(t, 0, "POST", "/api/register", map[string]any{"username": "amy", "email": "amy@example.com", "password": "secret2"}); code != 200 {
		t.Errorf("register again: %d %v", code, out)
	}
}

func TestDeleteAccountAsksForProof(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	gina := a.testAccount(t, "Gina_1", "")
	for _, body := range []map[string]any{{}, {"password": "wrong-one"}, {"username": "amy"}} {
		if code, _ := a.as(t, amy, "POST", "/api/account/delete", body); code != 403 {
			t.Errorf("%v: %d, want 403", body, code)
		}
	}
	if _, info := a.as(t, amy, "GET", "/api/account/delete", nil); info["password"] != true || info["keepDays"] != float64(180) {
		t.Errorf("asked of a password account: %v", info)
	}
	if _, info := a.as(t, gina, "GET", "/api/account/delete", nil); info["password"] != false || info["apple"] != false {
		t.Errorf("asked of a social account: %v", info)
	}
	// Two more wrong tries make five; after that even the right one waits.
	for i := 0; i < 2; i++ {
		a.as(t, amy, "POST", "/api/account/delete", map[string]any{"password": "wrong-one"})
	}
	if code, _ := a.as(t, amy, "POST", "/api/account/delete", map[string]any{"password": "secret1"}); code != 429 {
		t.Errorf("sixth try: %d, want 429", code)
	}
	if a.count(t, `SELECT count(*) FROM users WHERE id = $1`, amy) != 1 {
		t.Fatal("the account was deleted without proof")
	}

	// An account with no password types its username instead.
	for _, body := range []map[string]any{{"password": ""}, {"password": "anything"}, {"username": "gina"}} {
		if code, _ := a.as(t, gina, "POST", "/api/account/delete", body); code != 403 {
			t.Errorf("social %v: %d, want 403", body, code)
		}
	}
	if code, out := a.as(t, gina, "POST", "/api/account/delete", map[string]any{"username": " gina_1 "}); code != 200 {
		t.Errorf("social with its username: %d %v", code, out)
	}
}

func TestDeleteCanKeepNothing(t *testing.T) {
	a := deletionApp(t)
	t.Setenv("DELETED_KEEP_DAYS", "0")
	amy := a.testAccount(t, "amy", "secret1")
	if _, config := a.as(t, 0, "GET", "/api/config", nil); config["keepDays"] != float64(0) {
		t.Errorf("config keepDays = %v", config["keepDays"])
	}
	if code, _ := a.as(t, amy, "POST", "/api/account/delete", map[string]any{"password": "secret1"}); code != 200 {
		t.Fatalf("delete: %d", code)
	}
	if n := a.count(t, `SELECT count(*) FROM deleted_accounts`); n != 0 {
		t.Errorf("%d records kept with keeping switched off", n)
	}
}

func TestPurgeDeleted(t *testing.T) {
	a := deletionApp(t)
	if _, err := a.db.Exec(`INSERT INTO deleted_accounts (uid, username, joined, deleted) VALUES
		(1, 'old', now(), now() - interval '181 days'), (2, 'recent', now(), now() - interval '179 days')`); err != nil {
		t.Fatal(err)
	}
	if err := a.PurgeDeleted(); err != nil {
		t.Fatal(err)
	}
	var left string
	a.db.QueryRow(`SELECT coalesce(string_agg(username, ','), '') FROM deleted_accounts`).Scan(&left)
	if left != "recent" {
		t.Errorf("left after the purge: %q", left)
	}
}

// The live database has the reports table as it was first made.
func TestMigrateUpgradesReports(t *testing.T) {
	a := deletionApp(t)
	for _, q := range []string{
		`ALTER TABLE reports DROP CONSTRAINT reports_by_fkey`,
		`ALTER TABLE reports ADD CONSTRAINT reports_by_fkey FOREIGN KEY (by) REFERENCES users(id) ON DELETE CASCADE`,
		`ALTER TABLE reports ALTER COLUMN by SET NOT NULL`,
	} {
		if _, err := a.db.Exec(q); err != nil {
			t.Fatal(err)
		}
	}
	for i := 0; i < 2; i++ {
		if err := Migrate(a.db); err != nil {
			t.Fatal(err)
		}
	}
	if n := a.count(t, `SELECT count(*) FROM pg_constraint WHERE conrelid = 'reports'::regclass AND conname = 'reports_by_fkey' AND confdeltype = 'n'`); n != 1 {
		t.Error("reports.by does not set NULL on delete")
	}
	if n := a.count(t, `SELECT count(*) FROM pg_attribute WHERE attrelid = 'reports'::regclass AND attname = 'by' AND NOT attnotnull`); n != 1 {
		t.Error("reports.by is still NOT NULL")
	}
}

func TestSignInOnlyNeverMakesAnAccount(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	before := a.count(t, `SELECT count(*) FROM users`)
	if _, err := a.socialUser("google", identity{Sub: "nobody", Email: "nobody@example.com"}, false); err != errNoAccount {
		t.Errorf("unknown sign-in: %v, want errNoAccount", err)
	}
	if n := a.count(t, `SELECT count(*) FROM users`); n != before {
		t.Error("an account was made")
	}
	// A verified email that has an account is that person.
	u, err := a.socialUser("google", identity{Sub: "g-amy", Email: "amy@example.com"}, false)
	if err != nil || u.ID != amy {
		t.Errorf("sign-in by the account's email: %v %v", u.ID, err)
	}
}

// wsClient dials the app's websocket as a player.
func (a *App) wsClient(t *testing.T, srv *httptest.Server, uid int64) (*websocket.Conn, *http.Response, error) {
	t.Helper()
	u := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws?token=" + a.sign(uid, a.username(uid))
	return websocket.DefaultDialer.Dial(u, nil)
}

// until reads messages until one satisfies want.
func until(t *testing.T, c *websocket.Conn, what string, want func(m map[string]any) bool) map[string]any {
	t.Helper()
	c.SetReadDeadline(time.Now().Add(5 * time.Second))
	for {
		var m map[string]any
		if err := c.ReadJSON(&m); err != nil {
			t.Fatalf("waiting for %s: %v", what, err)
		}
		if want(m) {
			return m
		}
	}
}

func typed(kind string) func(map[string]any) bool {
	return func(m map[string]any) bool { return m["t"] == kind }
}

func closes(t *testing.T, c *websocket.Conn) {
	t.Helper()
	c.SetReadDeadline(time.Now().Add(5 * time.Second))
	for {
		if _, _, err := c.ReadMessage(); err != nil {
			if strings.Contains(err.Error(), "timeout") {
				t.Fatal("the connection was left open")
			}
			return
		}
	}
}

func TestDeletedAccountIsDisconnectedAndUnseated(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	one, _, err := a.wsClient(t, srv, amy)
	if err != nil {
		t.Fatal(err)
	}
	defer one.Close()
	two, _, err := a.wsClient(t, srv, bo)
	if err != nil {
		t.Fatal(err)
	}
	defer two.Close()
	one.WriteJSON(map[string]any{"t": "create", "name": "Test", "game": "tictactoe"})
	room := until(t, one, "joined", typed("joined"))["room"].(string)
	two.WriteJSON(map[string]any{"t": "join", "room": room})
	members := func(m map[string]any) string {
		r, _ := m["room"].(map[string]any)
		b, _ := json.Marshal(r["members"])
		return string(b)
	}
	until(t, two, "both seated", func(m map[string]any) bool {
		return m["t"] == "room" && strings.Contains(members(m), `"amy"`) && strings.Contains(members(m), `"bo"`)
	})
	token := a.sign(amy, "amy")

	if code, out := a.as(t, amy, "POST", "/api/account/delete", map[string]any{"password": "secret1"}); code != 200 {
		t.Fatalf("delete: %d %v", code, out)
	}
	until(t, one, "the deleted message", typed("deleted"))
	closes(t, one)
	// The seat is freed at once, not held for the time a lost connection is.
	until(t, two, "amy gone from the table", func(m map[string]any) bool {
		return m["t"] == "room" && !strings.Contains(members(m), `"amy"`)
	})
	u := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws?token=" + token
	if c, res, err := websocket.DefaultDialer.Dial(u, nil); err == nil {
		c.Close()
		t.Error("a deleted account connected again")
	} else if res == nil || res.StatusCode != 401 {
		t.Errorf("connecting again: %v", err)
	}
}

// A connection that slips in while its account is being deleted is closed.
func TestConnectionOfAGoneAccountIsClosed(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	amy := a.testAccount(t, "amy", "secret1")
	a.hub.Exists = func(int64) bool { return false }
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	c, _, err := a.wsClient(t, srv, amy)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	until(t, c, "the deleted message", typed("deleted"))
	closes(t, c)
}

// The account goes but the connection never hears of it: it can do nothing.
func TestLostDeletionNewsStillTakesNoSeat(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	amy := a.testAccount(t, "amy", "secret1")
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	c, _, err := a.wsClient(t, srv, amy)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	c.WriteJSON(map[string]any{"t": "ping"})
	until(t, c, "pong", typed("pong"))
	if err := a.erase(context.Background(), amy, 0); err != nil { // no Gone
		t.Fatal(err)
	}
	c.WriteJSON(map[string]any{"t": "create", "name": "Ghost", "game": "tictactoe"})
	until(t, c, "the deleted message", func(m map[string]any) bool {
		if m["t"] == "joined" {
			t.Fatal("a deleted account was seated")
		}
		return m["t"] == "deleted"
	})
	closes(t, c)
}

// Wrong guesses are counted even when the caller hangs up before the answer.
func TestDeleteTriesCountWhenTheCallerHangsUp(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	for range 8 {
		ctx, cancel := context.WithCancel(context.Background())
		cancel()
		r := httptest.NewRequest("POST", "/api/account/delete", strings.NewReader(`{"password":"wrong"}`)).WithContext(ctx)
		r.Header.Set("Authorization", "Bearer "+a.sign(amy, "amy"))
		a.Handler().ServeHTTP(httptest.NewRecorder(), r)
	}
	if code, out := a.as(t, amy, "POST", "/api/account/delete", map[string]any{"password": "secret1"}); code != 429 {
		t.Errorf("after eight abandoned wrong tries: %d %v, want 429", code, out)
	}
}

// A report that arrives after the account has gone still reaches its record.
func TestReportAboutADeletedAccountIsKept(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	if code, out := a.as(t, amy, "POST", "/api/account/delete", map[string]any{"password": "secret1"}); code != 200 {
		t.Fatalf("delete: %d %v", code, out)
	}
	for range 2 { // sent twice, kept once
		if code, out := a.as(t, bo, "POST", "/api/block", map[string]any{"id": amy, "reason": "rude"}); code != 200 {
			t.Fatalf("report: %d %v", code, out)
		}
	}
	if n := a.count(t, `SELECT count(*) FROM deleted_accounts, jsonb_array_elements(reports) e
		WHERE uid = $1 AND e->'by' = to_jsonb($2::bigint) AND e->>'reason' = 'rude'`, amy, bo); n != 1 {
		t.Errorf("late report kept %d times, want 1", n)
	}
}

// Once a reporter has deleted their account, no kept record names them.
func TestKeptReportsForgetADeletedReporter(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	cat := a.testAccount(t, "cat", "secret1")
	if _, err := a.db.Exec(`INSERT INTO reports (by, about, reason) VALUES ($1, $3, 'rude'), ($2, $3, 'spam')`, bo, cat, amy); err != nil {
		t.Fatal(err)
	}
	for _, uid := range []int64{amy, bo} {
		if code, out := a.as(t, uid, "POST", "/api/account/delete", map[string]any{"password": "secret1"}); code != 200 {
			t.Fatalf("delete: %d %v", code, out)
		}
	}
	by := func(uid int64) int {
		return a.count(t, `SELECT count(*) FROM deleted_accounts, jsonb_array_elements(reports) e
			WHERE uid = $1 AND e->'by' = to_jsonb($2::bigint)`, amy, uid)
	}
	if by(bo) != 0 || by(cat) != 1 {
		t.Errorf("reports by the deleted reporter %d (want 0), by the other %d (want 1)", by(bo), by(cat))
	}
	if n := a.count(t, `SELECT jsonb_array_length(reports) FROM deleted_accounts WHERE uid = $1`, amy); n != 2 {
		t.Errorf("reports about the account = %d, want both", n)
	}
}

// The news of a deletion can be lost between instances: a seat already taken is
// still given up.
func TestLostDeletionNewsStillFreesTheSeat(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	one, _, err := a.wsClient(t, srv, amy)
	if err != nil {
		t.Fatal(err)
	}
	defer one.Close()
	two, _, err := a.wsClient(t, srv, bo)
	if err != nil {
		t.Fatal(err)
	}
	defer two.Close()
	one.WriteJSON(map[string]any{"t": "create", "name": "Test", "game": "tictactoe"})
	room := until(t, one, "joined", typed("joined"))["room"].(string)
	two.WriteJSON(map[string]any{"t": "join", "room": room})
	seats := func(m map[string]any) string {
		r, _ := m["room"].(map[string]any)
		b, _ := json.Marshal(r["members"])
		return string(b)
	}
	until(t, two, "both seated", func(m map[string]any) bool {
		return m["t"] == "room" && strings.Contains(seats(m), `"amy"`) && strings.Contains(seats(m), `"bo"`)
	})
	if err := a.erase(context.Background(), amy, 0); err != nil { // no Gone
		t.Fatal(err)
	}
	a.hub.Reap()
	until(t, one, "the deleted message", typed("deleted"))
	closes(t, one)
	until(t, two, "amy gone from the table", func(m map[string]any) bool {
		return m["t"] == "room" && !strings.Contains(seats(m), `"amy"`)
	})
}

// A database fault is not the end of a login: the app throws the login away on
// 401, so only a missing account may answer that.
func TestMeKeepsTheLoginWhenTheDatabaseFails(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	if _, err := a.db.Exec(`ALTER TABLE daily RENAME TO daily_away`); err != nil {
		t.Fatal(err)
	}
	if code, out := a.as(t, amy, "GET", "/api/me", nil); code != 503 {
		t.Errorf("me with a broken database = %d %v, want 503", code, out)
	}
}

// Deleting an account takes what it said off the tables it leaves behind.
func TestDeletingAnAccountClearsOpenTables(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	ctx := context.Background()
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	cy := a.testAccount(t, "cy", "secret1")
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	one, two, three := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo), dialAs(t, a, srv, cy)
	sit := func(c *websocket.Conn, msg map[string]any) string {
		t.Helper()
		c.WriteJSON(msg)
		return until(t, c, "a seat", typed("joined"))["room"].(string)
	}
	say := func(c *websocket.Conn, text string) {
		t.Helper()
		c.WriteJSON(map[string]any{"t": "chat", "text": text})
		until(t, c, "their own words", func(m map[string]any) bool {
			line, _ := m["m"].(map[string]any)
			return m["t"] == "chat" && line["text"] == text
		})
	}

	// A table amy made and left, and one amy is sitting at.
	made := sit(one, map[string]any{"t": "create", "name": "amy's table", "game": "tictactoe"})
	sit(two, map[string]any{"t": "join", "room": made})
	say(one, "first words")
	say(two, "from bo")
	one.WriteJSON(map[string]any{"t": "leave"})
	until(t, one, "leaving", typed("left"))
	other := sit(three, map[string]any{"t": "create", "name": "cy's table", "game": "tictactoe"})
	sit(one, map[string]any{"t": "join", "room": other})
	say(one, "second words")
	// And an invite and a ring of amy's still waiting for someone.
	waiting, ringing := "gr:pend:999999", "gr:rings:999999"
	a.rdb.HSet(ctx, waiting, fmt.Sprint(amy), `{"room":"ABCDE","name":"amy"}`)
	a.rdb.HSet(ctx, ringing, fmt.Sprint(amy), `{"name":"amy"}`)
	t.Cleanup(func() { a.rdb.Del(context.Background(), waiting, ringing) })

	// Lines sent before the deletion may still be unread; none may name amy
	// from here on. The pause keeps their times apart from this one.
	time.Sleep(2 * time.Millisecond)
	deleted := time.Now().UnixMilli()
	saidSince := func(m map[string]any, word string) (string, bool) {
		line, _ := m["m"].(map[string]any)
		at, _ := line["ts"].(float64)
		b, _ := json.Marshal(line)
		return string(b), m["t"] == "chat" && int64(at) >= deleted && strings.Contains(string(b), word)
	}
	if code, out := a.as(t, amy, "POST", "/api/account/delete", map[string]any{"password": "secret1"}); code != 200 {
		t.Fatalf("deleting: %d %v", code, out)
	}
	for who, c := range map[string]*websocket.Conn{"bo": two, "cy": three} {
		m := until(t, c, "what is left of the messages", func(m map[string]any) bool {
			if line, ok := saidSince(m, "amy"); ok {
				t.Errorf("%s was still told %s", who, line)
			}
			return m["t"] == "history"
		})
		b, _ := json.Marshal(m["chat"])
		if strings.Contains(string(b), "amy") || strings.Contains(string(b), "words") {
			t.Errorf("%s still has amy's messages: %s", who, b)
		}
		if who == "bo" && !strings.Contains(string(b), "from bo") {
			t.Errorf("bo lost his own message: %s", b)
		}
	}
	// Once amy's connection has ended, nothing of amy's is left on either.
	one.SetReadDeadline(time.Now().Add(5 * time.Second))
	for {
		if _, _, err := one.ReadMessage(); err != nil {
			break
		}
	}
	time.Sleep(100 * time.Millisecond)
	for _, id := range []string{made, other} {
		raw := a.rdb.Get(ctx, "gr:room:"+id).Val()
		if raw == "" || strings.Contains(raw, "amy") || strings.Contains(raw, "words") {
			t.Errorf("table %s still holds: %s", id, raw)
		}
	}
	if a.rdb.HExists(ctx, ringing, fmt.Sprint(amy)).Val() {
		t.Error("amy's ring still waits for someone")
	}
	if a.rdb.HExists(ctx, waiting, fmt.Sprint(amy)).Val() {
		t.Error("amy's invite is still waiting for someone")
	}

	// An instance that never heard of a deletion still takes the player off
	// the table they are at, without naming them.
	dee := a.testAccount(t, "dee", "secret1")
	four := dialAs(t, a, srv, dee)
	sit(four, map[string]any{"t": "join", "room": made})
	say(four, "last words")
	time.Sleep(2 * time.Millisecond)
	deleted = time.Now().UnixMilli()
	if _, err := a.db.Exec(`DELETE FROM users WHERE id = $1`, dee); err != nil {
		t.Fatal(err)
	}
	a.hub.Reap()
	m := until(t, two, "what is left after dee", func(m map[string]any) bool {
		if line, ok := saidSince(m, "dee"); ok {
			t.Errorf("bo was told %s", line)
		}
		return m["t"] == "history"
	})
	if b, _ := json.Marshal(m["chat"]); strings.Contains(string(b), "dee") || strings.Contains(string(b), "last words") {
		t.Errorf("bo still has dee's messages: %s", b)
	}
}
