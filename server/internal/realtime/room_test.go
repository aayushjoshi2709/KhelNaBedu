package realtime

import (
	"encoding/json"
	"testing"
	"time"

	"gameroom/server/internal/games"
)

func twoPlayerRoom(t *testing.T) *RoomState {
	t.Helper()
	r := &RoomState{ID: "TEST1", GameID: "tictactoe"}
	if err := r.join(1, "asha", "instA", "c1"); err != nil {
		t.Fatal(err)
	}
	if err := r.join(2, "ravi", "instB", "c2"); err != nil {
		t.Fatal(err)
	}
	if err := r.handle(1, "asha", inMsg{T: "start"}); err != nil {
		t.Fatal(err)
	}
	return r
}

// reload mimics what happens between two requests: the room is written to
// Redis by one instance and read back by another.
func reload(t *testing.T, r *RoomState) *RoomState {
	t.Helper()
	blob, err := r.encode()
	if err != nil {
		t.Fatal(err)
	}
	next := &RoomState{}
	if err := json.Unmarshal(blob, next); err != nil {
		t.Fatal(err)
	}
	if err := next.decode(); err != nil {
		t.Fatal(err)
	}
	return next
}

func TestGameContinuesAcrossInstances(t *testing.T) {
	r := twoPlayerRoom(t)
	moves := []struct {
		uid int64
		i   string
	}{{1, "0"}, {2, "3"}, {1, "1"}, {2, "4"}, {1, "2"}}
	for _, m := range moves {
		r = reload(t, r)
		if err := r.handle(m.uid, "", inMsg{T: "act", Data: json.RawMessage(`{"i":` + m.i + `}`)}); err != nil {
			t.Fatal(err)
		}
	}
	if !r.game.Done() || r.result == nil || len(r.result.winners) != 1 || r.result.winners[0] != 1 {
		t.Fatalf("done=%v result=%+v", r.game.Done(), r.result)
	}
	r = reload(t, r)
	r.afterMove()
	if r.result != nil {
		t.Fatal("a finished game was recorded twice")
	}
}

func TestOnlyHostStartsAndPicks(t *testing.T) {
	r := twoPlayerRoom(t)
	if r.handle(2, "ravi", inMsg{T: "stop"}) == nil {
		t.Fatal("a guest ended the game")
	}
	if r.handle(2, "ravi", inMsg{T: "select", Game: "ludo"}) == nil {
		t.Fatal("a guest picked the game")
	}
}

func TestDroppedPlayerKeepsSeatDuringGrace(t *testing.T) {
	r := twoPlayerRoom(t)
	r.drop(2, "stale-connection")
	if r.member(2).Away != 0 {
		t.Fatal("an old connection evicted a live player")
	}
	r.drop(2, "c2")
	alive := func(string) bool { return true }
	r.sweep(alive, time.Now().Add(awayGrace/2))
	if r.member(2) == nil || !r.playing() {
		t.Fatal("player lost their seat before the grace period ended")
	}
	if err := r.join(2, "ravi", "instC", "c3"); err != nil { // reconnects elsewhere
		t.Fatal(err)
	}
	r.sweep(alive, time.Now().Add(2*awayGrace))
	if m := r.member(2); m == nil || m.Away != 0 || m.Inst != "instC" || !r.playing() {
		t.Fatalf("reconnected player not restored: %+v", m)
	}
}

func TestPlayerGoneTooLongEndsGame(t *testing.T) {
	r := twoPlayerRoom(t)
	r.drop(2, "c2")
	r.sweep(func(string) bool { return true }, time.Now().Add(2*awayGrace))
	if r.member(2) != nil || r.playing() {
		t.Fatal("absent player was not removed")
	}
}

func TestDeadInstanceMembersAreSweptAndHostMoves(t *testing.T) {
	r := twoPlayerRoom(t)
	alive := func(inst string) bool { return inst != "instA" }
	now := time.Now()
	r.sweep(alive, now)
	if r.member(1).Away == 0 {
		t.Fatal("member on a dead instance still shown as connected")
	}
	r.sweep(alive, now.Add(2*awayGrace))
	if r.member(1) != nil || r.Host != 2 {
		t.Fatalf("host=%d members=%d", r.Host, len(r.Members))
	}
}

func TestSnapshotHidesSecretsAndServerIds(t *testing.T) {
	r := &RoomState{ID: "TEST2", GameID: "memory"}
	r.join(1, "asha", "instA", "c1")
	r.join(2, "ravi", "instB", "c2")
	r.handle(1, "asha", inMsg{T: "start"})
	snap := string(r.snapshot())
	for _, leak := range []string{"secret", "Cards", "instA", "c1"} {
		if contains(snap, leak) {
			t.Fatalf("snapshot leaks %q: %s", leak, snap)
		}
	}
}

func contains(s, sub string) bool {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return true
		}
	}
	return false
}

func TestRoomFull(t *testing.T) {
	r := &RoomState{ID: "TEST3", GameID: "quiz"}
	for i := int64(1); i <= maxMembers; i++ {
		if err := r.join(i, "p", "inst", "c"); err != nil {
			t.Fatal(err)
		}
	}
	if r.join(99, "late", "inst", "c") == nil {
		t.Fatal("ninth player was let in")
	}
}

func TestOnlineTableStartsItself(t *testing.T) {
	r := &RoomState{ID: "AUTO1", GameID: "tictactoe", Auto: true, Open: true, Members: []*Member{}, Chat: []ChatMsg{}}
	now := time.Now()
	if err := r.join(1, "asha", "i1", "c1"); err != nil {
		t.Fatal(err)
	}
	r.auto(now)
	if r.StartAt != 0 || r.playing() {
		t.Fatal("one player must not start a countdown")
	}
	if err := r.join(2, "ravi", "i1", "c2"); err != nil {
		t.Fatal(err)
	}
	r.auto(now)
	if r.StartAt == 0 || r.Open {
		t.Fatalf("a full table should count down and leave the pool: startAt=%d open=%v", r.StartAt, r.Open)
	}
	if r.join(3, "late", "i1", "c3") == nil {
		t.Fatal("a third player joined a two-player table")
	}
	if err := r.handle(1, "asha", inMsg{T: "start"}); err != errAuto {
		t.Fatalf("players must not start an online table by hand: %v", err)
	}
	r.auto(now.Add(fullWait + time.Second))
	if !r.playing() || len(r.Players) != 2 || r.StartAt != 0 {
		t.Fatal("the game did not start after the countdown")
	}
	if r.join(4, "later", "i1", "c4") == nil {
		t.Fatal("joined an online game in progress")
	}
	// A player walking away during the countdown cancels it and reopens the seat.
	r2 := &RoomState{ID: "AUTO2", GameID: "tictactoe", Auto: true, Members: []*Member{}, Chat: []ChatMsg{}}
	r2.join(1, "asha", "i1", "c1")
	r2.join(2, "ravi", "i1", "c2")
	r2.auto(now)
	r2.remove(2)
	r2.auto(now)
	if r2.StartAt != 0 || !r2.Open || r2.pool != 1 {
		t.Fatalf("countdown should cancel and the table reopen: startAt=%d open=%v pool=%d", r2.StartAt, r2.Open, r2.pool)
	}
}

func TestSoloTableSeatsABotAtOnce(t *testing.T) {
	r := &RoomState{ID: "SOLO1", GameID: "tictactoe", Auto: true, Solo: true, Members: []*Member{}, Chat: []ChatMsg{}}
	now := time.Now()
	if err := r.join(1, "asha", "i1", "c1"); err != nil {
		t.Fatal(err)
	}
	r.auto(now)
	if r.Open || r.pool > 0 {
		t.Fatal("a solo table must never enter the matchmaking pool")
	}
	if len(r.Members) != 2 || !r.Members[1].Bot || r.StartAt == 0 {
		t.Fatalf("a bot should sit down immediately and the countdown start: members=%d startAt=%d", len(r.Members), r.StartAt)
	}
	if r.join(2, "ravi", "i1", "c2") == nil {
		t.Fatal("another person joined a solo table")
	}
	r.auto(now.Add(fullWait + time.Second))
	if !r.playing() {
		t.Fatal("the solo game did not start")
	}
}

// At an online table the next game starts as soon as everyone present asks.
func TestNextStartsEarly(t *testing.T) {
	r := &RoomState{ID: "T", GameID: "tictactoe", Auto: true}
	r.join(1, "a", "i", "c1")
	r.join(2, "b", "i", "c2")
	info := games.ByID("tictactoe")
	if !r.begin(info) {
		t.Fatal("game did not begin")
	}
	if err := r.handle(1, "a", inMsg{T: "next"}); err != nil || r.member(1).Ready {
		t.Fatalf("next during a game should do nothing: %v", err)
	}
	for !r.game.Done() { // play it out with bot moves
		moved := false
		for _, id := range r.Players {
			for _, mv := range games.BotMoves(r.game, seatOf(r, id)) {
				if r.game.Act(seatOf(r, id), json.RawMessage(mv)) == nil {
					moved = true
					break
				}
			}
			if moved {
				break
			}
		}
		if !moved {
			t.Fatal("no move possible")
		}
	}
	far := time.Now().Add(time.Minute).UnixMilli()
	r.StartAt = far
	r.handle(1, "a", inMsg{T: "next"})
	if !r.member(1).Ready || r.StartAt != far {
		t.Fatal("one of two ready must not start the game")
	}
	r.handle(2, "b", inMsg{T: "next"})
	if r.StartAt > time.Now().UnixMilli() {
		t.Fatal("everyone ready should start now")
	}
	r.begin(info)
	if r.member(1).Ready || r.member(2).Ready {
		t.Fatal("ready must clear when a game begins")
	}
}

func seatOf(r *RoomState, id int64) int {
	for i, p := range r.Players {
		if p == id {
			return i
		}
	}
	return -1
}
