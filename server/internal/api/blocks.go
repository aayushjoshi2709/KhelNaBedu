package api

import (
	"encoding/json"
	"log"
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
		fail(w, 500, "Could not block them. Try again")
		return
	}
	a.db.Exec(`DELETE FROM friends WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1)`, c.UID, req.ID)
	a.hub.Parted(c.UID, req.ID)
	if reportReasons[req.Reason] {
		if err := a.report(c.UID, req.ID, req.Reason); err != nil {
			log.Printf("report by %d about %d: %v", c.UID, req.ID, err)
			fail(w, 500, "Blocked, but the report was not sent. Try again")
			return
		}
	}
	a.writeBlocks(w, c.UID)
}

// report files a report. If the account it is about has just been deleted, it
// joins the record set aside for that account, so that deleting does not
// outrun a report.
func (a *App) report(by, about int64, reason string) error {
	res, err := a.db.Exec(`INSERT INTO reports (by, about, reason) SELECT $1, id, $3 FROM users WHERE id = $2`, by, about, reason)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil || n > 0 {
		return err
	}
	// Once each: the same report sent again adds nothing.
	_, err = a.db.Exec(`UPDATE deleted_accounts
		SET reports = reports || jsonb_build_object('by', $1::bigint, 'reason', $3::text, 'at', now())
		WHERE uid = $2 AND NOT reports @> jsonb_build_array(jsonb_build_object('by', $1::bigint, 'reason', $3::text))`,
		by, about, reason)
	return err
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
