package realtime

import (
	"encoding/json"
	"gameroom/server/internal/games"
	"testing"
	"time"
)

// A lone player at an online table gets a bot, and every game can then be
// played to the end. The human seat plays random legal moves too.
func TestBotsFillAndFinishEveryGame(t *testing.T) {
	for _, info := range games.All {
		r := &RoomState{ID: "BOT01", GameID: info.ID, Auto: true, Open: true, Members: []*Member{}, Chat: []ChatMsg{}}
		now := time.Now()
		if err := r.join(1, "asha", "i1", "c1"); err != nil {
			t.Fatal(err)
		}
		started, finished := false, false
		for step := 0; step < 40000 && !finished; step++ {
			now = now.Add(400 * time.Millisecond)
			r.tick(now)
			r.auto(now)
			r.bots(now)
			if !r.playing() {
				finished = started && r.game != nil && r.game.Done()
				continue
			}
			started = true
			for _, mv := range games.BotMoves(r.game, 0) { // the human, seat 0
				if r.game.Act(0, json.RawMessage(mv)) == nil {
					r.afterMove()
					break
				}
			}
		}
		if !started {
			t.Fatalf("%s: no bot joined, the game never started", info.ID)
		}
		if !finished {
			t.Fatalf("%s: game against a bot never finished", info.ID)
		}
		bots := 0
		for _, m := range r.Members {
			if m.Bot {
				bots++
			}
		}
		if bots != info.Min-1 {
			t.Fatalf("%s: want %d bots, got %d", info.ID, info.Min-1, bots)
		}
		if r.result == nil || !r.result.practice {
			t.Fatalf("%s: a game against a bot must be recorded as practice, got %+v", info.ID, r.result)
		}
		// When the last person leaves, the bots go too and the table closes.
		r.remove(1)
		r.auto(now)
		if len(r.Members) != 0 {
			t.Fatalf("%s: bots stayed at a table with no people", info.ID)
		}
	}
}
