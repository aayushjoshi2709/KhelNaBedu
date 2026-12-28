package api

import (
	"database/sql"
	"errors"
	"net/http"
	"time"
)

// Daily missions: three small goals a day that pay XP once each. Every goal
// is met by playing, never by just opening the app. See docs/ENGAGEMENT.md.

// tally is what a player did today.
type tally struct{ games, people, friend, wins int }

type mission struct {
	ID   string `json:"id"`
	Text string `json:"text"`
	Goal int    `json:"goal"`
	Have int    `json:"have"`
	XP   int    `json:"xp"`
	Done bool   `json:"done"`
	// Start marks a getting-started step (starter.go), not a daily mission.
	Start bool `json:"start,omitempty"`
	stat  func(tally) int
}

var missionPool = []mission{
	{ID: "people", Text: "Play with another person", Goal: 1, XP: 15, stat: func(t tally) int { return t.people }},
	{ID: "friend", Text: "Play with a friend", Goal: 1, XP: 20, stat: func(t tally) int { return t.friend }},
	{ID: "play3", Text: "Play 3 games", Goal: 3, XP: 20, stat: func(t tally) int { return t.games }},
	{ID: "win", Text: "Win against a person", Goal: 1, XP: 15, stat: func(t tally) int { return t.wins }},
}

// missionsFor is the day's three missions with progress filled in: "play a
// game" every day, plus two that rotate through the pool.
func missionsFor(day string, t tally) []mission {
	n := 0
	if d, err := time.Parse("2006-01-02", day); err == nil {
		n = int(d.Unix() / 86400)
	}
	out := []mission{
		{ID: "play", Text: "Play a game", Goal: 1, XP: 10, stat: func(t tally) int { return t.games }},
		missionPool[n%len(missionPool)],
		missionPool[(n+1)%len(missionPool)],
	}
	for i := range out {
		out[i].Have = min(out[i].stat(t), out[i].Goal)
		out[i].Done = out[i].Have >= out[i].Goal
	}
	return out
}

// missionXP is what moving from tally a to tally b earns on day: the XP of
// every mission that b completes and a had not.
func missionXP(day string, a, b tally) int {
	before, after := missionsFor(day, a), missionsFor(day, b)
	xp := 0
	for i := range after {
		if after[i].Done && !before[i].Done {
			xp += after[i].XP
		}
	}
	return xp
}

func (a *App) missions(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	// A new player gets the getting-started steps first. Reading them also
	// pays for any step finished outside a game. If that read fails, say so:
	// an empty answer would show a player who finished long ago all four
	// steps as open, and the app keeps the list it has when this fails.
	paid, _, err := a.starterSync(c.UID)
	if errors.Is(err, sql.ErrNoRows) { // the account is gone, as in /api/me
		fail(w, 401, "Please log in again")
		return
	}
	if err != nil {
		fail(w, 500, "Could not load missions")
		return
	}
	if paid != starterAll {
		writeJSON(w, 200, starterList(paid))
		return
	}
	day := today()
	var t tally
	a.db.QueryRow(`SELECT games, people, friend, wins FROM daily WHERE uid = $1 AND day = $2::date`, c.UID, day).
		Scan(&t.games, &t.people, &t.friend, &t.wins)
	writeJSON(w, 200, missionsFor(day, t))
}
