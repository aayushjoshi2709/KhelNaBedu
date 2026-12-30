package realtime

import (
	"encoding/json"
	"testing"
	"time"

	"gameroom/server/internal/games"
)

// computerAnswer is the square the computer takes as O, with X in two opposite
// corners and O in the middle. Only an edge (an odd square) holds the draw: the
// hard computer always finds one, medium takes a corner as often as not.
func computerAnswer(t *testing.T, r *RoomState) int {
	t.Helper()
	g, err := games.Load("tictactoe", json.RawMessage(`{"n":2,"turn":1,"over":false,"winners":[],"msg":"","board":[1,0,0,0,2,0,0,0,1],"line":[]}`))
	if err != nil {
		t.Fatal(err)
	}
	r.game, r.BotAt = g, 1 // its move is due
	r.bots(time.Now())
	raw, _ := json.Marshal(r.game)
	var state struct{ Board []int }
	json.Unmarshal(raw, &state)
	for i, v := range state.Board {
		if v == 2 && i != 4 {
			return i
		}
	}
	t.Fatalf("the computer did not move: %s", raw)
	return 0
}

// The level a table was opened with is how its computer player moves, from one
// game to the next and through storage, and the player is told it. A table with
// none, as online where a computer player only fills a seat, is medium.
func TestTableComputerLevel(t *testing.T) {
	for _, table := range []struct {
		set, told string
		solo      bool
	}{{"hard", "hard", true}, {"easy", "easy", true}, {"", "medium", false}} {
		r := &RoomState{ID: "LVL01", GameID: "tictactoe", Auto: true, Solo: table.solo, Level: table.set, Members: []*Member{}, Chat: []ChatMsg{}}
		if err := r.join(1, "asha", "i1", "c1"); err != nil {
			t.Fatal(err)
		}
		r.addBot()
		corners := 0
		for range 40 {
			if !r.begin(games.ByID("tictactoe")) {
				t.Fatal("the game did not begin")
			}
			r = reload(t, r)
			if computerAnswer(t, r)%2 == 0 {
				corners++
			}
		}
		if table.set == "hard" && corners != 0 {
			t.Errorf("hard played a corner %d times in 40", corners)
		}
		if table.set != "hard" && corners == 0 {
			t.Errorf("%q played as well as hard 40 times in 40", table.set)
		}
		var sent struct{ Room struct{ Level string } }
		if err := json.Unmarshal(r.snapshot(), &sent); err != nil || sent.Room.Level != table.told {
			t.Errorf("a table with level %q says %q (%v), want %q", table.set, sent.Room.Level, err, table.told)
		}
	}
}
