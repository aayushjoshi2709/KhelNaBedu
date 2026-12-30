package realtime

import (
	"encoding/json"
	"gameroom/server/internal/games"
	"slices"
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
	// How long someone keeps it who asked a friend who was away: that friend
	// may take a few minutes to open the app.
	inviteGrace = 3 * time.Minute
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
	// About is who a line from the table itself names, so that it can go with
	// their account.
	About int64 `json:"about,omitempty"`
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
	Bg    bool   `json:"bg,omitempty"`    // their app or tab is in the background: they are not looking
	// AdUntil is set while a full-screen ad covers their screen, so that the
	// next game does not start behind it. It lapses by itself in case the app
	// never says the ad closed.
	AdUntil int64 `json:"adUntil,omitempty"`
	// They asked a friend who was not there to see it: until HeldUntil (unix
	// ms) their seat, and so the table, outlasts their dropping.
	// AskedWithCompany: others were there when they asked, so being seen with
	// company says nothing about the friend, and does not end the wait.
	HeldUntil        int64 `json:"heldUntil,omitempty"`
	AskedWithCompany bool  `json:"askedWithCompany,omitempty"`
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
	// Idle: no person has touched the current game yet. Set when a game
	// begins, cleared by a person's turn or touch. A game that ends idle pays
	// nothing and the table then waits to be asked for the next one. A table
	// saved before this field existed reads as not idle, which is how such
	// tables always behaved.
	Idle bool      `json:"idle,omitempty"`
	Chat []ChatMsg `json:"chat"`
	V    int64     `json:"v"` // bumped on every save; clients drop older snapshots
	// By is who typed the table's name, which may well be their own.
	By int64 `json:"by,omitempty"`

	// Online (matchmade) tables: no host controls, the game starts by itself.
	Auto    bool    `json:"auto,omitempty"`
	Solo    bool    `json:"solo,omitempty"`    // one person against computer players
	Level   string  `json:"level,omitempty"`   // how well they play (games.Level); kept from game to game
	StartAt int64   `json:"startAt,omitempty"` // unix ms of the pending start, 0 if none
	AdSeen  []int64 `json:"adSeen,omitempty"`  // who has had their ad wait since the game began
	Open    bool    `json:"open,omitempty"`    // listed in the matchmaking pool
	FillAt  int64   `json:"fillAt,omitempty"`  // unix ms when a bot takes an empty seat
	BotAt   int64   `json:"botAt,omitempty"`   // unix ms of the next bot move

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
		w := first(r.StartAt, r.FillAt)
		for _, m := range r.Members {
			w = first(w, m.AdUntil)
		}
		return w
	}
	if w := r.game.Wake(); !w.IsZero() {
		return first(w.UnixMilli(), r.BotAt)
	}
	return r.BotAt
}

// holds says whether a member's seat is being kept for an invite of theirs.
// Seats at online tables never are: strangers would be left waiting.
func (r *RoomState) holds(m *Member, now time.Time) bool {
	return !r.Auto && now.UnixMilli() < m.HeldUntil
}

// held says whether the table is being kept for anyone.
func (r *RoomState) held(now time.Time) bool {
	return slices.ContainsFunc(r.Members, func(m *Member) bool { return r.holds(m, now) })
}

// endWait lets go of a kept seat once its owner is seen at the table with
// company. A friend arriving is not enough: a phone that has just locked looks
// connected until the server's read of it times out.
func (r *RoomState) endWait(m *Member) {
	// Company they already had is not who they are waiting for.
	if m.HeldUntil == 0 || m.AskedWithCompany || m.Away != 0 || !r.company(m.ID) {
		return
	}
	m.HeldUntil, r.changed = 0, true
}

// company says whether another person is at the table and not away.
func (r *RoomState) company(id int64) bool {
	for _, m := range r.Members {
		if m.ID != id && m.Away == 0 && !m.Bot {
			return true
		}
	}
	return false
}

// holdFor keeps the seat of someone who asked a friend who is not there to see
// it, company or not: what company there is may leave, or may already be gone
// without the server knowing.
func (r *RoomState) holdFor(id int64, now time.Time) {
	m := r.member(id)
	if r.Auto || m == nil {
		return
	}
	m.HeldUntil, m.AskedWithCompany, r.changed = now.Add(InviteTTL).UnixMilli(), r.company(id), true
}

// grace is how long a member who dropped keeps their seat. A running game
// waits no longer for someone whose seat is kept than for anyone else.
func (r *RoomState) grace(id int64, now time.Time) time.Duration {
	if m := r.member(id); m != nil && r.holds(m, now) && !r.playing() {
		return inviteGrace
	}
	return awayGrace
}

// ttl is how long the table lasts with no connection looking after it.
func (r *RoomState) ttl(now time.Time) time.Duration {
	if r.held(now) {
		return inviteGrace + roomTTL
	}
	return roomTTL
}

func (r *RoomState) member(id int64) *Member {
	for _, m := range r.Members {
		if m.ID == id {
			return m
		}
	}
	return nil
}

// present is everyone but one who is at the table and looking at it: not a
// computer player, not a seat held for someone gone, not an app put away.
func (r *RoomState) present(but int64) []int64 {
	var ids []int64
	for _, m := range r.Members {
		if m.ID != but && !m.Bot && m.Away == 0 && !m.Bg {
			ids = append(ids, m.ID)
		}
	}
	return ids
}

// seat is where a member sits in the current game, -1 for someone watching.
func (r *RoomState) seat(id int64) int {
	for i, p := range r.Players {
		if p == id {
			return i
		}
	}
	return -1
}

// resting says that an online table is between games and waiting to be asked
// for the next one: nobody touched the game that just ended, so nobody may be
// there, and the table does not play on by itself. "next" from a person ends it.
func (r *RoomState) resting() bool {
	if !r.Auto || !r.Idle || r.StartAt != 0 || r.game == nil || !r.game.Done() {
		return false
	}
	for _, m := range r.Members {
		if !m.Bot && m.Away == 0 && m.Ready {
			return false
		}
	}
	return true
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
		"auto": r.Auto, "solo": r.Solo, "level": games.Level(r.Level), "startAt": r.StartAt, "rest": r.resting(), "idle": r.Idle,
		"hold": r.heldByAd(time.Now()),
	}})
	return b
}

func (r *RoomState) say(from int64, name, text string) {
	r.post(ChatMsg{From: from, Name: name, Text: text})
}

// announce is a line from the table itself that names a member.
func (r *RoomState) announce(about int64, text string) {
	r.post(ChatMsg{About: about, Text: text})
}

func (r *RoomState) post(msg ChatMsg) {
	msg.TS = time.Now().UnixMilli()
	r.Chat = append(r.Chat, msg)
	if len(r.Chat) > chatHistory {
		r.Chat = r.Chat[len(r.Chat)-chatHistory:]
	}
	r.out = append(r.out, outMsg{0, map[string]any{"t": "chat", "m": msg}})
	r.changed = true
}

// refuses says why someone who is not at the table yet cannot sit down at it,
// or nil when they can.
func (r *RoomState) refuses() error {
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
	return nil
}

func (r *RoomState) join(id int64, name, inst, conn string) error {
	if m := r.member(id); m != nil { // coming back, possibly on another server
		m.Away, m.Inst, m.Conn, m.Voice, m.Muted = 0, inst, conn, false, false
		r.changed = true
		r.endWait(m)
		return nil
	}
	if err := r.refuses(); err != nil {
		return err
	}
	// Someone new sitting down at a resting table is asking for a game: it
	// counts down again. (resting is only ever true at an online table.)
	r.Members = append(r.Members, &Member{ID: id, Name: name, Inst: inst, Conn: conn, Ready: r.resting()})
	if r.member(r.Host) == nil {
		r.Host = id
	}
	r.announce(id, name+" joined")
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
func (r *RoomState) remove(id int64) { r.unseat(id, true) }

// forget takes a deleted account off the table at once: their seat, what they
// said, the lines that name them and a table name that may.
func (r *RoomState) forget(uid int64) {
	seated := r.member(uid) != nil
	r.unseat(uid, false)
	lines := len(r.Chat)
	r.Chat = slices.DeleteFunc(r.Chat, func(m ChatMsg) bool { return m.From == uid || m.About == uid })
	named := r.By == uid
	if named {
		r.Name, r.By = "Game table", 0
	}
	if !seated && !named && lines == len(r.Chat) {
		return
	}
	r.changed = true
	r.out = append(r.out, outMsg{0, map[string]any{"t": "history", "chat": r.Chat}})
}

// unseat is remove, which tells the table who left unless tell is false.
func (r *RoomState) unseat(id int64, tell bool) {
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
	if tell {
		r.announce(id, name+" left")
	}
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
		if m.Away != 0 && now.UnixMilli()-m.Away > r.grace(m.ID, now).Milliseconds() {
			gone = append(gone, m.ID)
		}
	}
	for _, id := range gone {
		r.remove(id)
	}
	r.passHost(now)
}

// passHost gives the host's part to someone who is there, once a host whose seat
// is being kept has been gone as long as anyone else is waited for and at least
// two others are there, enough to play without them. One friend waiting alone
// does not take it, so the asker comes back to their own table.
func (r *RoomState) passHost(now time.Time) {
	h := r.member(r.Host)
	if h == nil || h.HeldUntil == 0 || h.Away == 0 || now.UnixMilli()-h.Away <= awayGrace.Milliseconds() {
		return
	}
	var there []int64
	for _, m := range r.Members {
		if m.Away == 0 && !m.Bot {
			there = append(there, m.ID)
		}
	}
	if len(there) >= 2 {
		r.Host, r.changed = there[0], true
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
	adHold      = 45 * time.Second // longest the next game waits for an ad
)

// heldByAd reports whether someone here still has a full-screen ad open.
func (r *RoomState) heldByAd(now time.Time) bool {
	for _, m := range r.Members {
		if m.Away == 0 && m.AdUntil > now.UnixMilli() {
			return true
		}
	}
	return false
}

// allAsked reports whether there are people present and all of them have
// asked for the next game.
func (r *RoomState) allAsked() bool {
	asked := false
	for _, m := range r.Members {
		if m.Bot || m.Away != 0 {
			continue
		}
		if !m.Ready {
			return false
		}
		asked = true
	}
	return asked
}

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
	r.Players, r.game, r.Recorded, r.Idle = seats, info.New(len(seats)), false, true
	r.AdSeen = nil
	for _, mem := range r.Members {
		mem.Ready, mem.AdUntil = false, 0
	}
	r.say(0, "", info.Name+" started")
	return true
}

// auto runs an online table: it keeps the table in or out of the matchmaking
// pool and starts the game once enough players are present. Called after
// every change and on timer ticks.
func (r *RoomState) auto(now time.Time) {
	// A wait for an ad ends by itself. Cleared here for every kind of table: a
	// time left in the past would keep waking it.
	for _, m := range r.Members {
		if m.AdUntil != 0 && m.AdUntil <= now.UnixMilli() {
			m.AdUntil, r.changed = 0, true
		}
	}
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
	// A computer player left at a conversation table by an older server goes.
	if games.NoSolo[info.ID] {
		if n := len(r.Members); slices.IndexFunc(r.Members, func(m *Member) bool { return m.Bot }) >= 0 {
			r.Members = slices.DeleteFunc(r.Members, func(m *Member) bool { return m.Bot })
			r.changed = r.changed || len(r.Members) != n
		}
	}
	present, people, looking := 0, 0, 0
	for _, m := range r.Members {
		if m.Away == 0 {
			present++
			if !m.Bot {
				people++
				if !m.Bg {
					looking++
				}
			}
		}
	}
	// A table resting between games, or with nobody connected to it, is not
	// offered to newcomers: whoever is there may have walked away, and they are
	// better off somewhere lively. Nor is a conversation table nobody is looking
	// at: no computer fills it, so a newcomer would wait on someone who is not
	// there to answer.
	setOpen(!r.Solo && people > 0 && (looking > 0 || !games.NoSolo[info.ID]) && len(r.Members) < info.Max &&
		!(present >= info.Min && r.resting()))
	if present < info.Min {
		clear()
		// No computer player ever sits down to a conversation game: it takes
		// a person, and the app offers a lone player another game meanwhile.
		// Nor does one when the table has enough players and is only short
		// because someone is away for a moment. Their seat is kept: the table
		// waits for them to come back, or to be removed when they have been
		// gone too long.
		if games.NoSolo[info.ID] || len(r.Members) >= info.Min {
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
	if r.heldByAd(now) {
		clear() // the countdown starts once the ad is gone
		return
	}
	if r.StartAt == 0 {
		if r.resting() {
			return
		}
		wait := matchWait
		if r.game != nil {
			wait = rematchWait
			if r.allAsked() {
				wait = fullWait
			}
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
// step is what follows every change and every timer tick: countdowns start
// or stop, then the computer players move. When a computer player's move ends
// the game, the countdown to the next game has to start here as well, because
// a table with no countdown has nothing that wakes it.
func (r *RoomState) step(now time.Time) {
	r.auto(now)
	was := r.playing()
	r.bots(now)
	if was && !r.playing() {
		r.auto(now)
	}
}

func (r *RoomState) afterMove() {
	if r.game == nil || !r.game.Done() || r.Recorded {
		return
	}
	r.Recorded = true
	if r.Idle {
		// The game ran to its end on timers and computer players alone.
		// Rewards are for playing, so there is nothing to record.
		return
	}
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
	Level string          `json:"level"` // of the computer players, with "solo"
}

// handle applies one message from a member.
func (r *RoomState) handle(uid int64, name string, m inMsg) error {
	me := r.member(uid)
	if me == nil {
		return userErr("You are not at this table any more")
	}
	// Anything someone with a kept seat does shows they are really at the table.
	r.endWait(me)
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
		// Everyone here has asked: start now. (If a seat is empty, auto
		// clears this again and fills the seat first.)
		r.StartAt = time.Now().UnixMilli()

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
		if r.heldByAd(time.Now()) {
			return userErr("One moment. The next game can start shortly.")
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
		p := r.seat(uid)
		if p < 0 {
			return userErr("You are watching this game")
		}
		if err := r.game.Act(p, m.Data); err != nil {
			return userErr(err.Error())
		}
		r.Idle, r.changed = false, true
		r.afterMove()

	case "here":
		// The app sends this once a game, the first time the player touches
		// the board. Some games can be followed closely with no turn to take
		// (in Tambola every prize may go to someone else first), so a touch
		// counts as playing just as a turn does.
		if r.Idle && r.playing() && r.seat(uid) >= 0 {
			r.Idle, r.changed = false, true
		}

	case "ad":
		// The app says when a full-screen ad opens over this table and when it
		// closes. One wait per player per finished game, remembered even if
		// they leave and come back, so it cannot keep a table waiting.
		if !m.On {
			if me.AdUntil != 0 {
				me.AdUntil, r.changed = 0, true
			}
		} else if !slices.Contains(r.AdSeen, uid) && r.game != nil && r.game.Done() {
			me.AdUntil, r.AdSeen, r.changed = time.Now().Add(adHold).UnixMilli(), append(r.AdSeen, uid), true
		}

	case "voice":
		me.Voice, me.Muted, r.changed = m.On, m.On && m.Muted, true
	}
	return nil
}
