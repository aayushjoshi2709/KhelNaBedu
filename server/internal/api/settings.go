package api

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"time"
)

// What a player chose: whether friends see them online, which pushes reach
// their phone, and quiet hours.

type settings struct {
	Hidden  bool `json:"hidden"`  // friends see this player as offline
	Invites bool `json:"invites"` // pushes when a friend invites them to play
	Friends bool `json:"friends"` // pushes for friend requests, new and accepted
	Quiet   bool `json:"quiet"`   // no pushes from 11 p.m. to 8 a.m.
}

// Quiet hours, by the player's own clock.
const quietFrom, quietTo = 23, 8

// quietAt says whether it is quiet hours for someone whose clock is offset
// minutes ahead of UTC.
func quietAt(now time.Time, offset int) bool {
	h := now.UTC().Add(time.Duration(offset) * time.Minute).Hour()
	return h >= quietFrom || h < quietTo
}

func (a *App) settingsOf(uid int64) (s settings, err error) {
	var muteInvites, muteFriends bool
	var tz sql.NullInt64
	err = a.db.QueryRow(`SELECT hidden, mute_invites, mute_friends, quiet_tz FROM users WHERE id = $1`, uid).
		Scan(&s.Hidden, &muteInvites, &muteFriends, &tz)
	s.Invites, s.Friends, s.Quiet = !muteInvites, !muteFriends, tz.Valid
	return s, err
}

// wantsPush says whether the player takes pushes of this kind, and whether it
// is their quiet hours at this moment.
func (a *App) wantsPush(uid int64, kind string, now time.Time) (wanted, quiet bool) {
	var muteInvites, muteFriends bool
	var tz sql.NullInt64
	if a.db.QueryRow(`SELECT mute_invites, mute_friends, quiet_tz FROM users WHERE id = $1`, uid).
		Scan(&muteInvites, &muteFriends, &tz) != nil {
		return false, false
	}
	// A ring is an invite without a table and an answer is one that was asked
	// for, so both follow the invites switch.
	asking := kind == "invite" || kind == "ring" || kind == "answer"
	friendly := kind == "request" || kind == "accepted"
	wanted = !(asking && muteInvites || friendly && muteFriends)
	return wanted, tz.Valid && quietAt(now, int(tz.Int64))
}

// appearsOffline says whether the player chose not to be seen online. When the
// database cannot say, they are not shown.
func (a *App) appearsOffline(uid int64) bool {
	var hidden bool
	return a.db.QueryRow(`SELECT hidden FROM users WHERE id = $1`, uid).Scan(&hidden) != nil || hidden
}

func (a *App) getSettings(w http.ResponseWriter, _ *http.Request, c claims) {
	s, err := a.settingsOf(c.UID)
	if err != nil {
		fail(w, 500, "Could not load your settings")
		return
	}
	writeJSON(w, 200, s)
}

// setSettings changes the choices named in the request and leaves the rest.
func (a *App) setSettings(w http.ResponseWriter, r *http.Request, c claims) {
	var req struct {
		Hidden  *bool `json:"hidden"`
		Invites *bool `json:"invites"`
		Friends *bool `json:"friends"`
		Quiet   *bool `json:"quiet"`
		TZ      *int  `json:"tz"` // the phone's clock, minutes ahead of UTC
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil {
		fail(w, 400, "Bad request")
		return
	}
	if req.TZ != nil && (*req.TZ < -12*60 || *req.TZ > 14*60) {
		req.TZ = nil // no phone has such a clock
	}
	// Turning quiet hours on takes the clock given, or India's. A clock sent on
	// its own only corrects the one kept while they are on: travel and summer
	// time move a phone's clock.
	if _, err := a.db.Exec(`UPDATE users SET
		hidden = coalesce($2::boolean, hidden),
		mute_invites = coalesce(NOT $3::boolean, mute_invites),
		mute_friends = coalesce(NOT $4::boolean, mute_friends),
		quiet_tz = CASE
			WHEN $5::boolean THEN coalesce($6::int, 330)
			WHEN NOT $5::boolean THEN NULL
			WHEN quiet_tz IS NOT NULL THEN coalesce($6::int, quiet_tz)
		END
		WHERE id = $1`, c.UID, req.Hidden, req.Invites, req.Friends, req.Quiet, req.TZ); err != nil {
		fail(w, 500, "Could not save. Try again")
		return
	}
	a.getSettings(w, r, c)
}
