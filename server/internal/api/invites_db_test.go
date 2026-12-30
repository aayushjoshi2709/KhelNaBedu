package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// An invite sent while a friend is not in the app waits for them.
func TestInviteWaitsForAFriendWhoIsAway(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	ctx := context.Background()
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	cy := a.testAccount(t, "cy", "secret1")
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE), ($1, $3, TRUE)`, amy, bo, cy); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	got := pushes(t)

	// reach is what amy's friends list says about reaching someone offline.
	reach := func(who int64) bool {
		t.Helper()
		_, out := a.as(t, amy, "GET", "/api/friends", nil)
		for _, f := range out["friends"].([]any) {
			if f := f.(map[string]any); f["id"] == float64(who) {
				return f["reach"] == true
			}
		}
		t.Fatalf("%d is not in the friends list", who)
		return false
	}
	if reach(bo) {
		t.Error("bo has no phone registered, but is shown as reachable")
	}
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[bo]', $1)`, bo); err != nil {
		t.Fatal(err)
	}
	if !reach(bo) {
		t.Error("bo has a phone, but is not shown as reachable")
	}
	a.as(t, bo, "POST", "/api/settings", map[string]any{"invites": false})
	if reach(bo) {
		t.Error("bo muted invites, but is shown as reachable")
	}
	a.as(t, bo, "POST", "/api/settings", map[string]any{"invites": true, "hidden": true})
	if !reach(bo) {
		t.Error("appearing offline changed whether bo can be reached")
	}
	a.as(t, bo, "POST", "/api/settings", map[string]any{"hidden": false})

	dial := func(uid int64) *websocket.Conn {
		t.Helper()
		c, _, err := a.wsClient(t, srv, uid)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { c.Close() })
		return c
	}
	// gone closes a connection and waits until the server has seen it go.
	gone := func(c *websocket.Conn, uid int64) {
		t.Helper()
		c.Close()
		deadline := time.Now().Add(5 * time.Second)
		for a.rdb.Exists(ctx, fmt.Sprintf("gr:on:%d", uid)).Val() != 0 {
			if time.Now().After(deadline) {
				t.Fatalf("%d still shows as connected", uid)
			}
			time.Sleep(10 * time.Millisecond)
		}
	}
	// quiet fails the test if an invite, or word of a missed one, is waiting.
	quiet := func(c *websocket.Conn) {
		t.Helper()
		c.WriteJSON(map[string]any{"t": "ping"})
		until(t, c, "the pong", func(m map[string]any) bool {
			if m["t"] == "invite" || m["t"] == "missed" {
				t.Errorf("handed over: %v", m)
			}
			return m["t"] == "pong"
		})
	}
	host := dial(amy)
	table := ""
	// invite has amy invite someone and returns what she is told.
	invite := func(to int64) map[string]any {
		t.Helper()
		a.rdb.Del(ctx, fmt.Sprintf("gr:inv:%d:%d", amy, to), fmt.Sprintf("gr:push:invite:%d:%d", amy, to))
		host.WriteJSON(map[string]any{"t": "invite", "to": to})
		return until(t, host, "an answer", func(m map[string]any) bool {
			if m["t"] == "joined" {
				table = m["room"].(string)
			}
			return m["t"] == "invited" || m["t"] == "error"
		})
	}

	// Nothing is kept for an invite that was refused.
	if m := invite(cy); m["msg"] != "They are offline. Try again later" {
		t.Fatalf("inviting someone with no phone: %v", m)
	}
	sent(t, got, false)
	if n := a.rdb.Exists(ctx, fmt.Sprintf("gr:pend:%d", cy)).Val(); n != 0 {
		t.Error("a refused invite was kept")
	}

	if m := invite(bo); m["t"] != "invited" || m["push"] != true {
		t.Fatalf("inviting someone away: %v", m)
	}
	sent(t, got, true)
	guest := dial(bo)
	m := until(t, guest, "the invite", typed("invite"))
	if table == "" || m["room"] != table || m["name"] != "amy" || m["from"] != float64(amy) {
		t.Fatalf("on opening the app bo got %v, amy is at %q", m, table)
	}
	// It is handed over once.
	gone(guest, bo)
	guest = dial(bo)
	quiet(guest)
	// In the app but appearing offline, bo must read as someone away does.
	a.as(t, bo, "POST", "/api/settings", map[string]any{"hidden": true})
	if !reach(bo) {
		t.Error("appearing offline while in the app gives bo away")
	}
	a.as(t, bo, "POST", "/api/settings", map[string]any{"hidden": false})
	gone(guest, bo)

	// The table it was for is gone: bo is told who asked, not sent to it.
	invite(bo)
	host.WriteJSON(map[string]any{"t": "leave"})
	until(t, host, "leaving", typed("left"))
	guest = dial(bo)
	m = until(t, guest, "word of it", func(m map[string]any) bool { return m["t"] == "invite" || m["t"] == "missed" })
	if m["t"] != "missed" || m["name"] != "amy" || m["room"] != nil {
		t.Fatalf("after amy left: %v", m)
	}
	gone(guest, bo)

	// Nothing from someone who is no longer a friend.
	invite(bo)
	if _, err := a.db.Exec(`DELETE FROM friends WHERE a = $1 AND b = $2`, amy, bo); err != nil {
		t.Fatal(err)
	}
	guest = dial(bo)
	quiet(guest)
	gone(guest, bo)

	// Deleting an account drops what was waiting for it.
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE)`, amy, bo); err != nil {
		t.Fatal(err)
	}
	invite(bo)
	key := fmt.Sprintf("gr:pend:%d", bo)
	if a.rdb.Exists(ctx, key).Val() != 1 || a.rdb.TTL(ctx, key).Val() > 10*time.Minute || a.rdb.TTL(ctx, key).Val() <= 9*time.Minute {
		t.Errorf("waiting invite: exists %d, ttl %s", a.rdb.Exists(ctx, key).Val(), a.rdb.TTL(ctx, key).Val())
	}
	a.hub.Gone(bo)
	if a.rdb.Exists(ctx, key).Val() != 0 {
		t.Error("an invite for a deleted account was left behind")
	}
}

// dialAs opens a player's connection, closed when the test ends.
func dialAs(t *testing.T, a *App, srv *httptest.Server, uid int64) *websocket.Conn {
	t.Helper()
	c, _, err := a.wsClient(t, srv, uid)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Close() })
	return c
}

// hangUp closes a connection and waits until the server has seen it go.
func hangUp(t *testing.T, a *App, c *websocket.Conn, uid int64) {
	t.Helper()
	c.Close()
	deadline := time.Now().Add(5 * time.Second)
	for a.rdb.Exists(context.Background(), fmt.Sprintf("gr:on:%d", uid)).Val() != 0 {
		if time.Now().After(deadline) {
			t.Fatalf("%d still shows as connected", uid)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

// The one who asked may put their phone down while the friend comes.
func TestAnInviteOutlastsTheAskerLeavingTheApp(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	ctx := context.Background()
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE)`, amy, bo); err != nil {
		t.Fatal(err)
	}
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[bo]', $1)`, bo); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	got := pushes(t)
	table := ""
	// ask has amy invite bo, buzzing him or not.
	ask := func(host *websocket.Conn, buzzed bool) {
		t.Helper()
		a.rdb.Del(ctx, fmt.Sprintf("gr:inv:%d:%d", amy, bo))
		host.WriteJSON(map[string]any{"t": "invite", "to": bo})
		m := until(t, host, "an answer", func(m map[string]any) bool {
			if m["t"] == "joined" {
				table = m["room"].(string)
			}
			return m["t"] == "invited" || m["t"] == "error"
		})
		if m["t"] != "invited" || m["push"] != true {
			t.Fatalf("inviting bo: %v", m)
		}
		if m := sent(t, got, buzzed); buzzed && len(m) == 1 && m[0].TTL != 600 {
			t.Errorf("an invite push lives %d s, want as long as the invite waits", m[0].TTL)
		} else if buzzed && len(m) == 1 && m[0].ChannelID != phoneChannel {
			t.Errorf("an invite push goes to the Android channel %q, want the app's own", m[0].ChannelID)
		}
	}
	word := func(c *websocket.Conn) map[string]any {
		t.Helper()
		return until(t, c, "word of the invite", func(m map[string]any) bool { return m["t"] == "invite" || m["t"] == "missed" })
	}

	host := dialAs(t, a, srv, amy)
	ask(host, true)
	ask(host, false) // one buzz from a friend is enough for a while
	hangUp(t, a, host, amy)
	if ttl := a.rdb.TTL(ctx, "gr:room:"+table).Val(); ttl <= 3*time.Minute {
		t.Errorf("the table lasts only %s after amy's phone went quiet", ttl)
	}
	guest := dialAs(t, a, srv, bo)
	if m := word(guest); m["t"] != "invite" || m["room"] != table {
		t.Fatalf("with amy just gone, bo got %v", m)
	}
	guest.WriteJSON(map[string]any{"t": "join", "room": table})
	until(t, guest, "a seat", typed("joined"))
	guest.WriteJSON(map[string]any{"t": "leave"})
	until(t, guest, "leaving", typed("left"))
	hangUp(t, a, guest, bo)

	// He has seen the last one, so the next need not wait long to buzz.
	gate := fmt.Sprintf("gr:push:invite:%d:%d", amy, bo)
	if ttl := a.rdb.TTL(ctx, gate).Val(); ttl <= 0 || ttl > 2*time.Minute {
		t.Errorf("after bo opened the invite the next buzz waits %s", ttl)
	}
	a.rdb.Del(ctx, gate) // those two minutes pass
	host = dialAs(t, a, srv, amy)
	ask(host, true)
	hangUp(t, a, host, amy)
	// Gone longer than the seat is kept, amy is not there to join.
	key := "gr:room:" + table
	var room map[string]any
	if err := json.Unmarshal([]byte(a.rdb.Get(ctx, key).Val()), &room); err != nil {
		t.Fatal(err)
	}
	room["members"].([]any)[0].(map[string]any)["away"] = time.Now().Add(-4 * time.Minute).UnixMilli()
	b, _ := json.Marshal(room)
	if err := a.rdb.Set(ctx, key, b, time.Minute).Err(); err != nil {
		t.Fatal(err)
	}
	guest = dialAs(t, a, srv, bo)
	if m := word(guest); m["t"] != "missed" {
		t.Fatalf("with amy long gone, bo got %v", m)
	}
	hangUp(t, a, guest, bo)

	// At night nothing buzzes, and the answer is the same: a refusal would
	// tell amy what time it is for him.
	now := time.Now().UTC()
	offset := (1-now.Hour())*60 - now.Minute()
	if offset < -12*60 {
		offset += 24 * 60
	}
	a.as(t, bo, "POST", "/api/settings", map[string]any{"quiet": true, "tz": offset})
	host = dialAs(t, a, srv, amy)
	ask(host, false)
	guest = dialAs(t, a, srv, bo)
	if m := word(guest); m["t"] != "invite" || m["room"] != table {
		t.Fatalf("the invite sent at night: %v", m)
	}
	hangUp(t, a, guest, bo)

	// Amy's app starting afresh leaves her connected but not at the table, so
	// bo is not sent to wait there for her.
	ask(host, false)
	hangUp(t, a, host, amy)
	dialAs(t, a, srv, amy)
	deadline := time.Now().Add(5 * time.Second)
	for a.rdb.Exists(ctx, fmt.Sprintf("gr:on:%d", amy)).Val() == 0 {
		if time.Now().After(deadline) {
			t.Fatal("amy does not show as connected")
		}
		time.Sleep(10 * time.Millisecond)
	}
	guest = dialAs(t, a, srv, bo)
	if m := word(guest); m["t"] != "missed" {
		t.Fatalf("with amy back but not at the table, bo got %v", m)
	}
}

// A phone app in the background is still connected, but nobody is looking.
func TestAnInviteReachesAnAppInTheBackground(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	ctx := context.Background()
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	cy := a.testAccount(t, "cy", "secret1") // has no phone to push to
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE), ($1, $3, TRUE)`, amy, bo, cy); err != nil {
		t.Fatal(err)
	}
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[bo]', $1)`, bo); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	got := pushes(t)

	// wait polls until a presence key is there, or gone.
	wait := func(key string, uid int64, there bool) {
		t.Helper()
		deadline := time.Now().Add(5 * time.Second)
		for (a.rdb.Exists(ctx, fmt.Sprintf("%s:%d", key, uid)).Val() != 0) != there {
			if time.Now().After(deadline) {
				t.Fatalf("%s:%d: want there=%v", key, uid, there)
			}
			time.Sleep(10 * time.Millisecond)
		}
	}
	// shown is how amy's friends list has someone.
	shown := func(who int64) (online, reach bool, room string) {
		t.Helper()
		_, out := a.as(t, amy, "GET", "/api/friends", nil)
		for _, f := range out["friends"].([]any) {
			if f := f.(map[string]any); f["id"] == float64(who) {
				room, _ = f["room"].(string)
				return f["online"] == true, f["reach"] == true, room
			}
		}
		t.Fatalf("%d is not in the friends list", who)
		return
	}
	say := func(c *websocket.Conn, kind string) {
		t.Helper()
		if err := c.WriteJSON(map[string]any{"t": kind}); err != nil {
			t.Fatal(err)
		}
	}
	host := dialAs(t, a, srv, amy)
	table := ""
	invite := func(to int64) map[string]any {
		t.Helper()
		a.rdb.Del(ctx, fmt.Sprintf("gr:inv:%d:%d", amy, to), fmt.Sprintf("gr:push:invite:%d:%d", amy, to))
		host.WriteJSON(map[string]any{"t": "invite", "to": to})
		return until(t, host, "an answer", func(m map[string]any) bool {
			if m["t"] == "joined" {
				table = m["room"].(string)
			}
			return m["t"] == "invited" || m["t"] == "error"
		})
	}
	word := func(c *websocket.Conn) map[string]any {
		t.Helper()
		return until(t, c, "word of the invite", func(m map[string]any) bool { return m["t"] == "invite" || m["t"] == "missed" })
	}

	guest := dialAs(t, a, srv, bo)
	wait("gr:on", bo, true)
	say(guest, "background")
	wait("gr:on", bo, false)
	wait("gr:bg", bo, true)
	if online, reach, _ := shown(bo); online || !reach {
		t.Errorf("bo in the background: online %v, reachable %v", online, reach)
	}
	// Both ways: the phone buzzes, and the app has the invite for when it is seen.
	if m := invite(bo); m["t"] != "invited" || m["push"] != true {
		t.Fatalf("inviting bo in the background: %v", m)
	}
	sent(t, got, true)
	if m := word(guest); m["t"] != "invite" || m["room"] != table {
		t.Fatalf("over the connection bo got %v", m)
	}
	say(guest, "foreground")
	if m := word(guest); m["t"] != "invite" || m["room"] != table {
		t.Fatalf("on coming back bo got %v", m)
	}
	wait("gr:on", bo, true)
	wait("gr:bg", bo, false)
	if n := a.rdb.Exists(ctx, fmt.Sprintf("gr:pend:%d", bo)).Val(); n != 0 {
		t.Error("the invite is still waiting after bo saw it")
	}

	// Waiting at a table, bo can be joined, so still shows as online.
	guest.WriteJSON(map[string]any{"t": "join", "room": table})
	until(t, guest, "a seat", typed("joined"))
	say(guest, "background")
	wait("gr:bg", bo, true)
	if online, _, room := shown(bo); !online || room != table {
		t.Errorf("bo waiting at the table in the background: online %v, room %q", online, room)
	}
	if m := invite(bo); m["push"] != true {
		t.Errorf("inviting bo, away from a table: %v", m)
	}
	sent(t, got, true) // though shown as online, bo is not looking
	word(guest)
	say(guest, "foreground")
	guest.WriteJSON(map[string]any{"t": "leave"})
	until(t, guest, "leaving", typed("left"))

	// Left again before the friend who asked went.
	say(guest, "background")
	wait("gr:bg", bo, true)
	invite(bo)
	sent(t, got, true)
	word(guest)
	host.WriteJSON(map[string]any{"t": "leave"})
	until(t, host, "leaving", typed("left"))
	say(guest, "foreground")
	if m := word(guest); m["t"] != "missed" || m["from"] != float64(amy) {
		t.Fatalf("after amy left bo got %v", m)
	}
	hangUp(t, a, guest, bo)

	// An app that connects from the background is not handed what waits for it
	// until it is in front.
	invite(bo)
	sent(t, got, true)
	u := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws?away=1&token=" + a.sign(bo, a.username(bo))
	guest, _, err := websocket.DefaultDialer.Dial(u, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { guest.Close() })
	wait("gr:bg", bo, true)
	say(guest, "ping")
	until(t, guest, "the pong", func(m map[string]any) bool {
		if m["t"] == "invite" || m["t"] == "missed" {
			t.Errorf("handed to an app in the background: %v", m)
		}
		return m["t"] == "pong"
	})
	say(guest, "foreground")
	if m := word(guest); m["t"] != "invite" || m["room"] != table {
		t.Fatalf("on coming to the front bo got %v", m)
	}

	// With no phone to push to, the app in the background is still reached,
	// and the friends list still offers to ask.
	other := dialAs(t, a, srv, cy)
	wait("gr:on", cy, true)
	say(other, "background")
	wait("gr:bg", cy, true)
	if online, reach, _ := shown(cy); online || !reach {
		t.Errorf("cy, no phone, in the background: online %v, reachable %v", online, reach)
	}
	if m := invite(cy); m["t"] != "invited" || m["push"] != true {
		t.Fatalf("inviting cy in the background: %v", m)
	}
	sent(t, got, false)
	word(other)
	// Appearing offline, cy is answered for like anyone who is not there.
	a.as(t, cy, "POST", "/api/settings", map[string]any{"hidden": true})
	if online, reach, _ := shown(cy); online || reach {
		t.Errorf("hidden cy in the background: online %v, reachable %v", online, reach)
	}
	if m := invite(cy); m["msg"] != "They are offline. Try again later" {
		t.Errorf("inviting hidden cy in the background: %v", m)
	}
}

// When a player's app dials again before the old connection is gone, the old
// one closing must not say where the player is.
func TestAReplacedConnectionSaysNothing(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	ctx := context.Background()
	bo := a.testAccount(t, "bo", "secret1")
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	on := func() string { return a.rdb.Get(ctx, fmt.Sprintf("gr:on:%d", bo)).Val() }
	// stays fails if where bo is changes while the old connection goes.
	stays := func(want string) {
		t.Helper()
		for deadline := time.Now().Add(700 * time.Millisecond); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
			if got := on(); got != want {
				t.Fatalf("bo shows as %q, want %q", got, want)
			}
		}
	}

	old := dialAs(t, a, srv, bo)
	old.WriteJSON(map[string]any{"t": "create", "game": "ludo"})
	table := until(t, old, "a table", typed("joined"))["room"].(string)
	// The app dials again, from the background, and walks back to its table.
	u := "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws?away=1&token=" + a.sign(bo, a.username(bo))
	next, _, err := websocket.DefaultDialer.Dial(u, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { next.Close() })
	next.WriteJSON(map[string]any{"t": "join", "room": table})
	until(t, next, "the seat again", typed("joined"))
	closes(t, old)
	stays(table)

	// And one that has itself gone again is not brought back by the old one.
	old = dialAs(t, a, srv, bo)
	old.WriteJSON(map[string]any{"t": "create", "game": "ludo"})
	until(t, old, "a table", typed("joined"))
	brief := dialAs(t, a, srv, bo)
	hangUp(t, a, brief, bo)
	closes(t, old)
	stays("")
}

// A table that cannot be joined does not cost the seat one has.
func TestJoiningAGoneTableKeepsYourSeat(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	ctx := context.Background()
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	guest := dialAs(t, a, srv, bo)
	guest.WriteJSON(map[string]any{"t": "create", "name": "Test", "game": "tictactoe"})
	mine := until(t, guest, "a table", typed("joined"))["room"].(string)
	guest.WriteJSON(map[string]any{"t": "join", "room": "ZZZZZ"})
	m := until(t, guest, "a refusal", func(m map[string]any) bool { return m["t"] == "left" || m["t"] == "error" })
	if m["msg"] != "Table not found. It may have closed" {
		t.Fatalf("joining a table that is gone: %v", m)
	}
	if !strings.Contains(a.rdb.Get(ctx, "gr:room:"+mine).Val(), fmt.Sprintf(`"id":%d,`, bo)) {
		t.Fatal("bo lost his seat for a table that does not exist")
	}

	// One that exists but will not take him: he is told he has left his own.
	host := dialAs(t, a, srv, amy)
	host.WriteJSON(map[string]any{"t": "solo", "game": "tictactoe"})
	theirs := until(t, host, "a table", typed("joined"))["room"].(string)
	guest.WriteJSON(map[string]any{"t": "join", "room": theirs})
	until(t, guest, "word that he left", typed("left"))
	if m := until(t, guest, "why", typed("error")); m["msg"] != "That table is private" {
		t.Fatalf("joining a private table: %v", m)
	}
}

// A friend playing the computer is online and can be asked to play: their table
// takes nobody else, so nobody is sent to it.
func TestAGameAgainstTheComputerIsNotATableToJoin(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE)`, amy, bo); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	guest := dialAs(t, a, srv, bo)
	seen := func(want string) {
		t.Helper()
		deadline := time.Now().Add(5 * time.Second)
		for {
			_, out := a.as(t, amy, "GET", "/api/friends", nil)
			f := out["friends"].([]any)[0].(map[string]any)
			got := fmt.Sprintf("%v %q", f["online"], f["room"])
			if got == want {
				return
			}
			if time.Now().After(deadline) {
				t.Fatalf("bo is seen as %s, not %s", got, want)
			}
			time.Sleep(20 * time.Millisecond)
		}
	}
	guest.WriteJSON(map[string]any{"t": "solo", "game": "tictactoe"})
	until(t, guest, "a table", typed("joined"))
	seen(`true ""`)
	// With the app put away they are at no table, and so not online; back in
	// front they are, and still at none.
	guest.WriteJSON(map[string]any{"t": "background"})
	seen(`false ""`)
	guest.WriteJSON(map[string]any{"t": "foreground"})
	seen(`true ""`)
	// A table of their own is one that can be joined, as before.
	guest.WriteJSON(map[string]any{"t": "create", "name": "Test", "game": "tictactoe"})
	table := until(t, guest, "their own table", typed("joined"))["room"].(string)
	seen(fmt.Sprintf("true %q", table))
}
