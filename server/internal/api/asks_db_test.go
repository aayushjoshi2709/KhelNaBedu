package api

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// row is friend's line on uid's friends list.
func row(t *testing.T, a *App, uid, friend int64) map[string]any {
	t.Helper()
	code, body := a.as(t, uid, "GET", "/api/friends", nil)
	if code != 200 {
		t.Fatalf("friends list: %d %v", code, body)
	}
	for _, f := range body["friends"].([]any) {
		if m := f.(map[string]any); m["id"] == float64(friend) {
			return m
		}
	}
	t.Fatalf("%d is not on the friends list of %d", friend, uid)
	return nil
}

// askedBy reports whether uid's friends list says that from asked them to play
// and has had no answer.
func askedBy(t *testing.T, a *App, uid, from int64) bool {
	t.Helper()
	return row(t, a, uid, from)["askedMe"] != nil
}

// shut reports whether uid's friends list says that friend's table has no place
// for them.
func shut(t *testing.T, a *App, uid, friend int64) bool {
	t.Helper()
	return row(t, a, uid, friend)["shut"] == true
}

// settle waits for the server to have dealt with what c has sent so far.
func settle(t *testing.T, c *websocket.Conn) {
	t.Helper()
	if err := c.WriteJSON(map[string]any{"t": "ping"}); err != nil {
		t.Fatal(err)
	}
	until(t, c, "the ping's answer", typed("pong"))
}

// say sends something that gets no reply and waits for the server to take it in.
func say(t *testing.T, c *websocket.Conn, m map[string]any) {
	t.Helper()
	if err := c.WriteJSON(m); err != nil {
		t.Fatal(err)
	}
	settle(t, c)
}

// walkIn sits c down at the table with this code.
func walkIn(t *testing.T, c *websocket.Conn, table string) {
	t.Helper()
	if err := c.WriteJSON(map[string]any{"t": "join", "room": table}); err != nil {
		t.Fatal(err)
	}
	seatedAt(t, c)
	settle(t, c)
}

// later says "not now" to from.
func later(t *testing.T, c *websocket.Conn, from int64) {
	t.Helper()
	say(t, c, map[string]any{"t": "later", "to": from})
}

func TestARingNobodyAnsweredIsRemembered(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host := dialAs(t, a, srv, amy)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	if !askedBy(t, a, bo, amy) {
		t.Fatal("bo's list does not say that amy asked")
	}
	if askedBy(t, a, amy, bo) {
		t.Error("the one who asked is told that they were asked")
	}

	// The ring itself is gone after an hour. Who asked is not.
	a.rdb.Del(context.Background(), fmt.Sprintf("gr:rings:%d", bo), fmt.Sprintf("gr:rung:%d:%d", amy, bo))
	if !askedBy(t, a, bo, amy) {
		t.Error("forgotten along with the ring")
	}

	// Ringing back takes it up, and now it is amy who was asked.
	guest := dialAs(t, a, srv, bo)
	if m, _ := ask(t, guest, "ring", amy, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing amy back: %v", m)
	}
	if askedBy(t, a, bo, amy) {
		t.Error("bo asked back and is still told about it")
	}
	if !askedBy(t, a, amy, bo) {
		t.Error("amy's list does not say that bo asked")
	}
}

func TestAnAskIsForgottenOnNotNow(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	waitKey(t, a, fmt.Sprintf("gr:on:%d", bo))
	if m, _ := ask(t, host, "invite", bo, "invited"); m["t"] != "invited" {
		t.Fatalf("inviting bo: %v", m)
	}
	if !askedBy(t, a, bo, amy) {
		t.Fatal("bo's list does not say that amy asked")
	}
	later(t, guest, amy)
	if askedBy(t, a, bo, amy) {
		t.Error("still told after saying not now")
	}
}

func TestSittingDownTogetherAnswersTheAsk(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	waitKey(t, a, fmt.Sprintf("gr:on:%d", bo))
	m, table := ask(t, host, "invite", bo, "invited")
	if m["t"] != "invited" || table == "" {
		t.Fatalf("inviting bo: %v, at %q", m, table)
	}
	until(t, guest, "the invite", typed("invite"))
	if !askedBy(t, a, bo, amy) {
		t.Fatal("bo's list does not say that amy asked")
	}
	walkIn(t, guest, table)
	if askedBy(t, a, bo, amy) || askedBy(t, a, amy, bo) {
		t.Error("two at one table are still asking each other")
	}
}

// Who walks into the caller's table while the caller is gone is waiting there:
// the caller is told that they were asked.
func TestAnAnswerNobodySawIsRemembered(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1)`, amy); err != nil {
		t.Fatal(err)
	}
	host := dialAs(t, a, srv, amy)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	hangUp(t, a, host, amy)
	guest := dialAs(t, a, srv, bo)
	if m, _ := ask(t, guest, "answer", amy, "invited"); m["t"] != "invited" {
		t.Fatalf("answering: %v", m)
	}
	if askedBy(t, a, bo, amy) {
		t.Error("bo answered and is still told that amy asked")
	}
	if !askedBy(t, a, amy, bo) {
		t.Error("amy's list does not say that bo is asking")
	}
}

func TestAnAskLapsesAndGoesWithTheAccount(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	ctx := context.Background()
	pushes(t)
	host := dialAs(t, a, srv, amy)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	key, field := fmt.Sprintf("gr:asked:%d", bo), fmt.Sprint(amy)
	old := time.Now().Add(-25 * time.Hour).UnixMilli()
	if err := a.rdb.HSet(ctx, key, field, old).Err(); err != nil {
		t.Fatal(err)
	}
	if askedBy(t, a, bo, amy) {
		t.Error("an ask from yesterday is still shown")
	}
	a.rdb.HSet(ctx, key, field, time.Now().UnixMilli())
	a.hub.Gone(amy)
	if a.rdb.HExists(ctx, key, field).Val() {
		t.Error("a deleted account is still remembered as asking")
	}
}

// The caller rings from their table and puts the app away, the friend walks in,
// the caller comes back: they have met, and neither is still asking.
func TestComingBackToTheTableMeetsWhoWalkedIn(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host := dialAs(t, a, srv, amy)
	if err := host.WriteJSON(map[string]any{"t": "create", "game": "ludo"}); err != nil {
		t.Fatal(err)
	}
	seatedAt(t, host)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	say(t, host, map[string]any{"t": "background"})
	guest := dialAs(t, a, srv, bo)
	if m, table := ask(t, guest, "answer", amy, "joined"); m["t"] != "joined" || table == "" {
		t.Fatalf("answering: %v", m)
	}
	settle(t, guest)
	if askedBy(t, a, bo, amy) {
		t.Error("bo answered and is still told that amy asked")
	}
	if !askedBy(t, a, amy, bo) {
		t.Fatal("amy was away and is not told that bo came")
	}
	say(t, host, map[string]any{"t": "foreground"})
	if askedBy(t, a, amy, bo) {
		t.Error("back at the table with bo and still told that he is asking")
	}
}

// Someone who has put the app away has not been met, though they are seated.
func TestSomeoneNotLookingHasNotBeenMet(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	waitKey(t, a, fmt.Sprintf("gr:on:%d", bo))
	m, table := ask(t, host, "invite", bo, "invited")
	if m["t"] != "invited" || table == "" {
		t.Fatalf("inviting bo: %v, at %q", m, table)
	}
	say(t, host, map[string]any{"t": "background"})
	walkIn(t, guest, table)
	if !askedBy(t, a, bo, amy) {
		t.Error("amy has put the app away: bo has not met her")
	}
	say(t, host, map[string]any{"t": "foreground"})
	if askedBy(t, a, bo, amy) {
		t.Error("amy came back and bo is still told that she asked")
	}
}

// A seat held for someone who dropped is not them.
func TestAHeldSeatIsNotTheFriend(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host := dialAs(t, a, srv, amy)
	m, table := ask(t, host, "invite", bo, "invited")
	if m["t"] != "invited" || table == "" {
		t.Fatalf("inviting bo: %v, at %q", m, table)
	}
	hangUp(t, a, host, amy)
	walkIn(t, dialAs(t, a, srv, bo), table)
	if !askedBy(t, a, bo, amy) {
		t.Error("only amy's empty seat was there, and her ask is forgotten")
	}
}

// Nothing is left of an ask when the two stop being friends.
func TestAnAskGoesWithTheFriendship(t *testing.T) {
	for _, path := range []string{"/api/friends/remove", "/api/block"} {
		t.Run(path, func(t *testing.T) {
			a, srv, amy, bo := ringing(t)
			pushes(t)
			host := dialAs(t, a, srv, amy)
			if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
				t.Fatalf("ringing bo: %v", m)
			}
			if code, body := a.as(t, bo, "POST", path, map[string]any{"id": amy}); code != 200 {
				t.Fatalf("%s: %d %v", path, code, body)
			}
			if a.rdb.HExists(context.Background(), fmt.Sprintf("gr:asked:%d", bo), fmt.Sprint(amy)).Val() {
				t.Error("the ask is still there")
			}
		})
	}
}

// A friend's table with no place for me is marked, so that the app offers no
// button that would fail.
func TestATableThatCannotBeSatAtIsMarked(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	cara := a.testAccount(t, "cara", "secret1")
	host, third := dialAs(t, a, srv, bo), dialAs(t, a, srv, cara)

	// A game of strangers takes nobody once it has begun. (The pool may hold a
	// table an earlier run left behind.)
	a.rdb.Del(context.Background(), "gr:mm:snakes")
	if err := host.WriteJSON(map[string]any{"t": "match", "game": "snakes"}); err != nil {
		t.Fatal(err)
	}
	walkIn(t, third, seatedAt(t, host))
	if shut(t, a, amy, bo) {
		t.Error("a waiting table with room at it is marked shut")
	}
	for wait := time.Now().Add(20 * time.Second); !shut(t, a, amy, bo); time.Sleep(200 * time.Millisecond) {
		if time.Now().After(wait) {
			t.Fatal("the game never started, or a running one is not marked")
		}
	}

	// A table with someone amy has blocked at it is not marked, or her list
	// would show when that person sits down with her friend. It still refuses her.
	say(t, host, map[string]any{"t": "leave"})
	say(t, third, map[string]any{"t": "leave"})
	if err := host.WriteJSON(map[string]any{"t": "create", "game": "ludo"}); err != nil {
		t.Fatal(err)
	}
	table := seatedAt(t, host)
	walkIn(t, third, table)
	if shut(t, a, amy, bo) {
		t.Error("a private table with room at it is marked shut")
	}
	if code, body := a.as(t, amy, "POST", "/api/block", map[string]any{"id": cara}); code != 200 {
		t.Fatalf("blocking cara: %d %v", code, body)
	}
	if shut(t, a, amy, bo) {
		t.Error("the list tells amy that someone she blocked has sat down with bo")
	}
	mine := dialAs(t, a, srv, amy)
	if err := mine.WriteJSON(map[string]any{"t": "join", "room": table}); err != nil {
		t.Fatal(err)
	}
	if m := until(t, mine, "the refusal", typed("error")); m["msg"] != "You can't join that table" {
		t.Errorf("joining a table with someone she blocked: %v", m)
	}
}

// Someone may sit down between a question appearing and its being answered.
func TestAskingSomeoneAlreadyHereIsNotRemembered(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	waitKey(t, a, fmt.Sprintf("gr:on:%d", bo))
	if err := host.WriteJSON(map[string]any{"t": "create", "game": "ludo"}); err != nil {
		t.Fatal(err)
	}
	walkIn(t, guest, seatedAt(t, host))
	if m, _ := ask(t, host, "invite", bo, "invited"); m["t"] != "invited" {
		t.Fatalf("inviting bo: %v", m)
	}
	if askedBy(t, a, bo, amy) {
		t.Error("bo is at the table and is told that amy asked him to play")
	}
}

// "Join" answers a ring as "Play together" does.
func TestJoiningTellsACallerWhoIsNotLooking(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	got := pushes(t)
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1)`, amy); err != nil {
		t.Fatal(err)
	}
	host := dialAs(t, a, srv, amy)
	if err := host.WriteJSON(map[string]any{"t": "create", "game": "ludo"}); err != nil {
		t.Fatal(err)
	}
	table := seatedAt(t, host)
	if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing bo: %v", m)
	}
	sent(t, got, true) // bo's ring
	say(t, host, map[string]any{"t": "background"})

	guest := dialAs(t, a, srv, bo)
	walkIn(t, guest, table)
	push := sent(t, got, true)
	if len(push) != 1 || push[0].Body != "bo is at your table" {
		t.Fatalf("amy was sent %+v", push)
	}
	if !askedBy(t, a, amy, bo) || askedBy(t, a, bo, amy) {
		t.Errorf("amy is asked: %v, bo still is: %v", askedBy(t, a, amy, bo), askedBy(t, a, bo, amy))
	}
	// Once: coming back to the table buzzes nobody.
	say(t, guest, map[string]any{"t": "leave"})
	walkIn(t, guest, table)
	sent(t, got, false)
}

// The app sends "join" by itself when its line returns. That is not someone
// arriving, so it must not be told as one.
func TestARejoinTellsNobody(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	got := pushes(t)
	host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	waitKey(t, a, fmt.Sprintf("gr:on:%d", amy))
	if err := host.WriteJSON(map[string]any{"t": "create", "game": "ludo"}); err != nil {
		t.Fatal(err)
	}
	table := seatedAt(t, host)
	if m, _ := ask(t, guest, "ring", amy, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing amy: %v", m)
	}
	// bo walks into amy's table while she is not looking, and puts his own
	// phone down: the two have never met.
	say(t, host, map[string]any{"t": "background"})
	walkIn(t, guest, table)
	say(t, guest, map[string]any{"t": "background"})
	sent(t, got, false)
	hangUp(t, a, host, amy)
	walkIn(t, dialAs(t, a, srv, amy), table)
	sent(t, got, false)
}

// Two who have met have answered each other's rings, and two who are friends no
// longer are not told of each other.
func TestARingIsUsedUpByMeetingAndByParting(t *testing.T) {
	for _, how := range []string{"met", "unfriended"} {
		t.Run(how, func(t *testing.T) {
			a, srv, amy, bo := ringing(t)
			got := pushes(t)
			if _, err := a.db.Exec(`INSERT INTO devices (token, uid) VALUES ('ExponentPushToken[amy]', $1)`, amy); err != nil {
				t.Fatal(err)
			}
			host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
			waitKey(t, a, fmt.Sprintf("gr:on:%d", bo))
			if m, _ := ask(t, host, "ring", bo, "rang"); m["t"] != "rang" {
				t.Fatalf("ringing bo: %v", m)
			}
			if how == "met" {
				// At bo's table, so that it is the caller who walks in.
				if err := guest.WriteJSON(map[string]any{"t": "create", "game": "ludo"}); err != nil {
					t.Fatal(err)
				}
				walkIn(t, host, seatedAt(t, guest))
				say(t, host, map[string]any{"t": "leave"})
				say(t, guest, map[string]any{"t": "leave"})
			} else if code, body := a.as(t, amy, "POST", "/api/friends/remove", map[string]any{"id": bo}); code != 200 {
				t.Fatalf("removing bo: %d %v", code, body)
			}
			// Later amy sits at another table with her phone down, and bo joins it.
			if err := host.WriteJSON(map[string]any{"t": "create", "game": "ludo"}); err != nil {
				t.Fatal(err)
			}
			table := seatedAt(t, host)
			say(t, host, map[string]any{"t": "background"})
			walkIn(t, guest, table)
			sent(t, got, false)
		})
	}
}

// A ring still on screen when the two are already at a matched table takes
// nobody off it.
func TestAnsweringSomeoneAlreadyHereStaysPut(t *testing.T) {
	a, srv, amy, bo := ringing(t)
	pushes(t)
	host, guest := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	waitKey(t, a, fmt.Sprintf("gr:on:%d", amy))
	if m, _ := ask(t, guest, "ring", amy, "rang"); m["t"] != "rang" {
		t.Fatalf("ringing amy: %v", m)
	}
	a.rdb.Del(context.Background(), "gr:mm:snakes")
	if err := host.WriteJSON(map[string]any{"t": "match", "game": "snakes"}); err != nil {
		t.Fatal(err)
	}
	table := seatedAt(t, host)
	walkIn(t, guest, table)
	say(t, host, map[string]any{"t": "answer", "to": bo})
	if _, at, _ := a.hub.Presence([]int64{amy}); at[0] != table {
		t.Errorf("amy was moved from %s to %q", table, at[0])
	}
}
