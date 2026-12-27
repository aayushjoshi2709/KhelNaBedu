package main

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
)

// Blocking. A row (a, b) means a blocked b. Either side of a block cannot
// sit at the other's table, be matched with them, or send a friend request.
// A block can carry a report, kept for moderators.

// blockedWith reports whether uid has a block, in either direction, with any
// of the others.
func (a *App) blockedWith(uid int64, others []int64) bool {
	if len(others) == 0 {
		return false
	}
	ids := make([]string, len(others))
	for i, o := range others {
		ids[i] = strconv.FormatInt(o, 10)
	}
	in := strings.Join(ids, ",") // integers only, safe to inline
	var ok bool
	a.db.QueryRow(`SELECT EXISTS (SELECT 1 FROM blocks WHERE (a = $1 AND b IN (`+in+`)) OR (b = $1 AND a IN (`+in+`)))`, uid).Scan(&ok)
	return ok
}

func (a *App) blockList(me int64) ([]Friend, error) {
	out := []Friend{}
	rows, err := a.db.Query(`SELECT u.id, u.username FROM blocks k JOIN users u ON u.id = k.b
		WHERE k.a = $1 ORDER BY k.created DESC LIMIT 500`, me)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var f Friend
		if rows.Scan(&f.ID, &f.Name) == nil {
			out = append(out, f)
		}
	}
	return out, nil
}

func (a *App) blocks(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	a.writeBlocks(w, c.UID)
}

func (a *App) writeBlocks(w http.ResponseWriter, me int64) {
	list, err := a.blockList(me)
	if err != nil {
		fail(w, 500, "Could not load blocked players")
		return
	}
	writeJSON(w, 200, list)
}

var reportReasons = map[string]bool{"rude": true, "inappropriate": true, "spam": true, "other": true}

// block stops all contact with a player and ends any friendship. With a
// reason it also files a report.
func (a *App) block(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var req struct {
		ID     int64  `json:"id"`
		Reason string `json:"reason"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil || req.ID <= 0 || req.ID == c.UID {
		fail(w, 400, "Pick another player")
		return
	}
	if _, err := a.db.Exec(`INSERT INTO blocks (a, b) SELECT $1, id FROM users WHERE id = $2 ON CONFLICT DO NOTHING`, c.UID, req.ID); err != nil {
		fail(w, 500, "Could not block that player")
		return
	}
	a.db.Exec(`DELETE FROM friends WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1)`, c.UID, req.ID)
	if reportReasons[req.Reason] {
		a.db.Exec(`INSERT INTO reports (by, about, reason) SELECT $1, id, $3 FROM users WHERE id = $2`, c.UID, req.ID, req.Reason)
	}
	a.writeBlocks(w, c.UID)
}

func (a *App) unblock(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var req struct {
		ID int64 `json:"id"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
		fail(w, 400, "Pick another player")
		return
	}
	a.db.Exec(`DELETE FROM blocks WHERE a = $1 AND b = $2`, c.UID, req.ID)
	a.writeBlocks(w, c.UID)
}
