package api

import (
	"net/http/httptest"
	"testing"

	"github.com/gorilla/websocket"
)

// "New game with someone new" asks for a match from the table being left. It
// must not put the player back there, even when that table has a free seat and
// no other is waiting.
func TestMatchNeverSeatsAPlayerBackAtTheTableTheyLeave(t *testing.T) {
	a := testApp(t)
	t.Cleanup(a.hub.Drain)
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	amy, bo := a.testAccount(t, "amy", ""), a.testAccount(t, "bo", "")
	a.rdb.Del(t.Context(), "gr:mm:tod") // tables left waiting by other runs
	one, two := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo)
	table := matched(t, one)
	if got := matched(t, two); got != table {
		t.Fatalf("bo was seated at %s, not with amy at %s", got, table)
	}
	if got := matched(t, one); got == table {
		t.Errorf("amy was seated back at %s", got)
	}
}

// A try that fails has already taken the player off their table. The next one
// must still not bring them back to it.
func TestMatchSkipsTheTableLeftAfterAFailedTry(t *testing.T) {
	a := testApp(t)
	t.Cleanup(a.hub.Drain)
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	amy, bo, cy := a.testAccount(t, "amy", ""), a.testAccount(t, "bo", ""), a.testAccount(t, "cy", "")
	a.rdb.Del(t.Context(), "gr:mm:tod")
	one, two, three := dialAs(t, a, srv, amy), dialAs(t, a, srv, bo), dialAs(t, a, srv, cy)
	// cy's table waits first in the pool, and amy may not sit at it.
	shut := matched(t, three)
	if _, err := a.db.Exec(`INSERT INTO blocks (a, b) VALUES ($1, $2)`, amy, cy); err != nil {
		t.Fatal(err)
	}
	table := matched(t, one)
	two.WriteJSON(map[string]any{"t": "join", "room": table})
	until(t, two, "amy's table", func(m map[string]any) bool { return m["t"] == "joined" })
	if got := matched(t, one); got == table || got == shut {
		t.Errorf("amy was seated at %s (left %s, blocked at %s)", got, table, shut)
	}
}

// matched asks for an online Truth or Dare table and returns its code.
func matched(t *testing.T, c *websocket.Conn) string {
	t.Helper()
	c.WriteJSON(map[string]any{"t": "match", "game": "tod"})
	m := until(t, c, "a table", func(m map[string]any) bool { return m["t"] == "joined" || m["t"] == "error" })
	if m["t"] != "joined" {
		t.Fatalf("match: %v", m)
	}
	return m["room"].(string)
}
