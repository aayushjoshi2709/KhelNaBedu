package realtime

import (
	"context"
	"encoding/json"
	"gameroom/server/internal/games"
	"log"
	"strconv"
	"time"

	"github.com/redis/go-redis/v9"
)

// Online status is not stored in Postgres: each instance keeps a short-lived
// Redis key per connected player, holding the table they sit at ("-" if none).
// A phone app says when it goes to the background. Nobody is looking at it
// then, so it shows as online only while it waits at a table, where a friend
// can still join; a second key says the app is still there to hand an invite
// to.

const (
	presenceTTL = 20 * time.Second
	noTable     = "-"
)

func keyOnline(uid int64) string { return "gr:on:" + strconv.FormatInt(uid, 10) }
func keyAway(uid int64) string   { return "gr:bg:" + strconv.FormatInt(uid, 10) }

// mark writes what is known of one connected player.
func mark(pipe redis.Pipeliner, uid int64, room string, away bool) {
	ctx := context.Background()
	if away {
		pipe.Set(ctx, keyAway(uid), 1, presenceTTL)
	}
	if away && room == noTable {
		pipe.Del(ctx, keyOnline(uid))
	} else {
		pipe.Set(ctx, keyOnline(uid), room, presenceTTL)
	}
}

// inBackground reports whether a player's connection here is from an app in
// the background. h.mu must be held.
func (h *Hub) inBackground(uid int64) bool {
	c := h.clients[uid]
	return c != nil && c.away.Load()
}

// setWhere records where a connected player is and publishes it. A connection
// that another has replaced has nothing more to say.
func (h *Hub) setWhere(c *Client, room string) {
	if room == "" {
		room = noTable
	}
	h.mu.Lock()
	if h.clients[c.id] != c {
		h.mu.Unlock()
		return
	}
	h.where[c.id] = room
	away := c.away.Load()
	h.mu.Unlock()
	pipe := h.rdb.Pipeline()
	if !away {
		pipe.Del(context.Background(), keyAway(c.id))
	}
	mark(pipe, c.id, room, away)
	pipe.Exec(context.Background())
}

// setAway notes that the app went to the background, or came back. Back in
// front, the player is shown what was asked of them meanwhile.
func (c *Client) setAway(away bool) {
	if c.away.Swap(away) == away {
		return
	}
	c.hub.setWhere(c, c.room)
	if c.room != "" { // the table may stop, or start again, being offered to newcomers
		c.hub.update(c.room, func(r *RoomState) error {
			if m := r.member(c.id); m != nil && m.Conn == c.cid && m.Bg != away {
				m.Bg, r.changed = away, true
			}
			return nil
		})
	}
	if !away {
		c.hub.deliverInvites(c)
	}
}

func (h *Hub) clearWhere(uid int64) {
	h.mu.Lock()
	delete(h.where, uid)
	h.mu.Unlock()
	h.rdb.Del(context.Background(), keyOnline(uid), keyAway(uid))
}

// refreshPresence keeps this instance's players marked online. Writing the
// value each time also repairs a key another instance deleted during a
// reconnect.
func (h *Hub) refreshPresence() {
	type at struct {
		room string
		away bool
	}
	h.mu.Lock()
	all := make(map[int64]at, len(h.where))
	for uid, room := range h.where {
		all[uid] = at{room, h.inBackground(uid)}
	}
	h.mu.Unlock()
	if len(all) == 0 {
		return
	}
	pipe := h.rdb.Pipeline()
	for uid, p := range all {
		mark(pipe, uid, p.room, p.away)
	}
	pipe.Exec(context.Background())
}

// Presence reports, for each player id, whether they show as online, the table
// they sit at ("" when at none), and whether their app is in the background.
func (h *Hub) Presence(ids []int64) (online []bool, room []string, away []bool) {
	online, room, away = make([]bool, len(ids)), make([]string, len(ids)), make([]bool, len(ids))
	if len(ids) == 0 {
		return
	}
	keys := make([]string, 2*len(ids))
	for i, id := range ids {
		keys[i], keys[len(ids)+i] = keyOnline(id), keyAway(id)
	}
	vals, err := h.rdb.MGet(context.Background(), keys...).Result()
	if err != nil {
		return
	}
	for i := range ids {
		if at, ok := vals[i].(string); ok {
			online[i] = true
			if at != noTable {
				room[i] = at
			}
		}
		away[i] = vals[len(ids)+i] != nil
	}
	return
}

// invite asks a friend to come to this player's table, opening a private one
// first if they are not at a table. The friend gets it wherever they are
// connected. A friend who is not in the app gets a push on their phone if
// they allowed notifications, and the invite waits for them to open the app;
// otherwise it is refused. An app in the background gets both the push and the
// invite itself, so it is never refused. Someone who appears offline is
// answered for as if they were not connected, so asking does not give them
// away, though an invite that goes through also reaches them in the app.
func (c *Client) invite(to int64, game string) error {
	h := c.hub
	if h.AreFriends == nil || !h.AreFriends(c.id, to) {
		return userErr("You can only invite friends")
	}
	online := true
	if n, _ := h.rdb.Exists(context.Background(), keyOnline(to)).Result(); n == 0 {
		online = false
	}
	n, _ := h.rdb.Exists(context.Background(), keyAway(to)).Result()
	away := n != 0
	// Asked either way, so that the answer takes as long for someone offline.
	hidden := h.Hidden != nil && h.Hidden(to)
	seen := online && !away && !hidden
	gameName := "" // named only when the invite is for one game
	if info := games.ByID(game); info != nil {
		gameName = info.Name
	}
	if !seen {
		text := c.name + " wants to play with you"
		if gameName != "" {
			text = c.name + " wants to play " + gameName + " with you"
		}
		pushed := h.Notify != nil && h.Notify(to, c.id, "invite", "Come and play", text, map[string]any{"kind": "invite", "from": c.id})
		if !pushed && (hidden || !away) {
			return userErr("They are offline and can't be notified right now")
		}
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
	// Whoever is answered for as away gets the longer seat, so that the two
	// cannot be told apart.
	if !seen {
		h.hold(c.room, c.id)
	}
	// The push names no table: the invite is kept here until they open the app.
	// It is kept before it is published, so someone who connects in between
	// gets it one way or the other.
	if !online || away {
		h.keepInvite(to, c.id, pendingInvite{Room: c.room, Name: c.name, Game: gameName, At: time.Now().UnixMilli()})
	}
	body, _ := json.Marshal(map[string]any{"t": "invite", "from": c.id, "name": c.name, "room": c.room, "game": gameName})
	b, _ := json.Marshal(map[string]any{"invite": to, "body": json.RawMessage(body)})
	h.rdb.Publish(context.Background(), chanCtl, b)
	reply := map[string]any{"t": "invited", "to": to}
	if !seen {
		reply["push"] = true
	}
	c.send1(reply)
	return nil
}

// hold keeps a private table, and the asker's seat in it, for a while after
// they drop.
func (h *Hub) hold(room string, uid int64) {
	h.update(room, func(r *RoomState) error {
		r.holdFor(uid, time.Now())
		return nil
	})
}

// InviteTTL is how long an invite waits for a friend who was not in the app
// when it was sent.
const InviteTTL = 10 * time.Minute

// keyPending holds the invites waiting for a player: one field per friend who
// asked, so asking again replaces the older one.
func keyPending(uid int64) string { return "gr:pend:" + strconv.FormatInt(uid, 10) }

type pendingInvite struct {
	Room string `json:"room"`
	Name string `json:"name"` // of the friend who asked
	Game string `json:"game,omitempty"`
	At   int64  `json:"at"` // unix ms
}

func (h *Hub) keepInvite(to, from int64, in pendingInvite) {
	b, _ := json.Marshal(in)
	ctx := context.Background()
	pipe := h.rdb.TxPipeline()
	pipe.HSet(ctx, keyPending(to), strconv.FormatInt(from, 10), b)
	pipe.Expire(ctx, keyPending(to), InviteTTL)
	if _, err := pipe.Exec(ctx); err != nil {
		log.Printf("keep invite from %d for %d: %v", from, to, err)
	}
}

// deliverInvites shows a player who has just connected the newest invite that
// was sent while they were away and whose sender is still at that table. When
// none of those tables can be joined any more it says who asked, so that a
// tapped notification does not lead nowhere. Each invite is handed over once.
func (h *Hub) deliverInvites(c *Client) {
	ctx := context.Background()
	pipe := h.rdb.TxPipeline()
	kept := pipe.HGetAll(ctx, keyPending(c.id))
	pipe.Del(ctx, keyPending(c.id))
	if _, err := pipe.Exec(ctx); err != nil {
		return
	}
	var open, closed *pendingInvite
	var from, left int64
	for field, v := range kept.Val() {
		uid, err := strconv.ParseInt(field, 10, 64)
		in := &pendingInvite{}
		if err != nil || json.Unmarshal([]byte(v), in) != nil || time.Since(time.UnixMilli(in.At)) > InviteTTL {
			continue
		}
		if h.Opened != nil {
			h.Opened(c.id, uid)
		}
		// Someone unfriended or blocked since then is not heard from.
		if h.AreFriends == nil || !h.AreFriends(c.id, uid) {
			continue
		}
		switch {
		case h.seated(in.Room, uid):
			if open == nil || in.At > open.At {
				open, from = in, uid
			}
		case closed == nil || in.At > closed.At:
			closed, left = in, uid
		}
	}
	switch {
	case open != nil:
		c.send1(map[string]any{"t": "invite", "from": from, "name": open.Name, "room": open.Room, "game": open.Game})
	case closed != nil:
		// Named by id too: the app may be showing the invite it got earlier.
		c.send1(map[string]any{"t": "missed", "from": left, "name": closed.Name})
	}
}

// seated reports whether a player still has their seat at a table and may be
// waiting in it: they are there, or went quiet recently enough to get it back.
// One who is connected again, but not at the table, has started over.
func (h *Hub) seated(room string, uid int64) bool {
	ctx := context.Background()
	raw, err := h.rdb.Get(ctx, keyRoom(room)).Bytes()
	if err != nil {
		return false
	}
	var r RoomState
	if json.Unmarshal(raw, &r) != nil || r.decode() != nil {
		return false
	}
	m, now := r.member(uid), time.Now()
	switch {
	case m == nil:
		return false
	case m.Away == 0:
		return true
	case now.Sub(time.UnixMilli(m.Away)) > r.grace(uid, now):
		return false
	}
	n, err := h.rdb.Exists(ctx, keyOnline(uid), keyAway(uid)).Result()
	return err == nil && n == 0
}
