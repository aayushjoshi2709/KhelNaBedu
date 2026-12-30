package games

// How well the computer plays at each level is tested where the rules are
// written (app/test). The server runs them in an interpreter many times slower
// than a phone's engine, so what a hard move costs is checked here.

import (
	"encoding/json"
	mrand "math/rand/v2"
	"os"
	"testing"
	"time"
)

// The longest a computer player may think over a hard move. A shared build
// machine is slower and busier than any server, so there it gets three times as
// long rather than fail a deploy by chance.
var hardLimit = func() time.Duration {
	if os.Getenv("CI") != "" {
		return 450 * time.Millisecond
	}
	return 150 * time.Millisecond
}()

// raceDetector is set when the tests are built with -race, which slows the
// interpreter twentyfold: what a move takes then says nothing.
var raceDetector bool

func skipIfSlowedDown(t *testing.T) {
	if raceDetector {
		t.Skip("timed without the race detector")
	}
}

// quickest runs think, and again if it was slow, so that a busy machine does not
// fail the test. It reports the quickest of the runs.
func quickest(think func()) (took time.Duration) {
	for try := 0; try < 3 && (try == 0 || took >= hardLimit); try++ {
		start := time.Now()
		think()
		if d := time.Since(start); try == 0 || d < took {
			took = d
		}
	}
	return took
}

// Every game the computer plays, from every position of a few games: one played
// hard and the others mostly at easy, to reach all sorts of boards.
func TestHardMovesAreQuick(t *testing.T) {
	skipIfSlowedDown(t)
	for _, info := range All {
		if NoSolo[info.ID] {
			continue
		}
		t.Run(info.ID, func(t *testing.T) {
			var worst time.Duration
			n := info.Min
			for game := range 3 {
				g := info.New(n)
				now := time.Now()
				for step := 0; !g.Done(); step++ {
					if step > 20_000 {
						t.Fatal("never finished")
					}
					now = now.Add(time.Second)
					g.Tick(now)
					turn := g.(interface{ OnTurn() int }).OnTurn()
					for p := range n {
						if g.Done() || (turn >= 0 && p != turn) {
							continue
						}
						var moves []string
						worst = max(worst, quickest(func() { moves = BotMoves(g, p, "hard") }))
						if game > 0 && mrand.IntN(4) > 0 {
							moves = BotMoves(g, p, "easy")
						}
						for i, mv := range moves {
							err := g.Act(p, json.RawMessage(mv))
							if err == nil {
								break
							}
							// Best first means a move that is allowed, except while
							// Memory's cards are still turning back.
							if i == 0 && turn >= 0 && info.ID != "memory" {
								t.Fatalf("the first move offered, %s, was refused: %v", mv, err)
							}
						}
					}
				}
			}
			t.Logf("slowest hard move: %v", worst)
			if worst >= hardLimit {
				t.Errorf("a hard move took %v, want under %v", worst, hardLimit)
			}
		})
	}
}

// Tic-Tac-Toe is worked out to the end and remembered, so the dearest move is
// the first one an interpreter is ever asked for.
func TestFirstHardMoveIsQuick(t *testing.T) {
	skipIfSlowedDown(t)
	state := string(ByID("tictactoe").New(2).(*match).state)
	var took time.Duration
	for try := 0; try < 3 && (try == 0 || took >= hardLimit); try++ {
		e := newEngine() // one that has worked nothing out yet
		start := time.Now()
		if _, err := e.bot("tictactoe", state, 0, "hard"); err != nil {
			t.Fatal(err)
		}
		took = time.Since(start)
	}
	if took >= hardLimit {
		t.Errorf("the first hard move took %v, want under %v", took, hardLimit)
	}
}

// The level reaches the rules: with X in two opposite corners and O in the
// middle only an edge holds the draw, and the hard computer always plays one.
func TestHardLevelReachesTheRules(t *testing.T) {
	g, err := Load("tictactoe", json.RawMessage(`{"n":2,"turn":1,"over":false,"winners":[],"msg":"","board":[1,0,0,0,2,0,0,0,1],"line":[]}`))
	if err != nil {
		t.Fatal(err)
	}
	for range 30 {
		moves := BotMoves(g, 1, "hard")
		var first struct{ I int }
		if len(moves) == 0 || json.Unmarshal([]byte(moves[0]), &first) != nil || first.I%2 == 0 {
			t.Fatalf("hard offered %v", moves)
		}
	}
	for asked, want := range map[string]string{"easy": "easy", "medium": "medium", "hard": "hard", "": "medium", "Hard": "medium", "impossible": "medium"} {
		if got := Level(asked); got != want {
			t.Errorf("Level(%q) = %q, want %q", asked, got, want)
		}
	}
}
