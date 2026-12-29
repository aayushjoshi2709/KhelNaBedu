package api

import (
	"net/http"
	"time"
)

// The weekly board: the player and their friends, ranked by games played
// since Monday. It counts playing, not winning, so everyone who shows up has
// a place on it, and it starts again each week so a late start is never
// hopeless.

// weekStart is the Monday of the week that day falls in.
func weekStart(day string) string {
	t, err := time.Parse("2006-01-02", day)
	if err != nil {
		return day
	}
	back := (int(t.Weekday()) + 6) % 7 // Monday = 0
	return t.AddDate(0, 0, -back).Format("2006-01-02")
}

type weekRow struct {
	ID    int64  `json:"id"`
	Name  string `json:"name"`
	Games int    `json:"games"`
	Wins  int    `json:"wins"`
}

func (a *App) weekly(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	// The caller and every friend, so the app knows the caller's place wherever
	// it is. Friends are read up to 500.
	rows, err := a.db.Query(`
		SELECT u.id, u.username, COALESCE(SUM(d.games), 0), COALESCE(SUM(d.wins), 0)
		FROM users u LEFT JOIN daily d ON d.uid = u.id AND d.day >= $2::date
		WHERE u.id = $1 OR u.id IN (
			SELECT CASE WHEN a = $1 THEN b ELSE a END FROM friends WHERE accepted AND (a = $1 OR b = $1))
		GROUP BY u.id, u.username
		ORDER BY 3 DESC, 4 DESC, u.username LIMIT 501`, c.UID, weekStart(today()))
	if err != nil {
		fail(w, 500, "Could not load the week")
		return
	}
	defer rows.Close()
	out := []weekRow{}
	for rows.Next() {
		var x weekRow
		if rows.Scan(&x.ID, &x.Name, &x.Games, &x.Wins) == nil {
			out = append(out, x)
		}
	}
	writeJSON(w, 200, out)
}
