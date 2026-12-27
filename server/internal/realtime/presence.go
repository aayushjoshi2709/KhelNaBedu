package realtime

import (
	"context"
	"encoding/json"
	"gameroom/server/internal/games"
	"strconv"
	"time"
)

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

// Presence reports, for each player id, whether they are connected and the
// table they sit at ("" when at none).
func (h *Hub) Presence(ids []int64) (online []bool, room []string) {
	online, room = make([]bool, len(ids)), make([]string, len(ids))
	if len(ids) == 0 {
		return
	}
	keys := make([]string, len(ids))
	for i, id := range ids {
		keys[i] = keyOnline(id)
	}
	vals, err := h.rdb.MGet(context.Background(), keys...).Result()
	if err != nil {
		return
	}
	for i, v := range vals {
		if at, ok := v.(string); ok {
			online[i] = true
			if at != noTable {
				room[i] = at
			}
		}
	}
	return
}

// invite asks a friend to come to this player's table, opening a private one
// first if they are not at a table. The friend gets it wherever they are
// connected. A friend who is not in the app gets a push on their phone if
// they allowed notifications; otherwise the invite is refused.
func (c *Client) invite(to int64, game string) error {
	h := c.hub
	if h.AreFriends == nil || !h.AreFriends(c.id, to) {
		return userErr("You can only invite friends")
	}
	online := true
	if n, _ := h.rdb.Exists(context.Background(), keyOnline(to)).Result(); n == 0 {
		online = false
	}
	gameName := "" // named only when the invite is for one game
	if info := games.ByID(game); info != nil {
		gameName = info.Name
	}
	if !online {
		text := c.name + " wants to play with you"
		if gameName != "" {
			text = c.name + " wants to play " + gameName + " with you"
		}
		if h.Notify == nil || !h.Notify(to, c.id, "invite", "Come and play", text, map[string]any{"kind": "invite", "from": c.id}) {
			return userErr("They are not online right now")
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
	if !online {
		// The push tells them; the room code reaches them when they open the app
		// and this player invites again or they tap Join on the friend's row.
		c.send1(map[string]any{"t": "invited", "to": to, "push": true})
		return nil
	}
	body, _ := json.Marshal(map[string]any{"t": "invite", "from": c.id, "name": c.name, "room": c.room, "game": gameName})
	b, _ := json.Marshal(map[string]any{"invite": to, "body": json.RawMessage(body)})
	h.rdb.Publish(context.Background(), chanCtl, b)
	c.send1(map[string]any{"t": "invited", "to": to})
	return nil
}
