package api

import "database/sql"

// Getting started: four one-time steps that take a new player from a first
// game to a first game with a friend. They have no deadline and never reset.
// Until all four are done they are what /api/missions returns; the daily
// missions are shown after that. See docs/ENGAGEMENT.md.

// life is what a player has done since joining.
type life struct {
	games, people, friend int
	added                 bool // has a friend: a request one of the two sent was accepted
}

// starterSteps are in the order a new player meets them. users.starter holds
// one bit per step, set when that step has been paid.
var starterSteps = [...]mission{
	{ID: "first", Text: "Play your first game", Goal: 1, XP: 10},
	{ID: "meet", Text: "Play with another person", Goal: 1, XP: 15},
	{ID: "add", Text: "Add a friend", Goal: 1, XP: 15},
	{ID: "together", Text: "Play with a friend", Goal: 1, XP: 25},
}

// starterAll is users.starter once every step is paid.
const starterAll = 1<<len(starterSteps) - 1

// starterMet is the steps, as bits, that l satisfies.
func starterMet(l life) int {
	met := 0
	for i, ok := range [len(starterSteps)]bool{l.games > 0, l.people > 0, l.added, l.friend > 0} {
		if ok {
			met |= 1 << i
		}
	}
	return met
}

// starterXP is what the steps in met that are not yet in paid are worth.
func starterXP(paid, met int) int {
	xp := 0
	for i, s := range starterSteps {
		if bit := 1 << i; met&bit != 0 && paid&bit == 0 {
			xp += s.XP
		}
	}
	return xp
}

// starterList is the steps as missions, ticked where paid says so.
func starterList(paid int) []mission {
	out := make([]mission, len(starterSteps))
	for i, s := range starterSteps {
		s.Start = true
		if paid&(1<<i) != 0 {
			s.Have, s.Done = s.Goal, true
		}
		out[i] = s
	}
	return out
}

// rower is the part of *sql.DB and *sql.Tx that lifeOf needs.
type rower interface {
	QueryRow(query string, args ...any) *sql.Row
}

// lifeOf reads what a player has done so far. Inside a transaction it sees
// the game that transaction is recording.
func lifeOf(q rower, uid int64) (life, error) {
	var l life
	if err := q.QueryRow(`SELECT COALESCE(SUM(games), 0), COALESCE(SUM(people), 0), COALESCE(SUM(friend), 0)
		FROM daily WHERE uid = $1`, uid).Scan(&l.games, &l.people, &l.friend); err != nil {
		return l, err
	}
	// Games between people from before daily counts were kept.
	var played int
	if err := q.QueryRow(`SELECT played FROM users WHERE id = $1`, uid).Scan(&played); err != nil {
		return l, err
	}
	l.games += played
	l.people += played
	// A request nobody has answered is not a friend yet: the step is for
	// having a friend, not for asking, so asking strangers earns nothing.
	err := q.QueryRow(`SELECT EXISTS (SELECT 1 FROM friends WHERE (a = $1 OR b = $1) AND accepted)`, uid).Scan(&l.added)
	return l, err
}

// starterSync pays for every step a player has completed and not been paid
// for: the ones met outside a game, such as a friend request being accepted,
// and the ones met before these steps existed. It returns the steps now paid
// and the XP this call paid. A finished game pays its own steps in
// recordResult. On an error nothing is paid and paid is not to be trusted.
func (a *App) starterSync(uid int64) (paid, xp int, err error) {
	// Most players finished the steps long ago: one plain read settles that.
	if err := a.db.QueryRow(`SELECT starter FROM users WHERE id = $1`, uid).Scan(&paid); err != nil {
		return 0, 0, err
	}
	if paid == starterAll {
		return paid, 0, nil
	}
	tx, err := a.db.Begin()
	if err != nil {
		return 0, 0, err
	}
	defer tx.Rollback()
	if err := tx.QueryRow(`SELECT starter FROM users WHERE id = $1 FOR UPDATE`, uid).Scan(&paid); err != nil {
		return 0, 0, err
	}
	l, err := lifeOf(tx, uid)
	if err != nil {
		return 0, 0, err
	}
	met := paid | starterMet(l)
	if met == paid {
		return paid, 0, nil
	}
	xp = starterXP(paid, met)
	if _, err := tx.Exec(`UPDATE users SET starter = $2, xp = xp + $3, coins = coins + $3 WHERE id = $1`, uid, met, xp); err != nil {
		return 0, 0, err
	}
	if err := tx.Commit(); err != nil {
		return 0, 0, err
	}
	return met, xp, nil
}
