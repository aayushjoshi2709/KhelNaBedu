package api

import (
	"log"
	"time"
)

// Who played with whom, by day. It is the record behind the number that says
// whether the app works: pairs who come back to each other, read with
// deploy/pairs.sql. Nothing in the app shows it.

// pairDaysKept is how many days of it are kept.
const pairDaysKept = 180

// pairDay is the day a game is counted under for a pair. It turns over at 4
// a.m. India time, not at midnight, so that one night's play is not taken for
// two days of coming back to each other.
func pairDay(t time.Time) string { return t.In(ist).Add(-4 * time.Hour).Format("2006-01-02") }

// playedTogether counts a game two people finished at the same table. friends
// is kept as it stood at their first game of the day.
//
// first_time marks the day the two first played together. It is decided now,
// because old days are purged and what is left cannot say. recent, which is
// never purged, still knows a pair this record has forgotten, or who played
// before it began.
func (a *App) playedTogether(x, y int64, friends bool) {
	if x == y {
		return
	}
	if x > y {
		x, y = y, x
	}
	if _, err := a.db.Exec(`INSERT INTO pair_days (a, b, day, friends, first_time) VALUES ($1, $2, $3::date, $4,
			NOT EXISTS (SELECT 1 FROM pair_days WHERE a = $1 AND b = $2)
			AND NOT EXISTS (SELECT 1 FROM recent WHERE a = $1 AND b = $2))
		ON CONFLICT (a, b, day) DO UPDATE SET games = pair_days.games + 1`,
		x, y, pairDay(time.Now()), friends); err != nil {
		log.Printf("games played together: %v", err)
	}
}

// PurgePairs forgets the days that are older than they are kept for.
func (a *App) PurgePairs() error {
	_, err := a.db.Exec(`DELETE FROM pair_days WHERE day < $1::date - $2::int`, today(), pairDaysKept)
	return err
}
