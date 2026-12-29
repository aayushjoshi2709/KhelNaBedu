package games

import (
	"encoding/json"
	"errors"
	"math/rand"
	"time"
)

// Game is one running match. The server owns all state: clients only send
// actions and render the public JSON view.
//
// A game must survive a JSON round trip, because rooms live in Redis and any
// server instance may handle the next action. Anything players must not see
// goes in a field tagged `json:"secret"`, which is stripped before sending.
type Game interface {
	Act(player int, raw json.RawMessage) error
	Tick(now time.Time) bool // advance timers; true if the state changed
	Wake() time.Time         // when Tick next has work to do; zero if never
	Done() bool
	Winners() []int
}

type Info struct {
	ID   string           `json:"id"`
	Name string           `json:"name"`
	Desc string           `json:"desc"`
	Min  int              `json:"min"`
	Max  int              `json:"max"`
	New  func(n int) Game `json:"-"`
	Zero func() Game      `json:"-"` // empty value to decode stored state into
}

var All = []Info{
	{"vibe", "Vibe Check", "Pick one of two, secretly. See how often you match.", 2, 2, newVibe, func() Game { return &Vibe{} }},
	{"talk", "Deep Talk", "Question cards that go from light to personal. Take turns.", 2, 4, newTalk, func() Game { return &Talk{} }},
	{"tod", "Truth or Dare", "Take turns. Dares you can do on a call.", 2, 8, newToD, func() Game { return &ToD{} }},
	{"ludo", "Quick Ludo", "Race two tokens home. Roll a 6 to get out.", 2, 4, newLudo, func() Game { return &Ludo{} }},
	{"snakes", "Snakes & Ladders", "Climb ladders, dodge snakes, reach 100.", 2, 4, newSnakes, func() Game { return &Snakes{} }},
	{"tambola", "Tambola", "Numbers are called live. Claim lines and the full house.", 2, 8, newTambola, func() Game { return &Tambola{} }},
	{"quiz", "Quiz Rush", "Six fast questions. Quicker answers score more.", 2, 8, newQuiz, func() Game { return &Quiz{} }},
	{"scramble", "Word Scramble", "First to unscramble the word takes the point.", 2, 8, newScramble, func() Game { return &Scramble{} }},
	{"tictactoe", "Tic-Tac-Toe", "Three in a row wins.", 2, 2, newTTT, func() Game { return &TTT{} }},
	{"connect4", "Connect Four", "Drop discs and line up four.", 2, 2, newConnect4, func() Game { return &Connect4{} }},
	{"reversi", "Reversi", "Trap and flip your opponent's discs.", 2, 2, newReversi, func() Game { return &Reversi{} }},
	{"dots", "Dots & Boxes", "Draw lines, close boxes, go again.", 2, 4, newDots, func() Game { return &Dots{} }},
	{"memory", "Memory Match", "Flip two cards and find the pairs.", 2, 4, newMemory, func() Game { return &Memory{} }},
	{"rps", "Rock Paper Scissors", "First to three wins.", 2, 2, newRPS, func() Game { return &RPS{} }},
}

// Load rebuilds a stored game.
func Load(id string, raw json.RawMessage) (Game, error) {
	info := ByID(id)
	if info == nil {
		return nil, errors.New("unknown game " + id)
	}
	g := info.Zero()
	return g, json.Unmarshal(raw, g)
}

// PublicView is the game as players may see it: everything but the secrets.
func PublicView(g Game) json.RawMessage {
	full, _ := json.Marshal(g)
	var fields map[string]json.RawMessage
	if json.Unmarshal(full, &fields) != nil {
		return full
	}
	if _, has := fields["secret"]; !has {
		return full
	}
	delete(fields, "secret")
	out, _ := json.Marshal(fields)
	return out
}

// NoSolo lists the conversation games: they are about getting to know a
// person, so they are not offered against the computer.
var NoSolo = map[string]bool{"vibe": true, "talk": true, "tod": true}

func ByID(id string) *Info {
	for i := range All {
		if All[i].ID == id {
			return &All[i]
		}
	}
	return nil
}

// Base holds what every game shares. Turn is -1 when everyone plays at once.
type Base struct {
	N    int    `json:"n"`
	Turn int    `json:"turn"`
	Over bool   `json:"over"`
	Win  []int  `json:"winners"`
	Msg  string `json:"msg"`
}

func newBase(n int) Base            { return Base{N: n, Win: []int{}} }
func (b *Base) Done() bool          { return b.Over }
func (b *Base) Winners() []int      { return b.Win }
func (b *Base) Tick(time.Time) bool { return false }
func (b *Base) Wake() time.Time     { return time.Time{} }
func (b *Base) next()               { b.Turn = (b.Turn + 1) % b.N }

func (b *Base) finish(winners ...int) {
	b.Over = true
	b.Win = append([]int{}, winners...)
}

func (b *Base) check(p int) error {
	if b.Over {
		return errors.New("The game is over")
	}
	if b.Turn >= 0 && p != b.Turn {
		return errors.New("Not your turn")
	}
	return nil
}

// top returns every player tied for the highest score, and nobody when no
// one scored: a game without a point has no winner.
func top(scores []int) []int {
	best, out := 0, []int{}
	for _, s := range scores {
		best = max(best, s)
	}
	if best == 0 {
		return out
	}
	for i, s := range scores {
		if s == best {
			out = append(out, i)
		}
	}
	return out
}

var errBad = errors.New("That move is not allowed")

// ---- Tic-Tac-Toe ----

type TTT struct {
	Base
	Board [9]int `json:"board"`
	Line  []int  `json:"line"`
}

func newTTT(n int) Game { return &TTT{Base: newBase(n), Line: []int{}} }

var tttLines = [8][3]int{{0, 1, 2}, {3, 4, 5}, {6, 7, 8}, {0, 3, 6}, {1, 4, 7}, {2, 5, 8}, {0, 4, 8}, {2, 4, 6}}

func (g *TTT) Act(p int, raw json.RawMessage) error {
	var a struct{ I int }
	if err := g.check(p); err != nil {
		return err
	}
	if json.Unmarshal(raw, &a) != nil || a.I < 0 || a.I > 8 || g.Board[a.I] != 0 {
		return errBad
	}
	g.Board[a.I] = p + 1
	for _, l := range tttLines {
		if g.Board[l[0]] == p+1 && g.Board[l[1]] == p+1 && g.Board[l[2]] == p+1 {
			g.Line = l[:]
			g.finish(p)
			return nil
		}
	}
	for _, v := range g.Board {
		if v == 0 {
			g.next()
			return nil
		}
	}
	g.finish() // draw
	return nil
}

// ---- Connect Four (6 rows x 7 columns, row 0 at the top) ----

type Connect4 struct {
	Base
	Board [42]int `json:"board"`
	Last  int     `json:"last"`
	Line  []int   `json:"line"` // the discs in a row that won, for the board to show
}

func newConnect4(n int) Game { return &Connect4{Base: newBase(n), Last: -1, Line: []int{}} }

func (g *Connect4) Act(p int, raw json.RawMessage) error {
	var a struct{ C int }
	if err := g.check(p); err != nil {
		return err
	}
	if json.Unmarshal(raw, &a) != nil || a.C < 0 || a.C > 6 || g.Board[a.C] != 0 {
		return errBad
	}
	row := 5
	for g.Board[row*7+a.C] != 0 {
		row--
	}
	g.Board[row*7+a.C], g.Last = p+1, row*7+a.C
	// One disc can finish two rows at once: all of them are kept.
	won := []int{}
	for _, d := range [4][2]int{{0, 1}, {1, 0}, {1, 1}, {1, -1}} {
		run := []int{}
		for _, sign := range [2]int{1, -1} {
			r, c := row+d[0]*sign, a.C+d[1]*sign
			for r >= 0 && r < 6 && c >= 0 && c < 7 && g.Board[r*7+c] == p+1 {
				run = append(run, r*7+c)
				r, c = r+d[0]*sign, c+d[1]*sign
			}
		}
		if len(run) >= 3 {
			won = append(won, run...)
		}
	}
	if len(won) > 0 {
		g.Line = append(won, g.Last)
		g.finish(p)
		return nil
	}
	for c := 0; c < 7; c++ {
		if g.Board[c] == 0 {
			g.next()
			return nil
		}
	}
	g.finish()
	return nil
}

// ---- Reversi ----

type Reversi struct {
	Base
	Board [64]int `json:"board"`
	Valid []int   `json:"valid"`
	Score [2]int  `json:"score"`
}

func newReversi(n int) Game {
	g := &Reversi{Base: newBase(n)}
	g.Board[27], g.Board[36] = 2, 2
	g.Board[28], g.Board[35] = 1, 1
	g.refresh()
	return g
}

// flips lists the discs that turn over if `me` plays at square i.
func (g *Reversi) flips(i, me int) []int {
	if g.Board[i] != 0 {
		return nil
	}
	var out []int
	for dr := -1; dr <= 1; dr++ {
		for dc := -1; dc <= 1; dc++ {
			if dr == 0 && dc == 0 {
				continue
			}
			var line []int
			r, c := i/8+dr, i%8+dc
			for r >= 0 && r < 8 && c >= 0 && c < 8 && g.Board[r*8+c] == 3-me {
				line = append(line, r*8+c)
				r, c = r+dr, c+dc
			}
			if len(line) > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && g.Board[r*8+c] == me {
				out = append(out, line...)
			}
		}
	}
	return out
}

func (g *Reversi) moves(me int) []int {
	out := []int{}
	for i := range g.Board {
		if len(g.flips(i, me)) > 0 {
			out = append(out, i)
		}
	}
	return out
}

func (g *Reversi) refresh() {
	g.Score = [2]int{}
	for _, v := range g.Board {
		if v > 0 {
			g.Score[v-1]++
		}
	}
	g.Valid = g.moves(g.Turn + 1)
}

func (g *Reversi) Act(p int, raw json.RawMessage) error {
	var a struct{ I int }
	if err := g.check(p); err != nil {
		return err
	}
	if json.Unmarshal(raw, &a) != nil || a.I < 0 || a.I > 63 {
		return errBad
	}
	f := g.flips(a.I, p+1)
	if len(f) == 0 {
		return errBad
	}
	g.Board[a.I] = p + 1
	for _, i := range f {
		g.Board[i] = p + 1
	}
	g.Msg = ""
	if len(g.moves(2-p)) > 0 {
		g.next()
	} else if len(g.moves(p+1)) > 0 {
		g.Msg = "No moves for the other side, play again"
	} else {
		g.refresh()
		g.finish(top(g.Score[:])...)
		if g.Score[0] == g.Score[1] {
			g.finish()
		}
		return nil
	}
	g.refresh()
	return nil
}

// ---- Dots & Boxes (4x4 boxes) ----

const dotsR, dotsC = 4, 4

type Dots struct {
	Base
	H      []int `json:"h"` // H[r*C+c]: line on top of box (r,c); r goes to R
	V      []int `json:"v"` // V[r*(C+1)+c]: line left of box (r,c); c goes to C
	Boxes  []int `json:"boxes"`
	Scores []int `json:"scores"`
}

func newDots(n int) Game {
	return &Dots{Base: newBase(n), H: make([]int, (dotsR+1)*dotsC), V: make([]int, dotsR*(dotsC+1)),
		Boxes: make([]int, dotsR*dotsC), Scores: make([]int, n)}
}

func (g *Dots) Act(p int, raw json.RawMessage) error {
	var a struct {
		K string
		I int
	}
	if err := g.check(p); err != nil {
		return err
	}
	if json.Unmarshal(raw, &a) != nil {
		return errBad
	}
	lines := g.H
	if a.K == "v" {
		lines = g.V
	} else if a.K != "h" {
		return errBad
	}
	if a.I < 0 || a.I >= len(lines) || lines[a.I] != 0 {
		return errBad
	}
	lines[a.I] = p + 1
	closed, filled := false, 0
	for r := 0; r < dotsR; r++ {
		for c := 0; c < dotsC; c++ {
			b := r*dotsC + c
			if g.Boxes[b] == 0 && g.H[b] != 0 && g.H[b+dotsC] != 0 &&
				g.V[r*(dotsC+1)+c] != 0 && g.V[r*(dotsC+1)+c+1] != 0 {
				g.Boxes[b] = p + 1
				g.Scores[p]++
				closed = true
			}
			if g.Boxes[b] != 0 {
				filled++
			}
		}
	}
	if filled == dotsR*dotsC {
		g.finish(top(g.Scores)...)
	} else if !closed {
		g.next()
	}
	return nil
}

// ---- Memory Match (8 pairs) ----

type Memory struct {
	Base
	Show   []int `json:"show"` // -1 while face down
	Scores []int `json:"scores"`
	S      struct {
		Cards  []int
		Open   []int
		HideAt time.Time
		Found  int
	} `json:"secret"`
}

func newMemory(n int) Game {
	g := &Memory{Base: newBase(n), Show: make([]int, 16), Scores: make([]int, n)}
	g.S.Cards = make([]int, 16)
	for i := range g.S.Cards {
		g.S.Cards[i], g.Show[i] = i/2, -1
	}
	rand.Shuffle(16, func(i, j int) { g.S.Cards[i], g.S.Cards[j] = g.S.Cards[j], g.S.Cards[i] })
	return g
}

func (g *Memory) Wake() time.Time { return g.S.HideAt }

func (g *Memory) Act(p int, raw json.RawMessage) error {
	var a struct{ I int }
	if err := g.check(p); err != nil {
		return err
	}
	if !g.S.HideAt.IsZero() {
		return errors.New("Wait for the cards to flip back")
	}
	if json.Unmarshal(raw, &a) != nil || a.I < 0 || a.I > 15 || g.Show[a.I] != -1 {
		return errBad
	}
	g.Show[a.I] = g.S.Cards[a.I]
	g.S.Open = append(g.S.Open, a.I)
	if len(g.S.Open) < 2 {
		return nil
	}
	if g.S.Cards[g.S.Open[0]] == g.S.Cards[g.S.Open[1]] {
		g.Scores[p]++
		g.S.Found++
		g.S.Open = nil
		if g.S.Found == 8 {
			g.finish(top(g.Scores)...)
		}
		return nil
	}
	g.S.HideAt = time.Now().Add(1200 * time.Millisecond)
	return nil
}

func (g *Memory) Tick(now time.Time) bool {
	if g.S.HideAt.IsZero() || now.Before(g.S.HideAt) {
		return false
	}
	for _, i := range g.S.Open {
		g.Show[i] = -1
	}
	g.S.Open, g.S.HideAt = nil, time.Time{}
	g.next()
	return true
}

// ---- Rock Paper Scissors (first to three) ----

type RPS struct {
	Base
	Scores []int  `json:"scores"`
	Picked []bool `json:"picked"`
	Reveal bool   `json:"reveal"`
	Moves  []int  `json:"moves"` // shown only during the reveal
	Round  int    `json:"round"`
	S      struct {
		Moves   [2]int
		ShowEnd time.Time
	} `json:"secret"`
}

func newRPS(n int) Game {
	g := &RPS{Base: newBase(n), Scores: make([]int, 2), Round: 1}
	g.Turn = -1
	g.reset()
	return g
}

func (g *RPS) reset() {
	g.S.Moves, g.S.ShowEnd = [2]int{-1, -1}, time.Time{}
	g.Picked, g.Moves, g.Reveal = []bool{false, false}, []int{}, false
}

func (g *RPS) Wake() time.Time { return g.S.ShowEnd }

func (g *RPS) Act(p int, raw json.RawMessage) error {
	var a struct{ M int }
	if err := g.check(p); err != nil {
		return err
	}
	if g.Reveal || g.Picked[p] || json.Unmarshal(raw, &a) != nil || a.M < 0 || a.M > 2 {
		return errBad
	}
	g.S.Moves[p], g.Picked[p] = a.M, true
	if !g.Picked[0] || !g.Picked[1] {
		return nil
	}
	g.Reveal, g.Moves = true, []int{g.S.Moves[0], g.S.Moves[1]}
	switch (g.S.Moves[0] - g.S.Moves[1] + 3) % 3 {
	case 1:
		g.Scores[0]++
		g.Msg = "p0"
	case 2:
		g.Scores[1]++
		g.Msg = "p1"
	default:
		g.Msg = "tie"
	}
	g.S.ShowEnd = time.Now().Add(2 * time.Second)
	return nil
}

func (g *RPS) Tick(now time.Time) bool {
	if !g.Reveal || now.Before(g.S.ShowEnd) {
		return false
	}
	for p, s := range g.Scores {
		if s == 3 {
			g.finish(p)
			return true
		}
	}
	g.Round++
	g.Msg = ""
	g.reset()
	return true
}

// ---- Snakes & Ladders ----

var snakeJumps = map[int]int{
	4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92, // ladders
	27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 99: 41, // snakes
}

type Snakes struct {
	Base
	Pos   []int       `json:"pos"`
	Dice  int         `json:"dice"`
	Jumps map[int]int `json:"jumps"`
}

func newSnakes(n int) Game {
	return &Snakes{Base: newBase(n), Pos: make([]int, n), Jumps: snakeJumps}
}

func (g *Snakes) Act(p int, _ json.RawMessage) error {
	if err := g.check(p); err != nil {
		return err
	}
	g.Dice = 1 + rand.Intn(6)
	g.Msg = ""
	if to := g.Pos[p] + g.Dice; to <= 100 {
		g.Pos[p] = to
		if j, ok := snakeJumps[to]; ok {
			g.Pos[p] = j
			g.Msg = "ladder"
			if j < to {
				g.Msg = "snake"
			}
		}
	} else {
		g.Msg = "over"
	}
	if g.Pos[p] == 100 {
		g.finish(p)
	} else if g.Dice != 6 {
		g.next()
	}
	return nil
}

// ---- Quick Ludo (two tokens each) ----
//
// A token's progress is -1 in the yard, 0..50 on the shared 52-square track
// (counted from its own start), 51..55 in its home column and 56 when home.

const ludoTokens, ludoHome = 2, 56

var ludoSafe = map[int]bool{0: true, 8: true, 13: true, 21: true, 26: true, 34: true, 39: true, 47: true}

type Ludo struct {
	Base
	Tok     [][]int `json:"tok"`
	Seats   []int   `json:"seats"` // board corner (0-3) of each player
	Dice    int     `json:"dice"`
	Phase   string  `json:"phase"` // "roll" or "move"
	Movable []int   `json:"movable"`
}

func newLudo(n int) Game {
	g := &Ludo{Base: newBase(n), Phase: "roll", Movable: []int{}, Seats: []int{0, 1, 2, 3}[:n]}
	if n == 2 {
		g.Seats = []int{0, 2} // opposite corners
	}
	for i := 0; i < n; i++ {
		g.Tok = append(g.Tok, []int{-1, -1})
	}
	return g
}

func (g *Ludo) square(p, prog int) int { return (g.Seats[p]*13 + prog) % 52 }

func (g *Ludo) Act(p int, raw json.RawMessage) error {
	var a struct {
		Roll bool
		Tok  *int
	}
	if err := g.check(p); err != nil {
		return err
	}
	if json.Unmarshal(raw, &a) != nil {
		return errBad
	}
	if g.Phase == "roll" {
		if !a.Roll {
			return errors.New("Roll the dice first")
		}
		g.Dice, g.Msg, g.Movable = 1+rand.Intn(6), "", []int{}
		for t, prog := range g.Tok[p] {
			if (prog == -1 && g.Dice == 6) || (prog >= 0 && prog+g.Dice <= ludoHome) {
				g.Movable = append(g.Movable, t)
			}
		}
		switch len(g.Movable) {
		case 0:
			g.Msg = "nomove"
			g.next()
		case 1:
			g.move(p, g.Movable[0])
		default:
			g.Phase = "move"
		}
		return nil
	}
	if a.Tok == nil {
		return errors.New("Pick a token to move")
	}
	for _, t := range g.Movable {
		if t == *a.Tok {
			g.move(p, t)
			return nil
		}
	}
	return errBad
}

func (g *Ludo) move(p, t int) {
	again := g.Dice == 6
	if g.Tok[p][t] == -1 {
		g.Tok[p][t] = 0
	} else {
		g.Tok[p][t] += g.Dice
	}
	prog := g.Tok[p][t]
	g.Phase, g.Movable = "roll", []int{}
	if prog == ludoHome {
		again = true
		g.Msg = "home"
		done := true
		for _, v := range g.Tok[p] {
			done = done && v == ludoHome
		}
		if done {
			g.finish(p)
			return
		}
	} else if prog <= 50 && !ludoSafe[g.square(p, prog)] {
		for q := range g.Tok {
			for i, v := range g.Tok[q] {
				if q != p && v >= 0 && v <= 50 && g.square(q, v) == g.square(p, prog) {
					g.Tok[q][i] = -1
					again = true
					g.Msg = "capture"
				}
			}
		}
	}
	if !again {
		g.next()
	}
}
