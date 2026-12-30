package games

// The rules themselves are tested where they are written (app/test). These
// check that the server runs them as it should.

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"
)

// playOut has computer players finish a game, as at a table.
func playOut(t *testing.T, g Game, n int) {
	t.Helper()
	now := time.Now()
	for step := 0; !g.Done(); step++ {
		if step > 20_000 {
			t.Fatal("never finished")
		}
		now = now.Add(time.Second)
		g.Tick(now)
		turn := g.(interface{ OnTurn() int }).OnTurn()
		for p := range n {
			if turn >= 0 && p != turn {
				continue
			}
			for _, mv := range BotMoves(g, p, "medium") {
				if g.Act(p, json.RawMessage(mv)) == nil {
					break
				}
			}
		}
	}
}

func TestEveryGameStartsAndFinishes(t *testing.T) {
	if len(All) != 14 || len(NoSolo) != 3 || !NoSolo["vibe"] || NoSolo["ludo"] {
		t.Fatalf("catalogue: %d games, no solo %v", len(All), NoSolo)
	}
	for _, info := range All {
		for _, n := range []int{info.Min, info.Max} {
			playOut(t, info.New(n), n)
		}
	}
}

// Tables are moved by many goroutines at once, each on its own interpreter.
func TestGamesAtOnce(t *testing.T) {
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			for _, id := range []string{"tictactoe", "ludo", "memory"} {
				playOut(t, ByID(id).New(2), 2)
			}
		})
	}
	wg.Wait()
}

func TestRefusedMovesSayWhy(t *testing.T) {
	g := ByID("tictactoe").New(2)
	for payload, want := range map[string]string{`{"i":0}`: "Not your turn", ``: "Not your turn"} {
		if err := g.Act(1, json.RawMessage(payload)); err == nil || err.Error() != want {
			t.Fatalf("%q: %v", payload, err)
		}
	}
	long := `{"i":4,"x":"` + strings.Repeat("a", maxMove) + `"}` // a good move, padded
	for _, payload := range []string{`{"i":99}`, `null`, `[1]`, `not json`, ``, long} {
		if err := g.Act(0, json.RawMessage(payload)); err == nil || err.Error() != "That move is not allowed" {
			t.Fatalf("%q: %v", payload, err)
		}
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

func TestTimersRunAfterReload(t *testing.T) {
	g := ByID("rps").New(2)
	if !g.Wake().IsZero() {
		t.Fatal("nothing is due before both have picked")
	}
	for p := range 2 {
		if err := g.Act(p, json.RawMessage(`{"m":1}`)); err != nil {
			t.Fatal(err)
		}
	}
	raw, _ := json.Marshal(g)
	loaded, err := Load("rps", raw)
	if err != nil {
		t.Fatal(err)
	}
	if loaded.Tick(time.Now()) {
		t.Fatal("the picks went away too soon")
	}
	if at := loaded.Wake(); at.IsZero() || !loaded.Tick(at) {
		t.Fatalf("nothing happened at %v", at)
	}
}

// Games saved by the server before the rules moved hold their times as text.
func TestGameSavedBeforeTheMoveStillPlays(t *testing.T) {
	old := `{"n":2,"turn":0,"over":false,"winners":[],"msg":"","show":[-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1],` +
		`"scores":[0,0],"secret":{"Cards":[0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7],"Open":null,"HideAt":"0001-01-01T00:00:00Z","Found":0}}`
	g, err := Load("memory", json.RawMessage(old))
	if err != nil {
		t.Fatal(err)
	}
	if !g.Wake().IsZero() {
		t.Fatalf("wakes at %v", g.Wake())
	}
	for _, i := range []string{`{"i":0}`, `{"i":1}`} {
		if err := g.Act(0, json.RawMessage(i)); err != nil {
			t.Fatal(err)
		}
	}
	// A quiz waiting on its clock, saved with a time in another zone.
	end := time.Now().Add(time.Hour).In(time.FixedZone("IST", 5*3600+1800))
	quiz := fmt.Sprintf(`{"n":2,"turn":-1,"over":false,"winners":[],"msg":"","secret":{"End":%q}}`, end.Format(time.RFC3339Nano))
	q, err := Load("quiz", json.RawMessage(quiz))
	if err != nil {
		t.Fatal(err)
	}
	if d := q.Wake().Sub(end); d > time.Millisecond || d < -time.Millisecond {
		t.Fatalf("wakes %v away from %v", d, end)
	}
}

// rules.gen.js is made from the app's rules: fail here when they have changed
// since it was made.
func TestRulesAreUpToDate(t *testing.T) {
	dir := filepath.Join("..", "..", "..", "app", "src", "rules")
	files, err := filepath.Glob(filepath.Join(dir, "*.ts"))
	if err != nil || len(files) == 0 {
		t.Skip("the app's sources are not here")
	}
	sort.Strings(files)
	hash := sha256.New()
	for _, path := range files {
		code, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		fmt.Fprintf(hash, "%s\n%s", filepath.Base(path), code)
	}
	want := fmt.Sprintf("// sources: sha256:%x", hash.Sum(nil))
	if !strings.Contains(rulesJS, want) {
		t.Fatal("the app's rules have changed: run `npm run rules` in app/")
	}
}
