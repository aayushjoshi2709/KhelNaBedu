package main

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Friends. A row (a, b) means a asked b; it is a friendship once accepted.
// Online status is not stored in Postgres: each instance keeps a short-lived
// Redis key per connected player, holding the table they sit at ("-" if none).

const (
	presenceTTL = 20 * time.Second
	noTable     = "-"
)

func keyOnline(uid int64) string { return "gr:on:" + strconv.FormatInt(uid, 10) }

// setWhere records where a connected player is and publishes it.
func (h *Hub) setWhere(uid int64, room string) {
	if room == "" {
		room = noTable
	}
	h.mu.Lock()
	h.where[uid] = room
	h.mu.Unlock()
	h.rdb.Set(context.Background(), keyOnline(uid), room, presenceTTL)
}

func (h *Hub) clearWhere(uid int64) {
	h.mu.Lock()
	delete(h.where, uid)
	h.mu.Unlock()
	h.rdb.Del(context.Background(), keyOnline(uid))
}

// refreshPresence keeps this instance's players marked online. Writing the
// value each time also repairs a key another instance deleted during a
// reconnect.
func (h *Hub) refreshPresence() {
	h.mu.Lock()
	where := make(map[int64]string, len(h.where))
	for uid, room := range h.where {
		where[uid] = room
	}
	h.mu.Unlock()
	if len(where) == 0 {
		return
	}
	pipe := h.rdb.Pipeline()
	for uid, room := range where {
		pipe.Set(context.Background(), keyOnline(uid), room, presenceTTL)
	}
	pipe.Exec(context.Background())
}

type Friend struct {
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	Online bool   `json:"online"`
	Room   string `json:"room"`             // table code they sit at, "" if none
	Fav    bool   `json:"fav"`              // I marked them as a favourite
	Streak int    `json:"streak,omitempty"` // days in a row we played together
	Today  bool   `json:"today,omitempty"`  // we already played together today
	Tie    string `json:"tie,omitempty"`    // recent players only: friend, sent, asked or ""
}

type friendList struct {
	Friends  []Friend `json:"friends"`
	Requests []Friend `json:"requests"` // people who asked me
	Sent     []Friend `json:"sent"`     // people I asked, not accepted yet
	Recent   []Friend `json:"recent"`   // people I last played with, newest first
}

func (a *App) friendList(me int64) (friendList, error) {
	out := friendList{Friends: []Friend{}, Requests: []Friend{}, Sent: []Friend{}, Recent: []Friend{}}
	rows, err := a.db.Query(`SELECT u.id, u.username, f.accepted, f.a = $1,
		CASE WHEN f.a = $1 THEN f.fav_a ELSE f.fav_b END, f.streak, coalesce(f.last_play::text, '')
		FROM friends f JOIN users u ON u.id = CASE WHEN f.a = $1 THEN f.b ELSE f.a END
		WHERE f.a = $1 OR f.b = $1 ORDER BY lower(u.username) LIMIT 500`, me)
	day := today()
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var f Friend
		var accepted, mine bool
		var last string
		if rows.Scan(&f.ID, &f.Name, &accepted, &mine, &f.Fav, &f.Streak, &last) != nil {
			continue
		}
		f.Streak, f.Today = shownStreak(f.Streak, last, day), last == day
		switch {
		case accepted:
			out.Friends = append(out.Friends, f)
		case mine:
			out.Sent = append(out.Sent, f)
		default:
			out.Requests = append(out.Requests, f)
		}
	}
	if len(out.Friends) > 0 {
		keys := make([]string, len(out.Friends))
		for i, f := range out.Friends {
			keys[i] = keyOnline(f.ID)
		}
		if vals, err := a.hub.rdb.MGet(context.Background(), keys...).Result(); err == nil {
			for i, v := range vals {
				if room, ok := v.(string); ok {
					out.Friends[i].Online = true
					if room != noTable {
						out.Friends[i].Room = room
					}
				}
			}
		}
	}
	// Recent players. Only a friend's presence is shown; blocked people are left out.
	rec, err := a.db.Query(`SELECT u.id, u.username FROM recent r JOIN users u ON u.id = r.b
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
		if rec.Scan(&f.ID, &f.Name) != nil {
			continue
		}
		if fr, ok := tie[f.ID]; ok {
			f = fr
		}
		f.Tie = kind[f.ID]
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
func (a *App) friendAdd(w http.ResponseWriter, r *http.Request) {
	a.friendChange(w, r, func(me, other int64) error {
		res, err := a.db.Exec(`UPDATE friends SET accepted = TRUE WHERE a = $1 AND b = $2`, other, me)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n > 0 {
			return nil
		}
		_, err = a.db.Exec(`INSERT INTO friends (a, b) SELECT $1, id FROM users WHERE id = $2
			ON CONFLICT DO NOTHING`, me, other)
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
		_, err := a.db.Exec(`DELETE FROM friends WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1)`, me, other)
		return err
	})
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
	if a.blockedWith(c.UID, []int64{req.ID}) && r.URL.Path == "/api/friends/add" {
		fail(w, 403, "You can't add this player")
		return
	}
	if err := change(c.UID, req.ID); err != nil {
		fail(w, 500, "Could not update friends")
		return
	}
	list, err := a.friendList(c.UID)
	if err != nil {
		fail(w, 500, "Could not load friends")
		return
	}
	writeJSON(w, 200, list)
}

// areFriends reports whether two players have accepted each other.
func (a *App) areFriends(x, y int64) bool {
	var ok bool
	a.db.QueryRow(`SELECT EXISTS (SELECT 1 FROM friends WHERE accepted AND
		((a = $1 AND b = $2) OR (a = $2 AND b = $1)))`, x, y).Scan(&ok)
	return ok
}

// invite asks a friend to come to this player's table, opening a private one
// first if they are not at a table. The friend gets it wherever they are
// connected; nothing is stored, so an offline friend never sees it.
func (c *Client) invite(to int64, game string) error {
	h := c.hub
	if h.areFriends == nil || !h.areFriends(c.id, to) {
		return userErr("You can only invite friends")
	}
	if n, _ := h.rdb.Exists(context.Background(), keyOnline(to)).Result(); n == 0 {
		return userErr("They are not online right now")
	}
	// One invite to the same friend every few seconds is plenty.
	gate := "gr:inv:" + strconv.FormatInt(c.id, 10) + ":" + strconv.FormatInt(to, 10)
	if ok, _ := h.rdb.SetNX(context.Background(), gate, 1, 5*time.Second).Result(); !ok {
		return userErr("Invite already sent")
	}
	if c.room == "" {
		id, err := h.create("", game, c.id, false, false)
		if err == nil {
			err = c.enter(id)
		}
		if err != nil {
			return err
		}
	}
	gameName := "" // named only when the invite is for one game
	if info := gameByID(game); info != nil {
		gameName = info.Name
	}
	body, _ := json.Marshal(map[string]any{"t": "invite", "from": c.id, "name": c.name, "room": c.room, "game": gameName})
	b, _ := json.Marshal(map[string]any{"invite": to, "body": json.RawMessage(body)})
	h.rdb.Publish(context.Background(), chanCtl, b)
	c.send1(map[string]any{"t": "invited", "to": to})
	return nil
}
