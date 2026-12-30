package realtime

import (
	"context"
	"encoding/json"
	"gameroom/server/internal/games"
	"log"
	"slices"
	"strconv"
	"strings"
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

// at is the table others are told this player sits at. A game against the
// computer is not one: nobody else can sit down at it, so they show as online
// and can be asked to play.
func (c *Client) at() string {
	if c.solo {
		return ""
	}
	return c.room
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
	c.hub.setWhere(c, c.at())
	if c.room != "" { // the table may stop, or start again, being offered to newcomers
		r, err := c.hub.update(c.room, func(r *RoomState) error {
			if m := r.member(c.id); m != nil && m.Conn == c.cid && m.Bg != away {
				m.Bg, r.changed = away, true
			}
			return nil
		})
		// Back in front of a table: whoever else is at it has now been met.
		if !away && err == nil {
			if m := r.member(c.id); m != nil && m.Conn == c.cid {
				c.hub.together(c.id, r.present(c.id))
			}
		}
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

// RingGap is how long before the same friend can be rung again, and RingTTL how
// long a ring waits for them and can still be answered.
const (
	RingGap = 5 * time.Minute
	RingTTL = time.Hour
)

// keyMeet holds the table two friends who answer each other are meeting at.
func keyMeet(x, y int64) string {
	if x > y {
		x, y = y, x
	}
	return "gr:meet:" + strconv.FormatInt(x, 10) + ":" + strconv.FormatInt(y, 10)
}

// keyRung marks a ring not yet answered: until it lapses the friend who was
// rung may answer it, and the answer reaches someone who appears offline, since
// they asked for it. It holds the table rung from, if that was one a friend can
// sit down at, and "-" otherwise.
func keyRung(from, to int64) string {
	return "gr:rung:" + strconv.FormatInt(from, 10) + ":" + strconv.FormatInt(to, 10)
}

// keyRings holds the rings waiting for a player: one field per friend who rang.
func keyRings(uid int64) string { return "gr:rings:" + strconv.FormatInt(uid, 10) }

// reached says how a friend can be reached now: connected, in the background,
// and whether they appear offline.
func (h *Hub) reached(uid int64) (online, away, hidden bool) {
	ctx := context.Background()
	n, _ := h.rdb.Exists(ctx, keyOnline(uid)).Result()
	online = n != 0
	n, _ = h.rdb.Exists(ctx, keyAway(uid)).Result()
	away = n != 0
	// Asked either way, so that the answer takes as long for someone offline.
	hidden = h.Hidden != nil && h.Hidden(uid)
	return
}

// toPlayer hands a message to whichever instance holds a player's connection.
// The field is called invite for the instances that were here before rings.
func (h *Hub) toPlayer(uid int64, msg map[string]any) {
	body, _ := json.Marshal(msg)
	b, _ := json.Marshal(map[string]any{"invite": uid, "body": json.RawMessage(body)})
	h.rdb.Publish(context.Background(), chanCtl, b)
}

// ring asks a friend to come and play: no table is opened and no game picked.
// They are told in the app if they are connected, and by a push as well if they
// are not looking at it, and the ring waits for them to open the app. As with
// an invite, someone who appears offline is answered for as if they were not
// connected. Ringing from a table of their own keeps it for them, as inviting
// does, while the friend comes.
func (c *Client) ring(to int64) error {
	h, ctx := c.hub, context.Background()
	if h.AreFriends == nil || !h.AreFriends(c.id, to) {
		return userErr("You can only ring friends")
	}
	online, away, hidden := h.reached(to)
	seen := online && !away && !hidden
	// A ring now and then is a hello. One after another is nagging.
	gate := "gr:ringgap:" + strconv.FormatInt(c.id, 10) + ":" + strconv.FormatInt(to, 10)
	if ok, _ := h.rdb.SetNX(ctx, gate, 1, RingGap).Result(); !ok {
		return userErr("You rang them a moment ago. Try again in a few minutes")
	}
	if !seen {
		pushed := h.Notify != nil && h.Notify(to, c.id, "ring", c.name+" is ringing you", "Come and play together", map[string]any{"kind": "ring", "from": c.id})
		if !pushed && (hidden || !away) {
			h.rdb.Del(ctx, gate) // nothing reached them, so nothing to wait for
			return userErr("They are offline. Try again later")
		}
	}
	table := noTable
	if !c.solo && c.room != "" && h.canHost(c.room) {
		table = c.room
		if !seen {
			h.hold(table, c.id)
		}
	}
	h.rdb.Set(ctx, keyRung(c.id, to), table, RingTTL)
	if !online || away {
		h.keep(keyRings(to), RingTTL, c.id, pendingInvite{Name: c.name, At: time.Now().UnixMilli()})
	}
	h.answered(c.id, to) // ringing them is asking them back
	h.ask(to, c)
	h.toPlayer(to, map[string]any{"t": "ring", "from": c.id, "name": c.name})
	c.send1(map[string]any{"t": "rang", "to": to})
	return nil
}

// answer takes up a friend's ring. With a table of their own that the friend can
// sit down at, this player asks them to it. Otherwise it joins the table the
// friend sits at, or opens one and asks them to that.
func (c *Client) answer(to int64) (err error) {
	h, ctx := c.hub, context.Background()
	if h.AreFriends == nil || !h.AreFriends(c.id, to) {
		return userErr("You can only invite friends")
	}
	// Once they have answered there is nothing to remind them of.
	defer func() {
		if err == nil {
			h.answered(c.id, to)
		}
	}()
	// Already looking at one table together: there is nothing left to answer,
	// and nobody to move off it.
	if h.looking(c.room, to) {
		return nil
	}
	// The first answer uses the ring up, so that it cannot be tried again and
	// again to learn when someone who appears offline comes back.
	rungFrom := h.rdb.GetDel(ctx, keyRung(to, c.id)).Val()
	rang := rungFrom != ""
	// Nobody can be asked to a computer table, a matched one or a full one.
	move := !h.canHost(c.room)
	// Two who rang each other may answer at once: the first picks the table and
	// the second goes to it. Someone with a table of their own to ask them to is
	// not moved off it.
	lock := keyMeet(c.id, to)
	if h.rdb.SetNX(ctx, lock, "", time.Minute).Val() {
		defer func() {
			if err != nil {
				h.rdb.Del(ctx, lock)
			} else {
				// Only if it is still there: written afresh it would never lapse.
				h.rdb.SetXX(ctx, lock, c.room, redis.KeepTTL)
			}
		}()
	} else if move && c.meet(lock, to) {
		return nil
	}
	// Who rang asked to be reached, so their table may be walked into.
	if rang && move {
		_, at, _ := h.Presence([]int64{to})
		table := at[0]
		// Who rang from their table and has since gone quiet may still have
		// their seat there.
		if table == "" && rungFrom != noTable && h.seated(rungFrom, to) {
			table = rungFrom
		}
		if table != "" {
			if table == c.room {
				return nil // already together
			}
			if c.enter(table) == nil {
				h.tellAway(to, c)
				return nil
			}
		}
	}
	return c.invite(to, "", rang, move)
}

// meet goes to the table the other one opened, giving them a moment to open it,
// if they are still at it. It reports whether that worked.
func (c *Client) meet(lock string, to int64) bool {
	for try := 0; try < 20; try++ {
		if room := c.hub.rdb.Get(context.Background(), lock).Val(); room != "" {
			return c.hub.seated(room, to) && (room == c.room || c.enter(room) == nil)
		}
		time.Sleep(100 * time.Millisecond)
	}
	return false
}

// canHost reports whether a friend could be asked to sit down at a table: not a
// computer or matched one, and with a seat free.
func (h *Hub) canHost(room string) bool {
	raw, err := h.rdb.Get(context.Background(), keyRoom(room)).Bytes()
	if err != nil {
		return false
	}
	var r RoomState
	return json.Unmarshal(raw, &r) == nil && !r.Auto && len(r.Members) < maxMembers
}

// readTable reads a table as it is stored. Its game is left as it was written:
// decode it before asking anything of the game.
func (h *Hub) readTable(room string) (*RoomState, bool) {
	raw, err := h.rdb.Get(context.Background(), keyRoom(room)).Bytes()
	if err != nil {
		return nil, false
	}
	r := &RoomState{}
	if json.Unmarshal(raw, r) != nil {
		return nil, false
	}
	return r, true
}

// CanSit reports whether a table would take uid now, by the rules of the table
// itself. Blocks are left out on purpose: counted here, a friends list would
// show a player when someone who has blocked them sits down with a friend.
// Sitting down is still refused.
func (h *Hub) CanSit(room string, uid int64) bool {
	r, ok := h.readTable(room)
	if !ok || r.decode() != nil {
		return false
	}
	return r.member(uid) != nil || r.refuses() == nil
}

// looking reports whether uid is at a table with it in view.
func (h *Hub) looking(room string, uid int64) bool {
	r, ok := h.readTable(room)
	return ok && slices.Contains(r.present(0), uid)
}

// holds reports whether uid already has a seat at a table, held or in use.
func (h *Hub) holds(room string, uid int64) bool {
	r, ok := h.readTable(strings.ToUpper(strings.TrimSpace(room)))
	return ok && r.member(uid) != nil
}

// ask notes that c has asked to to play, unless that friend is at c's table
// and looking: they may have sat down since the question was put on c's screen.
// Written first and checked afterwards, as sitting down saves the table before
// it clears asks, so that one of the two always sees the other.
func (h *Hub) ask(to int64, c *Client) {
	h.remember(to, c.id)
	if h.looking(c.room, to) {
		h.answered(to, c.id)
	}
}

// walkedIn follows a "Join" made by hand. Anyone at the table who rang this
// player is answered by it: one who is not looking is told, as when the ring is
// answered with "Play together". The ring is used up, so that joining again
// buzzes nobody.
func (c *Client) walkedIn() {
	h := c.hub
	r, ok := h.readTable(c.room)
	if !ok {
		return
	}
	for _, m := range r.Members {
		if m.ID == c.id || m.Bot || h.rdb.GetDel(context.Background(), keyRung(m.ID, c.id)).Val() == "" {
			continue
		}
		// Someone unfriended since they rang is not heard from.
		if (m.Away != 0 || m.Bg) && h.AreFriends != nil && h.AreFriends(c.id, m.ID) {
			h.tellAway(m.ID, c)
			h.answered(c.id, m.ID)
		}
	}
}

// tellAway buzzes a friend who rang, when the one who answered has sat down at
// their table and they are not looking at it, or are no longer connected. The
// table is kept as an invite, in case their app is gone by the time they tap.
func (h *Hub) tellAway(to int64, c *Client) {
	if online, _, away := h.Presence([]int64{to}); (!online[0] || away[0]) && h.Notify != nil {
		h.keep(keyPending(to), InviteTTL, c.id, pendingInvite{Room: c.room, Name: c.name, At: time.Now().UnixMilli(), Answer: true})
		h.remember(to, c.id)
		h.Notify(to, c.id, "answer", "Come and play", c.name+" is at your table", map[string]any{"kind": "invite", "from": c.id})
	}
}

// invite asks a friend to come to this player's table, opening a private one
// first if they are not at a table. The friend gets it wherever they are
// connected. A friend who is not in the app gets a push on their phone if
// they allowed notifications, and the invite waits for them to open the app;
// otherwise it is refused. An app in the background gets both the push and the
// invite itself, so it is never refused. Someone who appears offline is
// answered for as if they were not connected, so asking does not give them
// away, though an invite that goes through also reaches them in the app.
// answering is set when it answers their ring: they asked to be reached, so
// appearing offline does not count then. move leaves the table this player is
// at for a new one, once the friend is known to be reachable.
func (c *Client) invite(to int64, game string, answering, move bool) error {
	h := c.hub
	if h.AreFriends == nil || !h.AreFriends(c.id, to) {
		return userErr("You can only invite friends")
	}
	online, away, hidden := h.reached(to)
	hidden = hidden && !answering
	seen := online && !away && !hidden
	gameName := "" // named only when the invite is for one game
	if info := games.ByID(game); info != nil {
		gameName = info.Name
	}
	if !seen {
		kind, text := "invite", c.name+" wants to play with you"
		if gameName != "" {
			text = c.name + " wants to play " + gameName + " with you"
		}
		// An answer is limited apart from invites, so that one sent a while ago
		// does not keep it from the friend who rang. Tapping it does the same.
		if answering {
			kind, text = "answer", c.name+" answered your ring. Join them to play"
		}
		pushed := h.Notify != nil && h.Notify(to, c.id, kind, "Come and play", text, map[string]any{"kind": "invite", "from": c.id})
		if !pushed && (hidden || !away) {
			return userErr("They are offline. Try again later")
		}
	}
	// One invite to the same friend every few seconds is plenty. An answer to
	// their ring is never one too many: a ring is answered once.
	gate := "gr:inv:" + strconv.FormatInt(c.id, 10) + ":" + strconv.FormatInt(to, 10)
	if ok, _ := h.rdb.SetNX(context.Background(), gate, 1, 5*time.Second).Result(); !ok && !answering {
		return userErr("Invite already sent")
	}
	if c.room == "" || move {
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
		h.keep(keyPending(to), InviteTTL, c.id, pendingInvite{Room: c.room, Name: c.name, Game: gameName, At: time.Now().UnixMilli(), Answer: answering})
	}
	h.answered(c.id, to) // inviting them is asking them back
	h.ask(to, c)
	msg := map[string]any{"t": "invite", "from": c.id, "name": c.name, "room": c.room, "game": gameName}
	if answering {
		msg["answer"] = true
	}
	h.toPlayer(to, msg)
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
	Room   string `json:"room"`
	Name   string `json:"name"` // of the friend who asked
	Game   string `json:"game,omitempty"`
	At     int64  `json:"at"`               // unix ms
	Answer bool   `json:"answer,omitempty"` // they were answering a ring
}

// keep holds an invite or a ring from a friend under key until it is seen.
func (h *Hub) keep(key string, life time.Duration, from int64, in pendingInvite) {
	b, _ := json.Marshal(in)
	ctx := context.Background()
	pipe := h.rdb.TxPipeline()
	pipe.HSet(ctx, key, strconv.FormatInt(from, 10), b)
	pipe.Expire(ctx, key, life)
	if _, err := pipe.Exec(ctx); err != nil {
		log.Printf("keep %s from %d: %v", key, from, err)
	}
}

// deliverInvites shows a player who has just connected what was asked of them
// while they were away. Of the invites it shows the newest whose sender is
// still at that table, and when none of those tables can be joined any more it
// says who asked, so that a tapped notification does not lead nowhere. Of the
// rings it shows the newest. Each is handed over once.
func (h *Hub) deliverInvites(c *Client) {
	ctx := context.Background()
	pipe := h.rdb.TxPipeline()
	kept := pipe.HGetAll(ctx, keyPending(c.id))
	rings := pipe.HGetAll(ctx, keyRings(c.id))
	pipe.Del(ctx, keyPending(c.id), keyRings(c.id))
	if _, err := pipe.Exec(ctx); err != nil {
		return
	}
	var open, closed, rung *pendingInvite
	var from, left, ringer int64
	for uid, in := range h.fromFriends(c.id, rings.Val(), RingTTL) {
		if rung == nil || in.At > rung.At {
			rung, ringer = in, uid
		}
	}
	for uid, in := range h.fromFriends(c.id, kept.Val(), InviteTTL) {
		switch {
		case in.Room == c.room: // already there
		case h.seated(in.Room, uid):
			if open == nil || in.At > open.At {
				open, from = in, uid
			}
		case closed == nil || in.At > closed.At:
			closed, left = in, uid
		}
	}
	// Each says how long it has waited, so that the app does not take an old one
	// for one just made.
	ago := func(in *pendingInvite) int64 { return time.Now().UnixMilli() - in.At }
	// The ring first: an invite has a table waiting, so it should end up on top.
	if rung != nil && (open == nil || ringer != from) {
		c.send1(map[string]any{"t": "ring", "from": ringer, "name": rung.Name, "ago": ago(rung)})
	}
	switch {
	case open != nil:
		c.send1(map[string]any{"t": "invite", "from": from, "name": open.Name, "room": open.Room, "game": open.Game, "answer": open.Answer, "ago": ago(open)})
	case closed != nil:
		// Named by id too: the app may be showing the invite it got earlier.
		c.send1(map[string]any{"t": "missed", "from": left, "name": closed.Name, "answer": closed.Answer})
	}
}

// fromFriends reads what was kept for uid: what has not lapsed, by the friend
// who sent it.
func (h *Hub) fromFriends(uid int64, kept map[string]string, life time.Duration) map[int64]*pendingInvite {
	out := map[int64]*pendingInvite{}
	for field, v := range kept {
		from, err := strconv.ParseInt(field, 10, 64)
		in := &pendingInvite{}
		if err != nil || json.Unmarshal([]byte(v), in) != nil || time.Since(time.UnixMilli(in.At)) > life {
			continue
		}
		if h.Opened != nil {
			h.Opened(uid, from)
		}
		// Someone unfriended or blocked since then is not heard from.
		if h.AreFriends == nil || !h.AreFriends(uid, from) {
			continue
		}
		out[from] = in
	}
	return out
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
