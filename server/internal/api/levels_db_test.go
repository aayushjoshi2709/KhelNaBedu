package api

import (
	"net/http/httptest"
	"testing"
)

// The computer's level is chosen when a solo table is opened.
func TestSoloTableHasTheLevelAskedFor(t *testing.T) {
	a := deletionApp(t)
	t.Cleanup(a.hub.Drain)
	amy := a.testAccount(t, "amy", "secret1")
	srv := httptest.NewServer(a.Handler())
	defer srv.Close()
	c := dialAs(t, a, srv, amy)
	for _, try := range []struct{ asked, got string }{{"hard", "hard"}, {"easy", "easy"}, {"", "medium"}, {"impossible", "medium"}} {
		msg := map[string]any{"t": "solo", "game": "connect4"}
		if try.asked != "" {
			msg["level"] = try.asked
		}
		if err := c.WriteJSON(msg); err != nil {
			t.Fatal(err)
		}
		id := seatedAt(t, c)
		room := until(t, c, "the table", func(m map[string]any) bool {
			r, _ := m["room"].(map[string]any)
			return m["t"] == "room" && r["id"] == id
		})["room"].(map[string]any)
		if room["level"] != try.got {
			t.Errorf("asked for %q: the table says %v, want %q", try.asked, room["level"], try.got)
		}
	}
}
