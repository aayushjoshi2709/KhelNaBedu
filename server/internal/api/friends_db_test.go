package api

import (
	"testing"
	"time"
)

// Home names the friend a player played with most recently, so the list says
// when that was: for friends who have played together, and nobody else.
func TestFriendListSaysWhenFriendsLastPlayed(t *testing.T) {
	a := testApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo_first", "secret1")
	cy := a.testAccount(t, "cy_never", "secret1")
	dee := a.testAccount(t, "dee_asked", "secret1")
	eve := a.testAccount(t, "eve_older", "secret1")
	zed := a.testAccount(t, "zed_later", "secret1")
	a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE), ($1, $3, TRUE), ($1, $4, TRUE)`, amy, bo, cy, eve)
	a.db.Exec(`INSERT INTO friends (a, b) VALUES ($1, $2)`, dee, amy)
	a.db.Exec(`INSERT INTO recent (a, b, at) VALUES ($1, $2, '2026-01-02 10:11:12+00')`, amy, eve)
	a.recordResult([]int64{amy, bo}, nil, false)
	a.recordResult([]int64{amy, dee}, nil, false)
	// Met as strangers, and friends only once the game was over.
	a.recordResult([]int64{amy, zed}, nil, false)
	a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE)`, zed, amy)

	code, out := a.as(t, amy, "GET", "/api/friends", nil)
	if code != 200 {
		t.Fatal(code, out)
	}
	got := map[string]any{}
	for _, list := range []string{"friends", "requests", "recent"} {
		for _, row := range out[list].([]any) {
			f := row.(map[string]any)
			got[list+"/"+f["name"].(string)] = f["lastPlay"]
		}
	}
	for _, k := range []string{"friends/cy_never", "requests/dee_asked", "recent/dee_asked"} {
		if have, ok := got[k]; !ok || have != nil {
			t.Errorf("%s: lastPlay %v (listed: %v), want listed without one", k, have, ok)
		}
	}
	if have := got["friends/eve_older"]; have != "2026-01-02T10:11:12.000000Z" {
		t.Errorf("an earlier game: lastPlay %v", have)
	}
	// The app orders these as plain text, so the later game must sort higher.
	at := func(k string) string {
		s, _ := got[k].(string)
		if when, err := time.Parse(time.RFC3339Nano, s); err != nil || time.Since(when).Abs() > time.Hour {
			t.Fatalf("%s: lastPlay %v, want the time of the game just played", k, got[k])
		}
		return s
	}
	if first, later := at("friends/bo_first"), at("friends/zed_later"); later <= first {
		t.Errorf("two games on one day: %s does not sort after %s", later, first)
	}
	if got["recent/bo_first"] != got["friends/bo_first"] {
		t.Errorf("recent player who is a friend: %v, friends list says %v", got["recent/bo_first"], got["friends/bo_first"])
	}
}
