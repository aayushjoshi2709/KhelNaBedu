package games

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"slices"
	"testing"
	"time"
)

func act(t *testing.T, g Game, p int, payload string) {
	t.Helper()
	if err := g.Act(p, json.RawMessage(payload)); err != nil {
		t.Fatalf("player %d %s: %v", p, payload, err)
	}
}

func TestTicTacToeWin(t *testing.T) {
	g := newTTT(2)
	for _, m := range []struct{ p, i int }{{0, 0}, {1, 3}, {0, 1}, {1, 4}, {0, 2}} {
		act(t, g, m.p, fmt.Sprintf(`{"i":%d}`, m.i))
	}
	if !g.Done() || len(g.Winners()) != 1 || g.Winners()[0] != 0 {
		t.Fatalf("want player 0 to win, got done=%v winners=%v", g.Done(), g.Winners())
	}
	if g.Act(1, json.RawMessage(`{"i":8}`)) == nil {
		t.Fatal("move accepted after the game ended")
	}
}

func TestTurnOrderEnforced(t *testing.T) {
	g := newTTT(2)
	if g.Act(1, json.RawMessage(`{"i":0}`)) == nil {
		t.Fatal("player 1 moved out of turn")
	}
}

func TestConnect4VerticalWin(t *testing.T) {
	g := newConnect4(2)
	for i := 0; i < 3; i++ {
		act(t, g, 0, `{"c":0}`)
		act(t, g, 1, `{"c":1}`)
	}
	act(t, g, 0, `{"c":0}`)
	if !g.Done() || g.Winners()[0] != 0 {
		t.Fatalf("want player 0 to win, got %v", g.Winners())
	}
	// The four discs that won are named for the board to show.
	if got := g.(*Connect4).Line; !slices.Equal(sorted(got), []int{14, 21, 28, 35}) {
		t.Fatalf("winning line %v", got)
	}
}

// One disc that finishes two rows names every disc of both.
func TestConnect4TwoRowsAtOnce(t *testing.T) {
	g := newConnect4(2).(*Connect4)
	// Player 0 holds three of the third row up and three of column 3, so a
	// disc dropped there completes both.
	for _, i := range []int{14, 15, 16, 24, 31, 38} {
		g.Board[i] = 1
	}
	for _, i := range []int{21, 22, 23, 28, 29, 30, 35, 36, 37} {
		g.Board[i] = 2
	}
	act(t, g, 0, `{"c":3}`)
	if !g.Done() || !slices.Equal(sorted(g.Line), []int{14, 15, 16, 17, 24, 31, 38}) {
		t.Fatalf("done=%v line %v", g.Done(), g.Line)
	}
}

// A game in which nobody scores has no winner.
func TestNoWinnerWithoutAPoint(t *testing.T) {
	if w := top([]int{0, 0}); len(w) != 0 {
		t.Fatalf("winners at zero: %v", w)
	}
	if w := top([]int{0, 3, 3}); !slices.Equal(w, []int{1, 2}) {
		t.Fatalf("want a shared win, got %v", w)
	}
}

func sorted(a []int) []int {
	out := slices.Clone(a)
	slices.Sort(out)
	return out
}

func TestReversiOpening(t *testing.T) {
	g := newReversi(2).(*Reversi)
	if len(g.Valid) != 4 {
		t.Fatalf("want 4 opening moves, got %v", g.Valid)
	}
	act(t, g, 0, fmt.Sprintf(`{"i":%d}`, g.Valid[0]))
	if g.Score != [2]int{4, 1} || g.Turn != 1 {
		t.Fatalf("after first move score=%v turn=%d", g.Score, g.Turn)
	}
}

func TestDotsClosingABoxGivesAnotherTurn(t *testing.T) {
	g := newDots(2).(*Dots)
	act(t, g, 0, `{"k":"h","i":0}`)
	act(t, g, 1, `{"k":"h","i":4}`)
	act(t, g, 0, `{"k":"v","i":0}`)
	act(t, g, 1, `{"k":"v","i":1}`) // closes box 0
	if g.Boxes[0] != 2 || g.Scores[1] != 1 || g.Turn != 1 {
		t.Fatalf("boxes=%v scores=%v turn=%d", g.Boxes, g.Scores, g.Turn)
	}
}

func TestMemoryMismatchFlipsBack(t *testing.T) {
	g := newMemory(2).(*Memory)
	a, b := 0, 1
	for g.S.Cards[b] == g.S.Cards[a] {
		b++
	}
	act(t, g, 0, fmt.Sprintf(`{"i":%d}`, a))
	act(t, g, 0, fmt.Sprintf(`{"i":%d}`, b))
	if g.Tick(time.Now()) {
		t.Fatal("cards flipped back too early")
	}
	if !g.Tick(time.Now().Add(2*time.Second)) || g.Show[a] != -1 || g.Turn != 1 {
		t.Fatalf("show=%v turn=%d", g.Show, g.Turn)
	}
}

func TestLudoCaptureSendsTokenHome(t *testing.T) {
	g := newLudo(2).(*Ludo)
	g.Tok[0][0], g.Tok[1][0] = 5, 30 // player 1 sits on square (26+30)%52 = 4
	g.Tok[0][0], g.Dice = 3, 1
	g.move(0, 0) // lands on square 4
	if g.Tok[1][0] != -1 || g.Turn != 0 {
		t.Fatalf("tokens=%v turn=%d", g.Tok, g.Turn)
	}
}

func TestLudoSafeSquareBlocksCapture(t *testing.T) {
	g := newLudo(2).(*Ludo)
	g.Tok[1][0] = 34 // square (26+34)%52 = 8, a safe star
	g.Tok[0][0], g.Dice = 7, 1
	g.move(0, 0)
	if g.Tok[1][0] != 34 {
		t.Fatalf("token on a safe square was captured: %v", g.Tok)
	}
}

// Every turn-based game must reach an end under random legal play.
func TestRandomPlayFinishes(t *testing.T) {
	moves := map[string]func(g Game, p int) []string{
		"ludo": func(g Game, p int) []string {
			l := g.(*Ludo)
			if l.Phase == "roll" {
				return []string{`{"roll":true}`}
			}
			return []string{fmt.Sprintf(`{"tok":%d}`, l.Movable[0])}
		},
		"snakes":    func(Game, int) []string { return []string{`{}`} },
		"tictactoe": func(Game, int) []string { return indexed("i", 9) },
		"connect4":  func(Game, int) []string { return indexed("c", 7) },
		"reversi":   func(Game, int) []string { return indexed("i", 64) },
		// Always flipping the same two cards would loop forever, so pick at random.
		"memory": func(Game, int) []string {
			all := indexed("i", 16)
			rand.Shuffle(len(all), func(i, j int) { all[i], all[j] = all[j], all[i] })
			return all
		},
		"dots": func(Game, int) []string {
			out := []string{}
			for i := 0; i < 20; i++ {
				out = append(out, fmt.Sprintf(`{"k":"h","i":%d}`, i), fmt.Sprintf(`{"k":"v","i":%d}`, i))
			}
			return out
		},
	}
	for id, options := range moves {
		info := ByID(id)
		for n := info.Min; n <= info.Max; n++ {
			g := info.New(n)
			turn := func() int { return int(mustField(t, g, "turn")) }
			now := time.Now()
			for step := 0; !g.Done(); step++ {
				if step > 200000 {
					t.Fatalf("%s with %d players never finished", id, n)
				}
				now = now.Add(2 * time.Second)
				g.Tick(now)
				for _, m := range options(g, turn()) {
					if g.Act(turn(), json.RawMessage(m)) == nil {
						break
					}
				}
			}
		}
	}
}

func indexed(key string, n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = fmt.Sprintf(`{"%s":%d}`, key, i)
	}
	return out
}

func mustField(t *testing.T, g Game, name string) float64 {
	t.Helper()
	b, err := json.Marshal(g)
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	json.Unmarshal(b, &m)
	return m[name].(float64)
}

func TestQuizScoresAndEnds(t *testing.T) {
	g := newQuiz(2).(*Quiz)
	act(t, g, 0, fmt.Sprintf(`{"a":%d}`, g.S.Correct))
	if g.Reveal || g.Correct != -1 {
		t.Fatal("answer revealed before everyone answered")
	}
	act(t, g, 1, fmt.Sprintf(`{"a":%d}`, (g.S.Correct+1)%4))
	if !g.Reveal || g.Scores[0] < 10 || g.Scores[1] != 0 {
		t.Fatalf("reveal=%v scores=%v", g.Reveal, g.Scores)
	}
	now := time.Now()
	for i := 0; i < 100 && !g.Done(); i++ {
		now = now.Add(20 * time.Second)
		g.S.End = now.Add(-time.Second)
		g.Tick(now)
	}
	if !g.Done() || g.Winners()[0] != 0 {
		t.Fatalf("done=%v winners=%v", g.Done(), g.Winners())
	}
}

func TestScrambleFirstCorrectGuessWins(t *testing.T) {
	g := newScramble(3).(*Scramble)
	if g.Letters == g.S.Word {
		t.Fatal("word was not scrambled")
	}
	if g.Act(1, json.RawMessage(`{"w":"zzzz"}`)) == nil {
		t.Fatal("wrong guess accepted")
	}
	act(t, g, 2, fmt.Sprintf(`{"w":" %s "}`, g.S.Word))
	if g.Scores[2] != 1 || !g.Reveal || g.Answer != g.S.Word {
		t.Fatalf("scores=%v reveal=%v", g.Scores, g.Reveal)
	}
}

func TestTambolaClaims(t *testing.T) {
	g := newTambola(2).(*Tambola)
	if g.Act(0, json.RawMessage(`{"claim":"top"}`)) == nil {
		t.Fatal("claim accepted with nothing called")
	}
	g.Called = append(g.Called, g.Tickets[0][:5]...)
	act(t, g, 0, `{"claim":"top"}`)
	act(t, g, 0, `{"claim":"early5"}`)
	if g.Scores[0] != 25 || g.Claims["top"] != 0 {
		t.Fatalf("scores=%v claims=%v", g.Scores, g.Claims)
	}
	now := time.Now()
	for i := 0; i < 200 && !g.Done(); i++ {
		now = now.Add(tambolaGap)
		g.Tick(now)
	}
	if !g.Done() || len(g.S.Bag) != 0 {
		t.Fatalf("done=%v called=%d", g.Done(), len(g.Called))
	}
}

func TestRPSFirstToThree(t *testing.T) {
	g := newRPS(2).(*RPS)
	now := time.Now()
	for round := 0; round < 3; round++ {
		act(t, g, 0, `{"m":0}`) // rock
		act(t, g, 1, `{"m":2}`) // scissors
		now = now.Add(time.Minute)
		g.S.ShowEnd = now.Add(-time.Second)
		g.Tick(now)
	}
	if !g.Done() || g.Winners()[0] != 0 {
		t.Fatalf("done=%v scores=%v", g.Done(), g.Scores)
	}
}

// Rooms are stored in Redis between actions, so every game must come back
// from JSON able to keep playing, and must not leak its secrets to players.
func TestGamesSurviveStorageAndHideSecrets(t *testing.T) {
	for _, info := range All {
		g := info.New(info.Min)
		full, _ := json.Marshal(g)
		back, err := Load(info.ID, full)
		if err != nil {
			t.Fatalf("%s: %v", info.ID, err)
		}
		again, _ := json.Marshal(back)
		if string(full) != string(again) {
			t.Fatalf("%s changed in storage:\n%s\n%s", info.ID, full, again)
		}
		var view map[string]json.RawMessage
		json.Unmarshal(PublicView(g), &view)
		if _, leaked := view["secret"]; leaked {
			t.Fatalf("%s sends its secrets to players", info.ID)
		}
		if _, ok := view["turn"]; !ok {
			t.Fatalf("%s view lost its public fields: %s", info.ID, PublicView(g))
		}
	}
}

func TestMemoryKeepsPlayingAfterReload(t *testing.T) {
	g := newMemory(2).(*Memory)
	act(t, g, 0, `{"i":0}`)
	raw, _ := json.Marshal(g)
	loaded, _ := Load("memory", raw)
	m := loaded.(*Memory)
	pair := -1
	for i := 1; i < 16; i++ {
		if m.S.Cards[i] == m.S.Cards[0] {
			pair = i
		}
	}
	act(t, m, 0, fmt.Sprintf(`{"i":%d}`, pair))
	if m.Scores[0] != 1 || m.Turn != 0 {
		t.Fatalf("scores=%v turn=%d", m.Scores, m.Turn)
	}
}
