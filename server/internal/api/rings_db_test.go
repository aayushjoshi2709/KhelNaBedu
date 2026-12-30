package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// ringing is two friends, the second with a phone registered, and a server to
// connect to.
func ringing(t *testing.T) (a *App, srv *httptest.Server, amy, bo int64) {
	t.Helper()
	a = deletionApp(t)
	t.Cleanup(a.hub.Drain)
	amy = a.testAccount(t, "amy", "secret1")
	bo = a.testAccount(t, "bo", "secret1")
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE)`, amy, bo); err != nil {
		t.Fatal(err)
	}
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[bo]', $1)`, bo); err != nil {
		t.Fatal(err)
	}
	srv = httptest.NewServer(a.Handler())
	t.Cleanup(srv.Close)
	return
}

// ask sends one message about a friend and reads the answer to it. The table a
// player is seated at on the way, if any, is returned too.
func ask(t *testing.T, c *websocket.Conn, kind string, to int64, answers ...string) (got map[string]any, table string) {
	t.Helper()
	if err := c.WriteJSON(map[string]any{"t": kind, "to": to}); err != nil {
		t.Fatal(err)
	}
	got = until(t, c, "an answer to "+kind, func(m map[string]any) bool {
		if m["t"] == "joined" {
			table, _ = m["room"].(string)
		}
		for _, a := range answers {
			if m["t"] == a {
				return true
			}
		}
		return m["t"] == "error"
	})
	return
}

// waitKey polls until the server has written key.
func waitKey(t *testing.T, a *App, key string) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for a.rdb.Exists(context.Background(), key).Val() == 0 {
		if time.Now().After(deadline) {
			t.Fatalf("%s never appeared", key)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestARingWaitsForAFriendWhoIsAway(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	ctx := context.Background()
	got := pushes(t)
	host := dialAs(t, a, srv, amy)

	m, table := ask(t, host, "ring", bo, "rang")
	if m["t"] != "rang" || m["to"] != float64(bo) || table != "" {
		t.Fatalf("ringing bo: %v, seated at %q", m, table)
	}
	push := sent(t, got, true)
	if len(push) != 1 || push[0].Title != "amy is ringing you" || push[0].Data["kind"] != "ring" || push[0].TTL != 600 || push[0].Priority != "high" {
		t.Fatalf("the push was %+v", push)
	}
	if m, _ := ask(t, host, "ring", bo, "rang"); m["msg"] != "You rang them a moment ago. Try again in a few minutes" {
		t.Fatalf("ringing again at once: %v", m)
	}
	sent(t, got, false)

	guest := dialAs(t, a, srv, bo)
	m = until(t, guest, "the ring", typed("ring"))
	if m["from"] != float64(amy) || m["name"] != "amy" {
		t.Fatalf("bo was told %v", m)
	}
	// Handed over once.
	hangUp(t, a, guest, bo)
	if n := a.rdb.Exists(ctx, fmt.Sprintf("gr:rings:%d", bo)).Val(); n != 0 {
		t.Error("the ring still waits")
	}
}

func TestOnlyFriendsWhoCanBeReachedAreRung(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	cy := a.testAccount(t, "cy", "secret1") // no phone
	dee := a.testAccount(t, "dee", "secret1")
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE)`, amy, cy); err != nil {
		t.Fatal(err)
	}
	got := pushes(t)
	host := dialAs(t, a, srv, amy)

	if m, _ := ask(t, host, "ring", dee, "rang"); m["msg"] != "You can only ring friends" {
		t.Errorf("ringing a stranger: %v", m)
	}
	// Twice: a ring that reached nobody does not count against the next one.
	for range 2 {
		if m, _ := ask(t, host, "ring", cy, "rang"); m["msg"] != "They are offline. Try again later" {
			t.Errorf("ringing someone with no phone: %v", m)
		}
	}
	a.as(t, bo, "POST", "/api/settings", map[string]any{"invites": false})
	if m, _ := ask(t, host, "ring", bo, "rang"); m["msg"] != "They are offline. Try again later" {
		t.Errorf("ringing someone who muted invites: %v", m)
	}
	sent(t, got, false)
}

func TestARingIsAnsweredAtTheCallersTable(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	got := pushes(t)
	host := dialAs(t, a, srv, amy)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	sent(t, got, true)
	host.WriteJSON(map[string]any{"t": "create", "name": "amy's", "game": "tictactoe"})
	table := until(t, host, "a seat", typed("joined"))["room"].(string)

	guest := dialAs(t, a, srv, bo)
	until(t, guest, "the ring", typed("ring"))
	if m, _ := ask(t, guest, "answer", amy, "joined"); m["t"] != "joined" || m["room"] != table {
		t.Fatalf("answering: %v, want table %s", m, table)
	}
}

// With the caller at no table, answering opens one and asks them to it, even
// if they appear offline: they asked to be answered.
func TestARingIsAnsweredWithAnInvite(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	got := pushes(t)
	a.as(t, amy, "POST", "/api/settings", map[string]any{"hidden": true})
	host := dialAs(t, a, srv, amy)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	sent(t, got, true)

	guest := dialAs(t, a, srv, bo)
	until(t, guest, "the ring", typed("ring"))
	m, table := ask(t, guest, "answer", amy, "invited")
	if m["t"] != "invited" || table == "" || m["push"] == true {
		t.Fatalf("answering: %v, seated at %q", m, table)
	}
	asked := until(t, host, "the answer", typed("invite"))
	if asked["from"] != float64(bo) || asked["room"] != table || asked["answer"] != true {
		t.Fatalf("amy got %v", asked)
	}
	// The ring is used up: the next one is an ordinary invite, and amy, who
	// appears offline and has no phone, cannot be asked.
	a.rdb.Del(context.Background(), fmt.Sprintf("gr:inv:%d:%d", bo, amy))
	if m, _ := ask(t, guest, "answer", amy, "invited"); m["msg"] != "They are offline. Try again later" {
		t.Errorf("answering twice: %v", m)
	}
	sent(t, got, false)
}

// An app in the background is buzzed and told as well.
func TestARingReachesAnAppInTheBackground(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	ctx := context.Background()
	got := pushes(t)
	host := dialAs(t, a, srv, amy)
	guest := dialAs(t, a, srv, bo)
	guest.WriteJSON(map[string]any{"t": "background"})
	waitKey(t, a, fmt.Sprintf("gr:bg:%d", bo))
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	sent(t, got, true)
	until(t, guest, "the ring", typed("ring"))
	guest.WriteJSON(map[string]any{"t": "foreground"})
	until(t, guest, "the ring again", typed("ring"))
	if n := a.rdb.Exists(ctx, fmt.Sprintf("gr:rings:%d", bo)).Val(); n != 0 {
		t.Error("the ring still waits")
	}
}

// Nobody can be asked to a computer table, so answering from one opens a
// private table first.
func TestTwoWhoRangEachOtherShareATable(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	waitKey(t, a, fmt.Sprintf("gr:on:%d", bo))
	host.WriteJSON(map[string]any{"t": "ring", "to": bo})
	until(t, host, "amy's ring sent", typed("rang"))
	guest.WriteJSON(map[string]any{"t": "ring", "to": amy})
	until(t, guest, "bo's ring sent", typed("rang"))
	host.WriteJSON(map[string]any{"t": "answer", "to": bo})
	guest.WriteJSON(map[string]any{"t": "answer", "to": amy})
	if one, other := seatedAt(t, host), seatedAt(t, guest); one != other {
		t.Fatalf("two tables: %q and %q", one, other)
	}
}

func TestARingIsAnsweredFromAComputerTable(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	guest := dialAs(t, a, srv, bo)
	guest.WriteJSON(map[string]any{"t": "solo", "game": "tictactoe"})
	solo := until(t, guest, "a computer table", typed("joined"))["room"].(string)
	host := dialAs(t, a, srv, amy)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	until(t, guest, "the ring", typed("ring"))
	m, table := ask(t, guest, "answer", amy, "invited")
	if m["t"] != "invited" || table == "" || table == solo {
		t.Fatalf("answering: %v, seated at %q (the computer table was %q)", m, table, solo)
	}
	asked := until(t, host, "the answer", typed("invite"))
	if asked["room"] != table {
		t.Fatalf("amy was asked to %v, bo is at %q", asked["room"], table)
	}
	host.WriteJSON(map[string]any{"t": "join", "room": table})
	if m := until(t, host, "a seat", func(m map[string]any) bool { return m["t"] == "joined" || m["t"] == "error" }); m["t"] != "joined" {
		t.Fatalf("amy could not sit down: %v", m)
	}
}

// The one who rang may be waiting at a table with the app put away.
func answeredWhileAway(t *testing.T) (a *App, srv *httptest.Server, amy, bo int64, host, guest *websocket.Conn, table string) {
	t.Helper()
	a, srv, amy, bo = ringing(t)
	got := pushes(t)
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1)`, amy); err != nil {
		t.Fatal(err)
	}
	host = dialAs(t, a, srv, amy)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	sent(t, got, true)
	host.WriteJSON(map[string]any{"t": "create", "name": "amy's", "game": "tictactoe"})
	table = until(t, host, "a seat", typed("joined"))["room"].(string)
	host.WriteJSON(map[string]any{"t": "background"})
	waitKey(t, a, fmt.Sprintf("gr:bg:%d", amy))

	guest = dialAs(t, a, srv, bo)
	until(t, guest, "the ring", typed("ring"))
	if m, _ := ask(t, guest, "answer", amy, "joined"); m["room"] != table {
		t.Fatalf("answering: %v, want table %s", m, table)
	}
	push := sent(t, got, true)
	if len(push) != 1 || push[0].To != "ExponentPushToken[amy]" || push[0].Body != "bo is at your table" {
		t.Fatalf("amy was told %+v", push)
	}
	return
}

// The app may be gone by the time the notification is tapped.
func TestAnAnswerIsKeptForACallerWhoseAppClosed(t *testing.T) {
	a, srv, amy, bo, host, _, table := answeredWhileAway(t)
	hangUp(t, a, host, amy)
	back := dialAs(t, a, srv, amy)
	m := until(t, back, "the invite", typed("invite"))
	if m["room"] != table || m["from"] != float64(bo) || m["answer"] != true {
		t.Fatalf("amy was sent %v, want bo's answer at %s", m, table)
	}
}

// One who comes back to the app and finds them there is not asked to join.
func TestAnAnswerIsNotRepeatedAtTheTable(t *testing.T) {
	_, _, _, _, host, _, _ := answeredWhileAway(t)
	host.WriteJSON(map[string]any{"t": "foreground"})
	host.WriteJSON(map[string]any{"t": "chat", "text": "here"})
	// Her own line, not one already waiting about bo sitting down.
	said := func(m map[string]any) bool {
		line, _ := m["m"].(map[string]any)
		return m["t"] == "chat" && line["text"] == "here"
	}
	m := until(t, host, "her own line", func(m map[string]any) bool { return said(m) || m["t"] == "invite" })
	if !said(m) {
		t.Fatalf("amy was asked to the table she is at: %v", m)
	}
}

// If the friend has gone again by then, the notice says they had answered.
func TestAnAnswerThatWasLeft(t *testing.T) {
	a, srv, amy, bo, host, guest, _ := answeredWhileAway(t)
	hangUp(t, a, host, amy)
	guest.WriteJSON(map[string]any{"t": "leave"})
	until(t, guest, "leaving", typed("left"))
	back := dialAs(t, a, srv, amy)
	m := until(t, back, "word that bo has gone", typed("missed"))
	if m["from"] != float64(bo) || m["answer"] != true {
		t.Fatalf("amy was sent %v", m)
	}
}

// Ringing from a table of their own keeps it: the ringer may lock their phone
// while the friend comes, and is told when they do.
func TestARingKeepsTheTableItWasSentFrom(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	ctx := context.Background()
	got := pushes(t)
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1)`, amy); err != nil {
		t.Fatal(err)
	}
	host := dialAs(t, a, srv, amy)
	host.WriteJSON(map[string]any{"t": "create", "name": "amy's", "game": "tictactoe"})
	table := until(t, host, "a seat", typed("joined"))["room"].(string)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	sent(t, got, true)
	hangUp(t, a, host, amy)
	// She has been gone longer than a seat is otherwise kept.
	key := "gr:room:" + table
	var room map[string]any
	if err := json.Unmarshal([]byte(a.rdb.Get(ctx, key).Val()), &room); err != nil {
		t.Fatal(err)
	}
	room["members"].([]any)[0].(map[string]any)["away"] = time.Now().Add(-90 * time.Second).UnixMilli()
	b, _ := json.Marshal(room)
	if err := a.rdb.Set(ctx, key, b, time.Minute).Err(); err != nil {
		t.Fatal(err)
	}

	guest := dialAs(t, a, srv, bo)
	until(t, guest, "the ring", typed("ring"))
	if m, _ := ask(t, guest, "answer", amy, "joined", "invited"); m["t"] != "joined" || m["room"] != table {
		t.Fatalf("answering: %v, want a seat at %s", m, table)
	}
	push := sent(t, got, true)
	if len(push) != 1 || push[0].To != "ExponentPushToken[amy]" || push[0].Body != "bo is at your table" {
		t.Fatalf("amy was told %+v", push)
	}
	back := dialAs(t, a, srv, amy)
	if m := until(t, back, "the invite", typed("invite")); m["room"] != table || m["answer"] != true {
		t.Fatalf("amy was sent %v, want bo's answer at %s", m, table)
	}
}

// A table the ringer has left is not one they are waiting at.
func TestARingFromATableSinceLeftOpensAnother(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	got := pushes(t)
	host := dialAs(t, a, srv, amy)
	host.WriteJSON(map[string]any{"t": "create", "name": "amy's", "game": "tictactoe"})
	table := until(t, host, "a seat", typed("joined"))["room"].(string)
	guest := dialAs(t, a, srv, bo)
	guest.WriteJSON(map[string]any{"t": "background"})
	waitKey(t, a, fmt.Sprintf("gr:bg:%d", bo))
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	sent(t, got, true)
	// Someone else is there, so the table outlives her leaving it.
	other := dialAs(t, a, srv, a.testAccount(t, "cy", "secret1"))
	other.WriteJSON(map[string]any{"t": "join", "room": table})
	until(t, other, "a seat", typed("joined"))
	host.WriteJSON(map[string]any{"t": "leave"})
	until(t, host, "leaving", typed("left"))
	guest.WriteJSON(map[string]any{"t": "foreground"})
	m, seat := ask(t, guest, "answer", amy, "invited")
	if m["t"] != "invited" || seat == "" || seat == table {
		t.Fatalf("answering: %v, seated at %q (amy rang from %q)", m, seat, table)
	}
}

// The answer to a ring is not held back because an invite buzzed them a while
// before: they asked for this one. Both ways it can be told.
func TestAnAnswerIsToldAfterAnEarlierInvite(t *testing.T) {
	for _, way := range []struct {
		name, body string
		atTable    bool // who rang is waiting at a table of their own
	}{
		{"asked over", "amy answered your ring. Join them to play", false},
		{"walked in", "amy is at your table", true},
	} {
		t.Run(way.name, func(t *testing.T) {
			a, srv, amy, bo := ringing(t)
			got := pushes(t)
			if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1)`, amy); err != nil {
				t.Fatal(err)
			}
			host := dialAs(t, a, srv, amy)
			if m, _ := ask(t, host, "invite", bo, "invited"); m["t"] != "invited" {
				t.Fatalf("inviting bo: %v", m)
			}
			sent(t, got, true)
			host.WriteJSON(map[string]any{"t": "leave"})
			until(t, host, "leaving", typed("left"))
			hangUp(t, a, host, amy)

			guest := dialAs(t, a, srv, bo)
			if way.atTable {
				guest.WriteJSON(map[string]any{"t": "create", "name": "bo's", "game": "tictactoe"})
				until(t, guest, "a seat", typed("joined"))
			}
			if m, _ := ask(t, guest, "ring", amy, "rang"); m["t"] != "rang" {
				t.Fatalf("ringing amy: %v", m)
			}
			sent(t, got, true)
			guest.WriteJSON(map[string]any{"t": "background"})
			waitKey(t, a, fmt.Sprintf("gr:bg:%d", bo))

			back := dialAs(t, a, srv, amy)
			until(t, back, "the ring", typed("ring"))
			if m, _ := ask(t, back, "answer", bo, "joined", "invited"); m["t"] == "error" {
				t.Fatalf("answering: %v", m)
			}
			push := sent(t, got, true)
			if len(push) != 1 || push[0].To != "ExponentPushToken[bo]" || push[0].Body != way.body {
				t.Fatalf("bo was told %+v", push)
			}
		})
	}
}

// Each answer to a ring is told, however soon after the last one: a ring can be
// answered long after it was made.
func TestASecondAnswerIsToldToo(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	got := pushes(t)
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1)`, amy); err != nil {
		t.Fatal(err)
	}
	guest := dialAs(t, a, srv, bo)
	for round := 1; round <= 2; round++ {
		host := dialAs(t, a, srv, amy)
		if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
			t.Fatalf("round %d, ringing bo: %v", round, m)
		}
		hangUp(t, a, host, amy)
		if m, _ := ask(t, guest, "answer", amy, "invited"); m["t"] != "invited" {
			t.Fatalf("round %d, answering: %v", round, m)
		}
		push := sent(t, got, true)
		if len(push) != 1 || push[0].To != "ExponentPushToken[amy]" || push[0].Body != "bo answered your ring. Join them to play" {
			t.Fatalf("round %d: amy was told %+v", round, push)
		}
		// The wait between two rings has passed.
		a.rdb.Del(context.Background(), fmt.Sprintf("gr:ringgap:%d:%d", amy, bo))
	}
}

// A ring or an invite that waited for the app to open says how long it has
// waited, so that the app does not take an old one for one just made.
func TestAKeptAskSaysItsAge(t *testing.T) {
	for _, kind := range []struct {
		send, done, got, key string
		waited               time.Duration
	}{
		{"ring", "rang", "ring", "gr:rings:%d", 55 * time.Minute},
		{"invite", "invited", "invite", "gr:pend:%d", 9 * time.Minute},
	} {
		t.Run(kind.send, func(t *testing.T) {
			a, srv, amy, bo := ringing(t)
			pushes(t)
			ctx := context.Background()
			host := dialAs(t, a, srv, amy)
			if m, _ := ask(t, host, kind.send, bo, kind.done); m["t"] != kind.done {
				t.Fatalf("asking bo: %v", m)
			}
			// It has been waiting a while.
			key, field := fmt.Sprintf(kind.key, bo), strconv.FormatInt(amy, 10)
			var in map[string]any
			if err := json.Unmarshal([]byte(a.rdb.HGet(ctx, key, field).Val()), &in); err != nil {
				t.Fatal(err)
			}
			in["at"] = time.Now().Add(-kind.waited).UnixMilli()
			b, _ := json.Marshal(in)
			if err := a.rdb.HSet(ctx, key, field, b).Err(); err != nil {
				t.Fatal(err)
			}
			guest := dialAs(t, a, srv, bo)
			m := until(t, guest, "the kept "+kind.send, typed(kind.got))
			ago, _ := m["ago"].(float64)
			if d := time.Duration(ago) * time.Millisecond; d < kind.waited || d > kind.waited+time.Minute {
				t.Fatalf("bo was told it was made %v ago, want about %v: %v", d, kind.waited, m)
			}
		})
	}
}

// A ring after an invite that came to nothing does not leave that invite up.
func TestARingAfterADeadInvite(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	got := pushes(t)
	host := dialAs(t, a, srv, amy)
	guest := dialAs(t, a, srv, bo)
	guest.WriteJSON(map[string]any{"t": "background"})
	waitKey(t, a, fmt.Sprintf("gr:bg:%d", bo))
	if m, _ := ask(t, host, "invite", bo, "invited"); m["t"] != "invited" {
		t.Fatalf("inviting bo: %v", m)
	}
	sent(t, got, true)
	host.WriteJSON(map[string]any{"t": "leave"})
	until(t, host, "leaving", typed("left"))
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	until(t, guest, "the ring", typed("ring"))
	guest.WriteJSON(map[string]any{"t": "foreground"})
	until(t, guest, "the ring again", typed("ring"))
	if m := until(t, guest, "word that the invite is gone", typed("missed")); m["from"] != float64(amy) {
		t.Fatalf("bo was told %v", m)
	}
}

// Ringing someone who appears offline does not get the ringer into their table:
// only who rang is walked into.
func TestARingDoesNotOpenAHiddenFriendsTable(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	// Amy has a phone too, so that the ring to her goes through.
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1)`, amy); err != nil {
		t.Fatal(err)
	}
	hide(t, a, amy)
	host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	host.WriteJSON(map[string]any{"t": "create", "name": "amy's", "game": "tictactoe"})
	hers := seatedAt(t, host)
	guest.WriteJSON(map[string]any{"t": "ring", "to": amy})
	until(t, guest, "the ring sent", typed("rang"))
	guest.WriteJSON(map[string]any{"t": "answer", "to": amy})
	if table := seatedAt(t, guest); table == hers {
		t.Fatal("bo walked into a table amy had not opened to him")
	}
}

func TestAnAnswerDoesNotGoBackToAMeetingTableTheFriendLeft(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	cy := a.testAccount(t, "cy", "secret1")
	host, guest, third := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo), dialAs(t, a, srv, cy)
	waitKey(t, a, fmt.Sprintf("gr:on:%d", bo))
	host.WriteJSON(map[string]any{"t": "create", "name": "amy's", "game": "tictactoe"})
	old := seatedAt(t, host)
	host.WriteJSON(map[string]any{"t": "ring", "to": bo})
	until(t, guest, "amy's ring", typed("ring"))
	guest.WriteJSON(map[string]any{"t": "answer", "to": amy})
	seatedAt(t, guest)
	third.WriteJSON(map[string]any{"t": "join", "room": old})
	seatedAt(t, third)
	for _, c := range []*websocket.Conn{host, guest} {
		c.WriteJSON(map[string]any{"t": "leave"})
		until(t, c, "leaving", typed("left"))
	}
	guest.WriteJSON(map[string]any{"t": "ring", "to": amy})
	until(t, host, "bo's ring", typed("ring"))
	host.WriteJSON(map[string]any{"t": "answer", "to": bo})
	if table := seatedAt(t, host); table == old {
		t.Fatal("amy went back to the table bo had left")
	}
}

func seatedAt(t *testing.T, c *websocket.Conn) string {
	t.Helper()
	return until(t, c, "a seat", typed("joined"))["room"].(string)
}

func hide(t *testing.T, a *App, uid int64) {
	t.Helper()
	if _, err := a.db.Exec(`UPDATE users SET hidden = TRUE WHERE id = $1`, uid); err != nil {
		t.Fatal(err)
	}
}
