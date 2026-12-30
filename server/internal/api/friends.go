package api

import (
	"encoding/json"
	"net/http"
	"strings"
)

// Friends. A row (a, b) means a asked b; it is a friendship once accepted.
// Online status is not stored in Postgres: each instance keeps a short-lived
// Redis key per connected player, holding the table they sit at ("-" if none).

type Friend struct {
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	Online bool   `json:"online"`
	Room   string `json:"room"`             // table code they sit at, "" if none
	Fav    bool   `json:"fav"`              // I marked them as a favourite
	Streak int    `json:"streak,omitempty"` // days in a row we played together
	Today  bool   `json:"today,omitempty"`  // we already played together today
	// When we last finished a game together (UTC), so that Home can name the
	// friend played with most recently. A game played before we became
	// friends counts too. Friends only.
	LastPlay string `json:"lastPlay,omitempty"`
	// Games the two of us have finished together, ever. Friends and recent
	// players.
	Games int    `json:"games,omitempty"`
	Tie   string `json:"tie,omitempty"` // recent players only: friend, sent, asked or ""
	// Recent players only: I turned down their request, so the app never
	// suggests adding them. Adding them by hand still works.
	Declined bool `json:"declined,omitempty"`
	// Friends shown offline: an invite can still get to them, on their phone
	// or in an app that is only in the background. Quiet hours are left out, as
	// the list would then tell their time of day.
	Reach bool `json:"reach,omitempty"`
	// When they last asked me to play and had no answer (unix ms, friends only,
	// for a day), so that the app can name them and offer to ask them back.
	AskedMe int64 `json:"askedMe,omitempty"`
	// Their table would not take me now: no seat left, or a game of strangers
	// already running. Blocks are not counted (see Hub.CanSit).
	Shut   bool `json:"shut,omitempty"`
	hidden bool // chose to appear offline
	phone  bool // has a phone to push to and has not muted invites
}

type friendList struct {
	Friends  []Friend `json:"friends"`
	Requests []Friend `json:"requests"`     // people who asked me
	Sent     []Friend `json:"sent"`         // people I asked, not accepted yet
	Recent   []Friend `json:"recent"`       // people I last played with, newest first
	XP       int      `json:"xp,omitempty"` // XP this change paid, when it finished a getting-started step
}

func (a *App) friendList(me int64) (friendList, error) {
	out := friendList{Friends: []Friend{}, Requests: []Friend{}, Sent: []Friend{}, Recent: []Friend{}}
	rows, err := a.db.Query(`SELECT u.id, u.username, f.accepted, f.a = $1,
		CASE WHEN f.a = $1 THEN f.fav_a ELSE f.fav_b END, f.streak, coalesce(f.last_play::text, ''), u.hidden,
		NOT u.mute_invites AND EXISTS (SELECT 1 FROM devices d WHERE d.uid = u.id),
		coalesce(to_char(r.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), ''), coalesce(r.games, 0)
		FROM friends f JOIN users u ON u.id = CASE WHEN f.a = $1 THEN f.b ELSE f.a END
		LEFT JOIN recent r ON r.a = $1 AND r.b = u.id
		WHERE (f.a = $1 OR f.b = $1) AND NOT (f.b = $1 AND NOT f.accepted AND
			EXISTS (SELECT 1 FROM declines d WHERE d.a = $1 AND d.b = f.a))
		ORDER BY lower(u.username) LIMIT 500`, me)
	day := today()
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var f Friend
		var accepted, mine bool
		var last, met string
		var games int
		if rows.Scan(&f.ID, &f.Name, &accepted, &mine, &f.Fav, &f.Streak, &last, &f.hidden, &f.phone, &met, &games) != nil {
			continue
		}
		f.Streak, f.Today = shownStreak(f.Streak, last, day), last == day
		switch {
		case accepted:
			f.LastPlay, f.Games = met, games
			out.Friends = append(out.Friends, f)
		case mine:
			out.Sent = append(out.Sent, f)
		default:
			out.Requests = append(out.Requests, f)
		}
	}
	if len(out.Friends) > 0 {
		ids := make([]int64, len(out.Friends))
		for i, f := range out.Friends {
			ids[i] = f.ID
		}
		online, room, away := a.hub.Presence(ids)
		asked := a.hub.Asked(me)
		pushing := pushURL() != "off"
		for i := range out.Friends {
			f := &out.Friends[i]
			f.AskedMe = asked[f.ID]
			if !f.hidden {
				f.Online, f.Room = online[i], room[i]
			}
			f.Shut = f.Room != "" && !a.hub.CanSit(f.Room, me)
			f.Reach = !f.Online && (f.phone && pushing || away[i] && !f.hidden)
		}
	}
	// Recent players. Only a friend's presence is shown; blocked people are left out.
	rec, err := a.db.Query(`SELECT u.id, u.username,
		EXISTS (SELECT 1 FROM declines d WHERE d.a = $1 AND d.b = r.b), r.games
		FROM recent r JOIN users u ON u.id = r.b
		WHERE r.a = $1 AND NOT EXISTS (SELECT 1 FROM blocks k WHERE
			(k.a = $1 AND k.b = r.b) OR (k.a = r.b AND k.b = $1))
		ORDER BY r.at DESC LIMIT 8`, me)
	if err != nil {
		return out, nil
	}
	defer rec.Close()
	tie := map[int64]Friend{}
	kind := map[int64]string{}
	for _, f := range out.Friends {
		tie[f.ID], kind[f.ID] = f, "friend"
	}
	for _, f := range out.Sent {
		kind[f.ID] = "sent"
	}
	for _, f := range out.Requests {
		kind[f.ID] = "asked"
	}
	for rec.Next() {
		var f Friend
		var declined bool
		var games int
		if rec.Scan(&f.ID, &f.Name, &declined, &games) != nil {
			continue
		}
		if fr, ok := tie[f.ID]; ok {
			f = fr
		}
		f.Games = games
		f.Tie, f.Declined = kind[f.ID], declined && kind[f.ID] == ""
		out.Recent = append(out.Recent, f)
	}
	return out, nil
}

func (a *App) friends(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	list, err := a.friendList(c.UID)
	if err != nil {
		fail(w, 500, "Could not load friends")
		return
	}
	writeJSON(w, 200, list)
}

// friendAdd sends a request, or accepts one the other person already sent.
// Asking again after a decline looks the same to the sender, but the person
// who declined is neither shown it nor told.
func (a *App) friendAdd(w http.ResponseWriter, r *http.Request) {
	a.friendChange(w, r, func(me, other int64) error {
		// Adding someone takes back having declined them.
		if _, err := a.db.Exec(`DELETE FROM declines WHERE a = $1 AND b = $2`, me, other); err != nil {
			return err
		}
		res, err := a.db.Exec(`UPDATE friends SET accepted = TRUE WHERE a = $1 AND b = $2`, other, me)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n > 0 {
			a.notify(other, me, "accepted", "New friend", a.username(me)+" accepted your friend request", map[string]any{"kind": "friends"})
			// Having a friend is a getting-started step for both of them. The
			// one who asked is paid here; the one who accepted, by the caller.
			a.starterSync(other)
			return nil
		}
		res, err = a.db.Exec(`INSERT INTO friends (a, b) SELECT $1, id FROM users WHERE id = $2
			ON CONFLICT DO NOTHING`, me, other)
		if err == nil {
			if n, _ := res.RowsAffected(); n > 0 && !a.declined(other, me) {
				a.notify(other, me, "request", "Friend request", a.username(me)+" wants to be friends", map[string]any{"kind": "friends"})
			}
		}
		return err
	})
}

// friendFav marks or unmarks a friend as a favourite. Only the person who
// set it sees it.
func (a *App) friendFav(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var req struct {
		ID int64 `json:"id"`
		On bool  `json:"on"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil || req.ID <= 0 {
		fail(w, 400, "Pick a friend")
		return
	}
	a.db.Exec(`UPDATE friends SET fav_a = $3 WHERE a = $1 AND b = $2 AND accepted`, c.UID, req.ID, req.On)
	a.db.Exec(`UPDATE friends SET fav_b = $3 WHERE b = $1 AND a = $2 AND accepted`, c.UID, req.ID, req.On)
	list, err := a.friendList(c.UID)
	if err != nil {
		fail(w, 500, "Could not load friends")
		return
	}
	writeJSON(w, 200, list)
}

// friendRemove unfriends, declines a request, or withdraws one.
func (a *App) friendRemove(w http.ResponseWriter, r *http.Request) {
	a.friendChange(w, r, func(me, other int64) error {
		if _, err := a.db.Exec(`INSERT INTO declines (a, b) SELECT b, a FROM friends
			WHERE a = $2 AND b = $1 AND NOT accepted ON CONFLICT DO NOTHING`, me, other); err != nil {
			return err
		}
		_, err := a.db.Exec(`DELETE FROM friends WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1)`, me, other)
		if err == nil {
			a.hub.Parted(me, other)
		}
		return err
	})
}

// declined reports whether x turned down a request from y.
func (a *App) declined(x, y int64) bool {
	var ok bool
	a.db.QueryRow(`SELECT EXISTS (SELECT 1 FROM declines WHERE a = $1 AND b = $2)`, x, y).Scan(&ok)
	return ok
}

func (a *App) friendChange(w http.ResponseWriter, r *http.Request, change func(me, other int64) error) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var req struct {
		ID   int64  `json:"id"`
		Name string `json:"name"` // add by username instead of id
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
		fail(w, 400, "Pick another player")
		return
	}
	if name := strings.TrimSpace(req.Name); req.ID == 0 && name != "" {
		if a.db.QueryRow(`SELECT id FROM users WHERE lower(username) = lower($1)`, name).Scan(&req.ID) != nil {
			fail(w, 404, "Nobody here has that username")
			return
		}
	}
	if req.ID == c.UID {
		fail(w, 400, "That is you")
		return
	}
	if req.ID <= 0 {
		fail(w, 400, "Pick another player")
		return
	}
	if r.URL.Path == "/api/friends/add" {
		// An account that never confirmed its email costs nothing to make, so
		// it may not send requests, or make someone's phone buzz.
		var confirmed bool
		if a.db.QueryRow(`SELECT verified FROM users WHERE id = $1`, c.UID).Scan(&confirmed) != nil || !confirmed {
			fail(w, 403, "Confirm your email first")
			return
		}
		if a.blockedWith(c.UID, []int64{req.ID}) {
			fail(w, 403, "You can't add this player")
			return
		}
	}
	if err := change(c.UID, req.ID); err != nil {
		fail(w, 500, "That did not work. Try again")
		return
	}
	// Having a friend is one of the getting-started steps: accepting a request
	// pays it here. Sending one pays nothing until the other person accepts.
	xp := 0
	if r.URL.Path == "/api/friends/add" {
		_, xp, _ = a.starterSync(c.UID)
	}
	list, err := a.friendList(c.UID)
	if err != nil {
		fail(w, 500, "Could not load friends")
		return
	}
	list.XP = xp
	writeJSON(w, 200, list)
}

// areFriends reports whether two players have accepted each other.
func (a *App) areFriends(x, y int64) bool {
	var ok bool
	a.db.QueryRow(`SELECT EXISTS (SELECT 1 FROM friends WHERE accepted AND
		((a = $1 AND b = $2) OR (a = $2 AND b = $1)))`, x, y).Scan(&ok)
	return ok
}
