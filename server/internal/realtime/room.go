package realtime

import (
	"encoding/json"
	"gameroom/server/internal/games"
	"strings"
	"time"
)

const (
	maxMembers  = 8
	maxChatLen  = 300
	chatHistory = 50
	// How long a dropped player keeps their seat. Covers flaky mobile networks
	// and clients moving to another server when one is scaled down.
	awayGrace = 20 * time.Second
)

// userErr is an error whose text is safe and useful to show the player.
const errBlocked = userErr("You can't join that table")

type userErr string

func (e userErr) Error() string { return string(e) }

type ChatMsg struct {
	From int64  `json:"from"` // 0 means a system message
	Name string `json:"name"`
	Text string `json:"text"`
	TS   int64  `json:"ts"`
}

type Member struct {
	ID    int64  `json:"id"`
	Name  string `json:"name"`
	Voice bool   `json:"voice"`
	Muted bool   `json:"muted"`
	Away  int64  `json:"away"` // unix ms when the connection dropped; 0 while connected
	Inst  string `json:"inst"` // server instance holding the connection
	Conn  string `json:"conn"` // connection id, so a stale socket cannot evict a fresh one
	Bot   bool   `json:"bot,omitempty"`
	Frame string `json:"frame,omitempty"` // avatar frame, from the shop
	Ready bool   `json:"ready,omitempty"` // asked for the next game at an online table
}

// RoomState is one table. It is stored whole in Redis and holds no pointers
// to anything on a particular server, so any instance can load it, apply one
// change and save it back.
type RoomState struct {
	ID       string          `json:"id"`
	Name     string          `json:"name"`
	Host     int64           `json:"host"`
	Members  []*Member       `json:"members"`
	GameID   string          `json:"gameId"`
	Players  []int64         `json:"players"`
	Game     json.RawMessage `json:"game,omitempty"` // full state, secrets included
	Recorded bool            `json:"recorded"`
	Chat     []ChatMsg       `json:"chat"`
	V        int64           `json:"v"` // bumped on every save; clients drop older snapshots

	// Online (matchmade) tables: no host controls, the game starts by itself.
	Auto    bool  `json:"auto,omitempty"`
	Solo    bool  `json:"solo,omitempty"`    // one person against computer players
	StartAt int64 `json:"startAt,omitempty"` // unix ms of the pending start, 0 if none
	Open    bool  `json:"open,omitempty"`    // listed in the matchmaking pool
	FillAt  int64 `json:"fillAt,omitempty"`  // unix ms when a bot takes an empty seat
	BotAt   int64 `json:"botAt,omitempty"`   // unix ms of the next bot move

	game    games.Game
	changed bool
	out     []outMsg
	result  *gameResult
	pool    int // +1: add to the matchmaking pool after saving, -1: remove
}

type outMsg struct {
	To   int64 // 0 for everyone in the room
	Body any
}

// practice marks a game with a computer player in it: it earns XP but does
// not count on the leaderboard.
type gameResult struct {
	players, winners []int64
	practice         bool
}

func (r *RoomState) decode() error {
	if len(r.Game) == 0 || string(r.Game) == "null" {
		return nil
	}
	g, err := games.Load(r.GameID, r.Game)
	r.game = g
	return err
}

func (r *RoomState) encode() ([]byte, error) {
	r.Game = nil
	if r.game != nil {
		b, err := json.Marshal(r.game)
		if err != nil {
			return nil, err
		}
		r.Game = b
	}
	return json.Marshal(r)
}

func (r *RoomState) playing() bool { return r.game != nil && !r.game.Done() }

// wake is when a timed game next needs a tick, in unix ms; 0 if never.
func (r *RoomState) wake() int64 {
	first := func(a, b int64) int64 {
		if a == 0 || (b != 0 && b < a) {
			return b
		}
		return a
	}
	if !r.playing() {
		return first(r.StartAt, r.FillAt)
	}
	if w := r.game.Wake(); !w.IsZero() {
		return first(w.UnixMilli(), r.BotAt)
	}
	return r.BotAt
}

func (r *RoomState) member(id int64) *Member {
	for _, m := range r.Members {
		if m.ID == id {
			return m
		}
	}
	return nil
}

// snapshot is what clients receive: the room without secrets or server ids.
func (r *RoomState) snapshot() []byte {
	type pub struct {
		ID    int64  `json:"id"`
		Name  string `json:"name"`
		Voice bool   `json:"voice"`
		Muted bool   `json:"muted"`
		Away  bool   `json:"away"`
		Bot   bool   `json:"bot,omitempty"`
		Frame string `json:"frame,omitempty"`
		Ready bool   `json:"ready,omitempty"`
	}
	members := make([]pub, len(r.Members))
	for i, m := range r.Members {
		members[i] = pub{m.ID, m.Name, m.Voice, m.Muted, m.Away != 0, m.Bot, m.Frame, m.Ready}
	}
	var game json.RawMessage
	if r.game != nil {
		game = games.PublicView(r.game)
	}
	b, _ := json.Marshal(map[string]any{"t": "room", "room": map[string]any{
		"id": r.ID, "name": r.Name, "host": r.Host, "members": members,
		"gameId": r.GameID, "players": r.Players, "game": game, "v": r.V,
		"auto": r.Auto, "solo": r.Solo, "startAt": r.StartAt,
	}})
	return b
}

func (r *RoomState) say(from int64, name, text string) {
	msg := ChatMsg{from, name, text, time.Now().UnixMilli()}
	r.Chat = append(r.Chat, msg)
	if len(r.Chat) > chatHistory {
		r.Chat = r.Chat[len(r.Chat)-chatHistory:]
	}
	r.out = append(r.out, outMsg{0, map[string]any{"t": "chat", "m": msg}})
	r.changed = true
}

func (r *RoomState) join(id int64, name, inst, conn string) error {
	if m := r.member(id); m != nil { // coming back, possibly on another server
		m.Away, m.Inst, m.Conn, m.Voice, m.Muted = 0, inst, conn, false, false
		r.changed = true
		return nil
	}
	if len(r.Members) >= maxMembers {
		return userErr("That table is full")
	}
	if r.Solo && len(r.Members) > 0 {
		return userErr("That table is private")
	}
	if r.Auto {
		if r.playing() {
			return userErr("That game has already started")
		}
		if info := games.ByID(r.GameID); info != nil && len(r.Members) >= info.Max {
			return userErr("That table is full")
		}
	}
	r.Members = append(r.Members, &Member{ID: id, Name: name, Inst: inst, Conn: conn})
	if r.member(r.Host) == nil {
		r.Host = id
	}
	r.say(0, "", name+" joined")
	return nil
}

// drop marks a member whose connection was lost. They keep their seat for
// awayGrace. A stale connection (conn mismatch) is ignored.
func (r *RoomState) drop(id int64, conn string) {
	if m := r.member(id); m != nil && m.Conn == conn && m.Away == 0 {
		m.Away, m.Voice, m.Muted = time.Now().UnixMilli(), false, false
		r.changed = true
	}
}

// remove takes a member out for good and ends a game they were playing.
func (r *RoomState) remove(id int64) {
	idx := -1
	for i, m := range r.Members {
		if m.ID == id {
			idx = i
		}
	}
	if idx < 0 {
		return
	}
	name := r.Members[idx].Name
	r.Members = append(r.Members[:idx], r.Members[idx+1:]...)
	r.changed = true
	if len(r.Members) == 0 {
		return
	}
	if r.Host == id {
		r.Host = r.Members[0].ID
		for _, m := range r.Members { // prefer someone who is connected
			if m.Away == 0 {
				r.Host = m.ID
				break
			}
		}
	}
	r.say(0, "", name+" left")
	if r.playing() {
		for _, p := range r.Players {
			if p == id {
				r.game, r.Players = nil, nil
				r.say(0, "", "Game ended because a player left")
				break
			}
		}
	}
}

// sweep handles members whose server died and members away too long.
func (r *RoomState) sweep(alive func(inst string) bool, now time.Time) {
	var gone []int64
	for _, m := range r.Members {
		if m.Bot {
			continue
		}
		if m.Away == 0 && !alive(m.Inst) {
			m.Away, m.Voice, m.Muted = now.UnixMilli(), false, false
			r.changed = true
		}
		if m.Away != 0 && now.UnixMilli()-m.Away > awayGrace.Milliseconds() {
			gone = append(gone, m.ID)
		}
	}
	for _, id := range gone {
		r.remove(id)
	}
}

func (r *RoomState) tick(now time.Time) {
	if r.playing() && r.game.Tick(now) {
		r.changed = true
		r.afterMove()
	}
}

var errAuto = userErr("Online tables start on their own")

const (
	matchWait   = 5 * time.Second  // from "enough players" to the first game
	fullWait    = 2 * time.Second  // the same, when every seat is taken
	rematchWait = 10 * time.Second // between games at an online table
)

// begin seats everyone present and starts the selected game.
func (r *RoomState) begin(info *games.Info) bool {
	var seats []int64
	for _, mem := range r.Members {
		if mem.Away == 0 && len(seats) < info.Max {
			seats = append(seats, mem.ID)
		}
	}
	if len(seats) < info.Min {
		return false
	}
	r.Players, r.game, r.Recorded = seats, info.New(len(seats)), false
	for _, mem := range r.Members {
		mem.Ready = false
	}
	r.say(0, "", info.Name+" started")
	return true
}

// auto runs an online table: it keeps the table in or out of the matchmaking
// pool and starts the game once enough players are present. Called after
// every change and on timer ticks.
func (r *RoomState) auto(now time.Time) {
	if !r.Auto {
		return
	}
	info := games.ByID(r.GameID)
	if info == nil {
		return
	}
	if r.humans() == 0 { // only bots are left: close the table
		if len(r.Members) > 0 {
			r.Members, r.changed = []*Member{}, true
		}
		return
	}
	setOpen := func(v bool) {
		if r.Open != v {
			r.Open, r.changed = v, true
			if v {
				r.pool = 1
			} else {
				r.pool = -1
			}
		}
	}
	clear := func() {
		if r.StartAt != 0 {
			r.StartAt, r.changed = 0, true
		}
	}
	noFill := func() {
		if r.FillAt != 0 {
			r.FillAt, r.changed = 0, true
		}
	}
	if r.playing() {
		noFill()
		clear()
		setOpen(false)
		return
	}
	setOpen(!r.Solo && len(r.Members) < info.Max)
	present := 0
	for _, m := range r.Members {
		if m.Away == 0 {
			present++
		}
	}
	if present < info.Min {
		clear()
		if len(r.Members) >= info.Max {
			// Someone is only away for a moment: their seat is kept, so a
			// computer player must not take the table over its limit.
			noFill()
			return
		}
		if r.FillAt == 0 {
			wait := botWait
			if r.Solo {
				wait = 0
			}
			r.FillAt, r.changed = now.Add(wait).UnixMilli(), true
		}
		if now.UnixMilli() >= r.FillAt {
			r.addBot()
			r.FillAt = 0
			r.auto(now) // start the countdown, or wait for the next bot
		}
		return
	}
	noFill()
	if r.StartAt == 0 {
		wait := matchWait
		if r.game != nil {
			wait = rematchWait
		} else if present >= info.Max || r.Solo {
			wait = fullWait
		}
		r.StartAt, r.changed = now.Add(wait).UnixMilli(), true
		return
	}
	if now.UnixMilli() >= r.StartAt && r.begin(info) {
		r.StartAt, r.changed = 0, true
		setOpen(false)
	}
}

// afterMove notes a finished game for the leaderboard, exactly once.
func (r *RoomState) afterMove() {
	if r.game == nil || !r.game.Done() || r.Recorded {
		return
	}
	r.Recorded = true
	res := &gameResult{players: append([]int64{}, r.Players...)}
	for _, id := range r.Players {
		if id < 0 { // games against bots do not count on the leaderboard
			res.practice = true
			r.result = res
			return
		}
	}
	for _, w := range r.game.Winners() {
		if w >= 0 && w < len(r.Players) {
			res.winners = append(res.winners, r.Players[w])
		}
	}
	r.result = res
}

type inMsg struct {
	T     string          `json:"t"`
	Room  string          `json:"room"`
	Name  string          `json:"name"`
	Text  string          `json:"text"`
	Game  string          `json:"game"`
	Data  json.RawMessage `json:"data"`
	To    int64           `json:"to"`
	On    bool            `json:"on"`
	Muted bool            `json:"muted"`
}

// handle applies one message from a member.
func (r *RoomState) handle(uid int64, name string, m inMsg) error {
	me := r.member(uid)
	if me == nil {
		return userErr("You are not at this table any more")
	}
	switch m.T {
	case "chat":
		text := strings.TrimSpace(m.Text)
		if text == "" {
			return nil
		}
		if len(text) > maxChatLen {
			text = text[:maxChatLen]
		}
		r.say(uid, name, text)

	case "next":
		// Between games at an online table: once everyone present has asked
		// for the next game, it starts now instead of after the countdown.
		if !r.Auto || r.game == nil || !r.game.Done() {
			return nil
		}
		me.Ready, r.changed = true, true
		for _, mem := range r.Members {
			if !mem.Bot && mem.Away == 0 && !mem.Ready {
				return nil
			}
		}
		if r.StartAt != 0 {
			r.StartAt = time.Now().UnixMilli()
		}

	case "select":
		if r.Auto {
			return errAuto
		}
		if uid != r.Host {
			return userErr("Only the host can pick the game")
		}
		if r.playing() {
			return userErr("Finish the current game first")
		}
		if games.ByID(m.Game) == nil {
			return userErr("Unknown game")
		}
		r.GameID, r.game, r.Players, r.changed = m.Game, nil, nil, true

	case "start":
		if r.Auto {
			return errAuto
		}
		if uid != r.Host {
			return userErr("Only the host can start the game")
		}
		if r.playing() {
			return userErr("A game is already running")
		}
		info := games.ByID(r.GameID)
		if info == nil {
			return userErr("Pick a game first")
		}
		if !r.begin(info) {
			return userErr(info.Name + " needs more players")
		}

	case "stop":
		if r.Auto {
			return errAuto
		}
		if uid != r.Host {
			return userErr("Only the host can end the game")
		}
		r.game, r.Players, r.changed = nil, nil, true

	case "act":
		if !r.playing() {
			return nil
		}
		p := -1
		for i, id := range r.Players {
			if id == uid {
				p = i
			}
		}
		if p < 0 {
			return userErr("You are watching this game")
		}
		if err := r.game.Act(p, m.Data); err != nil {
			return userErr(err.Error())
		}
		r.changed = true
		r.afterMove()

	case "voice":
		me.Voice, me.Muted, r.changed = m.On, m.On && m.Muted, true
	}
	return nil
}
