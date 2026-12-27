package realtime

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"gameroom/server/internal/games"
	"log"
	mrand "math/rand"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gorilla/websocket"
	"github.com/redis/go-redis/v9"
)

// The hub is the only part of a server instance that knows about sockets.
// Everything a room needs lives in Redis:
//
//	gr:room:<id>   the RoomState blob, saved with optimistic locking
//	gr:rooms       set of room ids, for the lobby
//	gr:ch:<id>     pub/sub channel carrying messages for that room's members
//	gr:ctl         pub/sub channel for cross-instance control (duplicate logins)
//	gr:inst:<id>   heartbeat of a live instance
//
// So instances are interchangeable: players at one table can be connected to
// different instances, and an instance can be added or removed at any time.
const (
	keyRooms   = "gr:rooms"
	chanCtl    = "gr:ctl"
	roomTTL    = 90 * time.Second // refreshed while any instance has a member connected
	instTTL    = 10 * time.Second
	lobbyLimit = 50
)

func keyRoom(id string) string  { return "gr:room:" + id }
func chanRoom(id string) string { return "gr:ch:" + id }
func keyInst(id string) string  { return "gr:inst:" + id }

var errNoRoom = userErr("That table no longer exists")

type RoomInfo struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Members int    `json:"members"`
	Max     int    `json:"max"`
	Game    string `json:"game"`
	Playing bool   `json:"playing"`
	Auto    bool   `json:"auto"`
}

// envelope is what travels on a room channel.
type envelope struct {
	To   int64           `json:"to,omitempty"` // 0 for everyone
	Body json.RawMessage `json:"body"`
	Meta *roomMeta       `json:"meta,omitempty"` // sent with every snapshot
}

// roomMeta is the little an instance must know about a room it serves
// without reading it from Redis.
type roomMeta struct {
	Wake  int64    `json:"wake"`  // next timer, unix ms
	Insts []string `json:"insts"` // instances holding members
	Away  bool     `json:"away"`  // someone is disconnected and may need removing
}

type localRoom struct {
	clients map[int64]*Client
	meta    roomMeta
	busy    bool // a tick or sweep is already running for this room
}

type Hub struct {
	rdb        *redis.Client
	inst       string
	OnResult   func(players, winners []int64, practice bool)
	AreFriends func(a, b int64) bool // set by the app; nil in tests
	// notify pushes to a player's phones; false when they have none. nil in tests.
	Notify   func(to, from int64, kind, title, body string, data map[string]any) bool
	Blocked  func(uid int64, others []int64) bool
	Frame    func(uid int64) string // the avatar frame a player wears; nil in tests
	ps       *redis.PubSub
	draining atomic.Bool
	conns    sync.WaitGroup

	mu      sync.Mutex
	clients map[int64]*Client     // this instance's connections, by user
	where   map[int64]string      // table each connected player sits at, for friends
	rooms   map[string]*localRoom // rooms with at least one local connection
}

func RandID(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func NewHub(rdb *redis.Client) *Hub {
	h := &Hub{rdb: rdb, inst: RandID(6), clients: map[int64]*Client{}, rooms: map[string]*localRoom{}, where: map[int64]string{}}
	h.ps = rdb.Subscribe(context.Background(), chanCtl)
	h.beat()
	go h.listen()
	go h.loop()
	return h
}

func (h *Hub) beat() {
	h.rdb.Set(context.Background(), keyInst(h.inst), 1, instTTL)
}

// ---- pub/sub delivery ----

func (h *Hub) listen() {
	for msg := range h.ps.Channel(redis.WithChannelSize(4096)) {
		if msg.Channel == chanCtl {
			var ctl struct {
				Kick   int64           `json:"kick"`
				Inst   string          `json:"inst"`
				Invite int64           `json:"invite"`
				Body   json.RawMessage `json:"body"`
			}
			if json.Unmarshal([]byte(msg.Payload), &ctl) != nil {
				continue
			}
			if ctl.Invite != 0 { // a friend's invite, for whichever instance holds them
				h.mu.Lock()
				to := h.clients[ctl.Invite]
				h.mu.Unlock()
				if to != nil {
					to.sendRaw(ctl.Body)
				}
				continue
			}
			if ctl.Inst != h.inst {
				h.mu.Lock()
				old := h.clients[ctl.Kick]
				h.mu.Unlock()
				if old != nil {
					old.kicked() // the user logged in on another instance
				}
			}
			continue
		}
		var env envelope
		if json.Unmarshal([]byte(msg.Payload), &env) != nil {
			continue
		}
		id := strings.TrimPrefix(msg.Channel, "gr:ch:")
		var targets []*Client
		h.mu.Lock()
		if lr := h.rooms[id]; lr != nil {
			if env.Meta != nil {
				lr.meta = *env.Meta
			}
			if env.To == 0 {
				for _, c := range lr.clients {
					targets = append(targets, c)
				}
			} else if c := lr.clients[env.To]; c != nil {
				targets = append(targets, c)
			}
		}
		h.mu.Unlock()
		for _, c := range targets {
			c.sendRaw(env.Body)
		}
	}
}

func (h *Hub) attach(c *Client, id string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	lr := h.rooms[id]
	if lr == nil {
		lr = &localRoom{clients: map[int64]*Client{}}
		h.rooms[id] = lr
		h.ps.Subscribe(context.Background(), chanRoom(id))
	}
	lr.clients[c.id] = c
}

func (h *Hub) detach(c *Client, id string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	lr := h.rooms[id]
	if lr == nil || lr.clients[c.id] != c {
		return
	}
	delete(lr.clients, c.id)
	if len(lr.clients) == 0 {
		delete(h.rooms, id)
		h.ps.Unsubscribe(context.Background(), chanRoom(id))
	}
}

func (h *Hub) setMeta(id string, m roomMeta) {
	h.mu.Lock()
	if lr := h.rooms[id]; lr != nil {
		lr.meta = m
	}
	h.mu.Unlock()
}

// ---- room storage ----

func metaOf(r *RoomState) roomMeta {
	m := roomMeta{Wake: r.wake(), Insts: []string{}}
	seen := map[string]bool{}
	for _, mem := range r.Members {
		if mem.Bot {
			continue
		}
		if mem.Away != 0 {
			m.Away = true
		} else if !seen[mem.Inst] {
			seen[mem.Inst] = true
			m.Insts = append(m.Insts, mem.Inst)
		}
	}
	return m
}

// update loads a room, applies fn and saves it, retrying if another instance
// saved first. Messages fn queued are published only after the save succeeds.
func (h *Hub) update(id string, fn func(r *RoomState) error) (*RoomState, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	key := keyRoom(id)
	for attempt := 0; attempt < 12; attempt++ {
		var r *RoomState
		err := h.rdb.Watch(ctx, func(tx *redis.Tx) error {
			raw, err := tx.Get(ctx, key).Bytes()
			if errors.Is(err, redis.Nil) {
				return errNoRoom
			}
			if err != nil {
				return err
			}
			r = &RoomState{}
			if err := json.Unmarshal(raw, r); err != nil {
				return err
			}
			if err := r.decode(); err != nil {
				return err
			}
			if err := fn(r); err != nil {
				return err
			}
			r.auto(time.Now())
			r.bots(time.Now())
			if !r.changed {
				return nil
			}
			r.V++
			if len(r.Members) == 0 {
				_, err = tx.TxPipelined(ctx, func(p redis.Pipeliner) error {
					p.Del(ctx, key)
					p.SRem(ctx, keyRooms, id)
					if r.Auto {
						p.SRem(ctx, keyPool(r.GameID), id)
					}
					return nil
				})
				return err
			}
			blob, err := r.encode()
			if err != nil {
				return err
			}
			_, err = tx.TxPipelined(ctx, func(p redis.Pipeliner) error {
				p.Set(ctx, key, blob, roomTTL)
				return nil
			})
			return err
		}, key)
		if errors.Is(err, redis.TxFailedErr) {
			time.Sleep(time.Duration(mrand.Intn(15)+1) * time.Millisecond)
			continue
		}
		if err != nil {
			return nil, err
		}
		if len(r.Members) > 0 {
			if r.pool > 0 {
				h.rdb.SAdd(ctx, keyPool(r.GameID), id)
			} else if r.pool < 0 {
				h.rdb.SRem(ctx, keyPool(r.GameID), id)
			}
		}
		h.publish(r)
		return r, nil
	}
	return nil, errors.New("room " + id + " is too busy")
}

func (h *Hub) publish(r *RoomState) {
	if r.result != nil && h.OnResult != nil {
		go h.OnResult(r.result.players, r.result.winners, r.result.practice)
	}
	meta := metaOf(r)
	h.setMeta(r.ID, meta)
	if len(r.Members) == 0 || (len(r.out) == 0 && !r.changed) {
		return
	}
	ctx := context.Background()
	pipe := h.rdb.Pipeline()
	ch := chanRoom(r.ID)
	for _, o := range r.out {
		body, _ := json.Marshal(o.Body)
		env, _ := json.Marshal(envelope{To: o.To, Body: body})
		pipe.Publish(ctx, ch, env)
	}
	if r.changed {
		env, _ := json.Marshal(envelope{Body: r.snapshot(), Meta: &meta})
		pipe.Publish(ctx, ch, env)
	}
	if _, err := pipe.Exec(ctx); err != nil {
		log.Printf("publish %s: %v", r.ID, err)
	}
}

const codeChars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

// keyPool is the set of online tables of one game that have a free seat and
// no game running. Entries can be stale; match drops the ones it finds dead.
func keyPool(game string) string { return "gr:mm:" + game }

// create opens a table. An online (auto) table has no host controls and is
// listed in its game's matchmaking pool.
// A solo table is an online table for one person and computer players: it is
// never offered to matchmaking or listed in the lobby.
func (h *Hub) create(name, game string, host int64, auto, solo bool) (string, error) {
	if games.ByID(game) == nil {
		game = games.All[0].ID
	}
	if auto {
		name = games.ByID(game).Name
	}
	name = strings.TrimSpace(name)
	if name == "" {
		name = "Game table"
	}
	if len(name) > 30 {
		name = name[:30]
	}
	ctx := context.Background()
	for attempt := 0; attempt < 10; attempt++ {
		b := make([]byte, 5)
		for i := range b {
			b[i] = codeChars[mrand.Intn(len(codeChars))]
		}
		id := string(b)
		r := &RoomState{ID: id, Name: name, Host: host, GameID: game, Members: []*Member{}, Chat: []ChatMsg{}, Auto: auto, Solo: solo, Open: auto && !solo}
		blob, _ := r.encode()
		ok, err := h.rdb.SetNX(ctx, keyRoom(id), blob, roomTTL).Result()
		if err != nil {
			return "", err
		}
		if ok {
			if solo {
				return id, nil
			}
			if auto {
				h.rdb.SAdd(ctx, keyPool(game), id)
			}
			return id, h.rdb.SAdd(ctx, keyRooms, id).Err()
		}
	}
	return "", errors.New("could not allocate a room code")
}

// list returns a sample of open tables for the lobby.
func (h *Hub) List() []RoomInfo {
	ctx := context.Background()
	out := []RoomInfo{}
	ids, err := h.rdb.SRandMemberN(ctx, keyRooms, lobbyLimit).Result()
	if err != nil || len(ids) == 0 {
		return out
	}
	keys := make([]string, len(ids))
	for i, id := range ids {
		keys[i] = keyRoom(id)
	}
	blobs, err := h.rdb.MGet(ctx, keys...).Result()
	if err != nil {
		return out
	}
	for i, b := range blobs {
		s, ok := b.(string)
		if !ok { // expired: forget it
			h.rdb.SRem(ctx, keyRooms, ids[i])
			continue
		}
		var r struct {
			ID      string
			Name    string
			Members []Member
			GameID  string
			Auto    bool
			Game    *struct{ Over bool }
		}
		if json.Unmarshal([]byte(s), &r) != nil || len(r.Members) == 0 {
			continue
		}
		out = append(out, RoomInfo{r.ID, r.Name, len(r.Members), maxMembers, r.GameID, r.Game != nil && !r.Game.Over, r.Auto})
	}
	return out
}

// ---- timers and upkeep ----

func (h *Hub) loop() {
	tick := time.NewTicker(200 * time.Millisecond)
	defer tick.Stop()
	for n := 1; ; n++ {
		<-tick.C
		if n%15 == 0 {
			h.beat()
		}
		now := time.Now().UnixMilli()
		var due []string
		h.mu.Lock()
		for id, lr := range h.rooms {
			if lr.meta.Wake > 0 && now >= lr.meta.Wake && !lr.busy {
				lr.busy = true
				due = append(due, id)
			}
		}
		h.mu.Unlock()
		for _, id := range due {
			go h.work(id, func(r *RoomState) error { r.tick(time.Now()); return nil })
		}
		if n%25 == 0 {
			h.upkeep()
		}
	}
}

// work runs one background change for a room and refreshes what this
// instance knows about it, so a missed pub/sub message heals itself.
func (h *Hub) work(id string, fn func(r *RoomState) error) {
	r, err := h.update(id, fn)
	h.mu.Lock()
	if lr := h.rooms[id]; lr != nil {
		lr.busy = false
		if err == nil {
			lr.meta = metaOf(r)
		} else if errors.Is(err, errNoRoom) {
			lr.meta = roomMeta{}
		}
	}
	h.mu.Unlock()
}

// upkeep keeps this instance's rooms alive in Redis and clears out members
// whose server died or who stayed disconnected past the grace period.
func (h *Hub) upkeep() {
	ctx := context.Background()
	h.refreshPresence()
	h.mu.Lock()
	ids := make([]string, 0, len(h.rooms))
	insts := map[string]bool{}
	var care []string
	for id, lr := range h.rooms {
		ids = append(ids, id)
		needs := lr.meta.Away
		for _, in := range lr.meta.Insts {
			if in != h.inst {
				insts[in] = false
				needs = true // confirm below that the other instance is alive
			}
		}
		if needs && !lr.busy {
			care = append(care, id)
		}
	}
	h.mu.Unlock()
	if len(ids) == 0 {
		return
	}
	pipe := h.rdb.Pipeline()
	for _, id := range ids {
		pipe.Expire(ctx, keyRoom(id), roomTTL)
	}
	checks := map[string]*redis.IntCmd{}
	for in := range insts {
		checks[in] = pipe.Exists(ctx, keyInst(in))
	}
	if _, err := pipe.Exec(ctx); err != nil {
		return
	}
	dead := false
	for in, cmd := range checks {
		insts[in] = cmd.Val() > 0
		dead = dead || !insts[in]
	}
	alive := func(inst string) bool {
		up, known := insts[inst]
		return inst == h.inst || !known || up
	}
	for _, id := range care {
		h.mu.Lock()
		lr := h.rooms[id]
		skip := lr == nil || lr.busy || (!lr.meta.Away && !dead)
		if !skip {
			lr.busy = true
		}
		h.mu.Unlock()
		if !skip {
			go h.work(id, func(r *RoomState) error { r.sweep(alive, time.Now()); return nil })
		}
	}
}

// drain is called when this instance is being shut down: connected players
// are told to reconnect, which the load balancer sends to another instance.
// Their seats are held for awayGrace, so games carry on.
func (h *Hub) Drain() {
	h.draining.Store(true)
	h.mu.Lock()
	all := make([]*Client, 0, len(h.clients))
	for _, c := range h.clients {
		all = append(all, c)
	}
	h.mu.Unlock()
	for _, c := range all {
		c.send1(map[string]any{"t": "reconnect"})
	}
	time.Sleep(300 * time.Millisecond)
	for _, c := range all {
		c.conn.Close()
	}
	done := make(chan struct{})
	go func() { h.conns.Wait(); close(done) }()
	select {
	case <-done:
	case <-time.After(8 * time.Second):
	}
	h.rdb.Del(context.Background(), keyInst(h.inst))
	h.ps.Close()
}

// ---- client ----

type Client struct {
	id   int64
	name string
	cid  string // unique per connection
	conn *websocket.Conn
	send chan []byte
	hub  *Hub
	room string // only touched by this client's read loop
}

// register adds a connection; an older connection of the same user, here or
// on another instance, is closed.
func (h *Hub) register(c *Client) {
	h.mu.Lock()
	old := h.clients[c.id]
	h.clients[c.id] = c
	h.mu.Unlock()
	if old != nil {
		old.kicked()
	}
	h.setWhere(c.id, "")
	b, _ := json.Marshal(map[string]any{"kick": c.id, "inst": h.inst})
	h.rdb.Publish(context.Background(), chanCtl, b)
}

func (h *Hub) unregister(c *Client) {
	h.mu.Lock()
	mine := h.clients[c.id] == c
	if mine {
		delete(h.clients, c.id)
	}
	h.mu.Unlock()
	if mine {
		h.clearWhere(c.id)
	}
}

// kicked tells a connection its account was opened somewhere else, so the app
// stops instead of reconnecting, then closes it.
func (c *Client) kicked() {
	c.send1(map[string]any{"t": "kicked"})
	time.AfterFunc(300*time.Millisecond, func() { c.conn.Close() })
}

func (c *Client) sendRaw(b []byte) {
	defer func() { recover() }() // the connection may have just closed its queue
	select {
	case c.send <- b:
	default: // too slow to keep up: drop the connection
		go c.conn.Close()
	}
}

func (c *Client) send1(v any) {
	b, _ := json.Marshal(v)
	c.sendRaw(b)
}

func (c *Client) fail(err error) {
	var ue userErr
	msg := "Something went wrong, please try again"
	if errors.As(err, &ue) {
		msg = string(ue)
	} else {
		log.Printf("user %d: %v", c.id, err)
	}
	c.send1(map[string]any{"t": "error", "msg": msg})
}

// exit leaves the current room. A deliberate leave frees the seat at once;
// a lost connection keeps it for the grace period.
func (c *Client) exit(deliberate bool) {
	if c.room == "" {
		return
	}
	id := c.room
	c.room = ""
	c.hub.setWhere(c.id, "")
	c.hub.update(id, func(r *RoomState) error {
		if deliberate {
			r.remove(c.id)
		} else {
			r.drop(c.id, c.cid)
		}
		return nil
	})
	c.hub.detach(c, id)
}

func (c *Client) enter(id string) error {
	id = strings.ToUpper(strings.TrimSpace(id))
	c.exit(true)
	c.hub.attach(c, id) // subscribe first so nothing published is missed
	frame := ""
	if c.hub.Frame != nil {
		frame = c.hub.Frame(c.id)
	}
	r, err := c.hub.update(id, func(r *RoomState) error {
		if c.hub.Blocked != nil && r.member(c.id) == nil {
			var others []int64
			for _, m := range r.Members {
				if !m.Bot {
					others = append(others, m.ID)
				}
			}
			if c.hub.Blocked(c.id, others) {
				return errBlocked
			}
		}
		if err := r.join(c.id, c.name, c.hub.inst, c.cid); err != nil {
			return err
		}
		if m := r.member(c.id); m != nil {
			m.Frame = frame
		}
		return nil
	})
	if err != nil {
		c.hub.detach(c, id)
		return err
	}
	c.room = id
	c.hub.setWhere(c.id, id)
	c.send1(map[string]any{"t": "joined", "room": id, "chat": r.Chat})
	c.sendRaw(r.snapshot())
	return nil
}

func (c *Client) readPump() {
	defer func() {
		c.exit(false)
		c.hub.unregister(c)
		c.conn.Close()
		close(c.send)
		c.hub.conns.Done()
	}()
	c.conn.SetReadLimit(64 << 10)
	c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.conn.SetPongHandler(func(string) error {
		return c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	})
	for {
		_, raw, err := c.conn.ReadMessage()
		if err != nil {
			return
		}
		c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		var m inMsg
		if json.Unmarshal(raw, &m) != nil {
			continue
		}
		switch m.T {
		case "create":
			id, err := c.hub.create(m.Name, m.Game, c.id, false, false)
			if err == nil {
				err = c.enter(id)
			}
			if err != nil {
				c.fail(err)
			}
		case "join":
			if err := c.enter(m.Room); err != nil {
				c.fail(err)
			}
		case "quick":
			c.match("")
		case "match":
			c.match(m.Game)
		case "solo": // play against the computer
			if games.ByID(m.Game) == nil || games.NoSolo[m.Game] {
				c.fail(userErr("That game needs another person"))
				break
			}
			id, err := c.hub.create("", m.Game, c.id, true, true)
			if err == nil {
				err = c.enter(id)
			}
			if err != nil {
				c.fail(err)
			}
		case "invite":
			if err := c.invite(m.To, m.Game); err != nil {
				c.fail(err)
			}
		case "leave":
			c.exit(true)
			c.send1(map[string]any{"t": "left"})
		case "ping":
			c.send1(map[string]any{"t": "pong"})
		case "rtc": // WebRTC signalling: relayed to one member, wherever they are connected
			if c.room != "" && m.To != 0 {
				body, _ := json.Marshal(map[string]any{"t": "rtc", "from": c.id, "data": m.Data})
				env, _ := json.Marshal(envelope{To: m.To, Body: body})
				c.hub.rdb.Publish(context.Background(), chanRoom(c.room), env)
			}
		default:
			if c.room == "" {
				continue
			}
			if _, err := c.hub.update(c.room, func(r *RoomState) error { return r.handle(c.id, c.name, m) }); err != nil {
				c.fail(err)
			}
		}
	}
}

// quick seats the player at a table that is waiting, or opens a new one.
// match seats the player at an online table of the given game: one that is
// waiting for players if there is any, otherwise a new one. With no game
// named it takes any waiting table.
func (c *Client) match(game string) {
	ctx := context.Background()
	var pools []string
	if games.ByID(game) != nil {
		pools = []string{game}
	} else {
		game = games.All[0].ID
		for _, i := range mrand.Perm(len(games.All)) {
			pools = append(pools, games.All[i].ID)
		}
	}
	for _, g := range pools {
		ids, _ := c.hub.rdb.SRandMemberN(ctx, keyPool(g), 5).Result()
		for _, id := range ids {
			err := c.enter(id)
			if err == nil {
				return
			}
			if errors.Is(err, errNoRoom) {
				c.hub.rdb.SRem(ctx, keyPool(g), id)
			}
		}
	}
	id, err := c.hub.create("", game, c.id, true, false)
	if err == nil {
		err = c.enter(id)
	}
	if err != nil {
		c.fail(err)
	}
}

func (c *Client) writePump() {
	ping := time.NewTicker(25 * time.Second)
	defer ping.Stop()
	for {
		select {
		case b, ok := <-c.send:
			if !ok {
				return
			}
			c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if c.conn.WriteMessage(websocket.TextMessage, b) != nil {
				c.conn.Close()
				return
			}
		case <-ping.C:
			c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if c.conn.WriteMessage(websocket.PingMessage, nil) != nil {
				c.conn.Close()
				return
			}
		}
	}
}

// Inst is this instance's id, for logs and the health check.
func (h *Hub) Inst() string { return h.inst }

// Draining reports whether this instance is shutting down.
func (h *Hub) Draining() bool { return h.draining.Load() }

// Serve runs one player's connection until it closes.
func (h *Hub) Serve(conn *websocket.Conn, uid int64, name string) {
	cl := &Client{id: uid, name: name, cid: RandID(8), conn: conn, send: make(chan []byte, 128), hub: h}
	h.conns.Add(1)
	h.register(cl)
	go cl.writePump()
	cl.readPump()
}
