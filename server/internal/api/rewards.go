package api

import (
	"math/rand"
	"time"
)

// XP, levels and the daily streak. The rules are in docs/ENGAGEMENT.md.

// Days are counted in Indian time, where the players are.
var ist = time.FixedZone("IST", 5*3600+1800)

func today() string { return time.Now().In(ist).Format("2006-01-02") }

func dayBefore(day string) string {
	t, err := time.Parse("2006-01-02", day)
	if err != nil {
		return ""
	}
	return t.AddDate(0, 0, -1).Format("2006-01-02")
}

// levelOf returns the level for an XP total, and the XP at which that level
// and the next one start. Level n starts at 50*(n-1)^2.
func levelOf(xp int) (level, at, next int) {
	level = 1
	for 50*level*level <= xp {
		level++
	}
	return level, 50 * (level - 1) * (level - 1), 50 * level * level
}

type reward struct {
	gain   int // XP for this game, bonus included
	bonus  int // the lucky part of gain, 0 most of the time
	streak int // the streak after this game
}

// rewardFor works out what one finished game earns. streak and last are the
// player's stored streak and last day played; roll is a random number in
// [0,1) that decides the lucky bonus (about one game in four).
func rewardFor(streak int, last, day string, won, withFriend bool, roll float64) reward {
	r := reward{gain: 10, streak: streak}
	if won {
		r.gain += 10
	}
	if withFriend {
		r.gain += 5
	}
	if last != day { // first game of the day
		if last == dayBefore(day) {
			r.streak = streak + 1
		} else {
			r.streak = 1
		}
		r.gain += 5 * min(r.streak, 7)
	}
	if roll < 0.25 {
		r.bonus = 5 + 5*int(roll*4*5)
		r.gain += r.bonus
	}
	return r
}

// nextStreak is a streak after a game on day: unchanged if already counted
// today, one longer if the last game was yesterday, else it starts again at 1.
func nextStreak(streak int, last, day string) int {
	switch last {
	case day:
		return streak
	case dayBefore(day):
		return streak + 1
	}
	return 1
}

// shownStreak is the streak a player sees: a streak that was not continued
// yesterday or today is over.
// frozen applies a streak freeze: a player who missed exactly one day and
// holds a freeze is treated as having played yesterday. It returns the day to
// count as last played and whether a freeze is used up by it.
func frozen(last, day string, freezes int) (string, bool) {
	if freezes > 0 && last != "" && last == dayBefore(dayBefore(day)) {
		return dayBefore(day), true
	}
	return last, false
}

func shownStreak(streak int, last, day string) int {
	if last == day || last == dayBefore(day) {
		return streak
	}
	return 0
}

// recordResult stores one finished game: everyone played, winners won, and
// each person earns XP and keeps or grows their streak. A practice game (one
// with a computer player) earns XP and keeps the streak, but leaves games
// played and wins alone so the leaderboard only counts games between people.
func (a *App) recordResult(players, winners []int64, practice bool) {
	won := map[int64]bool{}
	for _, id := range winners {
		won[id] = true
	}
	day := today()
	// Each two people who finished this game together: it is counted for them
	// (pairs.go), and friends keep their shared streak going.
	for i, x := range players {
		for _, y := range players[i+1:] {
			if x <= 0 || y <= 0 {
				continue
			}
			var streak int
			var last string
			err := a.db.QueryRow(`SELECT streak, coalesce(last_play::text, '') FROM friends WHERE accepted AND
				((a = $1 AND b = $2) OR (a = $2 AND b = $1))`, x, y).Scan(&streak, &last)
			a.playedTogether(x, y, err == nil)
			if err != nil {
				continue
			}
			a.db.Exec(`UPDATE friends SET streak = $3, last_play = $4::date WHERE
				(a = $1 AND b = $2) OR (a = $2 AND b = $1)`, x, y, nextStreak(streak, last, day), day)
		}
	}
	for _, id := range players {
		if id <= 0 { // a computer player
			continue
		}
		for _, o := range players {
			if o > 0 && o != id {
				a.db.Exec(`INSERT INTO recent (a, b) VALUES ($1, $2)
					ON CONFLICT (a, b) DO UPDATE SET at = now(), games = recent.games + 1`, id, o)
			}
		}
		// person: another person played in this game, whether or not a
		// computer player sat at the table too. friend: one of them is a friend.
		friend, person := false, false
		for _, o := range players {
			if o > 0 && o != id {
				person = true
				if a.areFriends(id, o) {
					friend = true
					break
				}
			}
		}
		tx, err := a.db.Begin()
		if err != nil {
			continue
		}
		var streak, freezes, paid int
		var last string
		if tx.QueryRow(`SELECT streak, coalesce(last_play::text, ''), freezes, starter FROM users WHERE id = $1 FOR UPDATE`, id).
			Scan(&streak, &last, &freezes, &paid) != nil {
			tx.Rollback()
			continue
		}
		last, used := frozen(last, day, freezes)
		if used {
			tx.Exec(`UPDATE users SET freezes = freezes - 1 WHERE id = $1 AND freezes > 0`, id)
		}
		r := rewardFor(streak, last, day, won[id] && !practice, friend, rand.Float64())
		w, p := 0, 1
		if won[id] {
			w = 1
		}
		if practice {
			w, p = 0, 0
		}
		// Count this game towards today's tally.
		var was tally
		tx.QueryRow(`SELECT games, people, friend, wins FROM daily WHERE uid = $1 AND day = $2::date`, id, day).
			Scan(&was.games, &was.people, &was.friend, &was.wins)
		now := was
		now.games++
		if person {
			now.people++
		}
		if !practice { // a win only counts with no computer player at the table
			now.wins += w
		}
		if friend {
			now.friend++
		}
		if _, err := tx.Exec(`INSERT INTO daily (uid, day, games, people, friend, wins) VALUES ($1, $2::date, $3, $4, $5, $6)
			ON CONFLICT (uid, day) DO UPDATE SET games = $3, people = $4, friend = $5, wins = $6`,
			id, day, now.games, now.people, now.friend, now.wins); err != nil {
			tx.Rollback()
			continue
		}
		// Pay for any daily mission this game completes, and, for a new
		// player, for the getting-started steps it completes. Daily missions
		// are paid even while the steps are what the player sees, so that
		// "Earned" is true for every one of them once they do appear.
		r.gain += missionXP(day, was, now)
		met := paid
		if paid != starterAll {
			// If reading the steps fails, the game is still paid: the read is
			// undone on its own and the steps are looked at again next time.
			tx.Exec(`SAVEPOINT steps`)
			if l, err := lifeOf(tx, id); err == nil {
				met |= starterMet(l)
				r.gain += starterXP(paid, met)
			} else {
				tx.Exec(`ROLLBACK TO SAVEPOINT steps`)
			}
		}
		if _, err := tx.Exec(`UPDATE users SET played = played + $7, wins = wins + $2, xp = xp + $3, coins = coins + $3, streak = $4,
			last_play = $5::date, last_gain = $3, last_bonus = $6, starter = $8 WHERE id = $1`, id, w, r.gain, r.streak, day, r.bonus, p, met); err != nil {
			tx.Rollback()
			continue
		}
		tx.Commit()
	}
}
