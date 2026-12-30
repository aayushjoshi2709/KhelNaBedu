package realtime

import (
	"encoding/json"
	"slices"
	"strings"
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

// holding says whether a member's seat is being kept for an invite.
func holding(r *RoomState, id int64) bool {
	m := r.member(id)
	return m != nil && m.HeldUntil != 0
}

// Someone who invited a friend who was away keeps their seat longer.
func TestSeatIsKeptForAnInvite(t *testing.T) {
	alive := func(string) bool { return true }
	start := time.Now()
	asked := func(auto bool) *RoomState {
		r := &RoomState{ID: "HOLD1", GameID: "tictactoe", Auto: auto}
		r.join(1, "asha", "instA", "c1")
		r.member(1).HeldUntil = start.Add(InviteTTL).UnixMilli()
		return r
	}
	r := asked(false)
	r.drop(1, "c1")
	r.sweep(alive, start.Add(2*awayGrace))
	if r.member(1) == nil {
		t.Fatal("the seat kept for an invite was lost")
	}
	if r.ttl(start) <= inviteGrace || r.ttl(start.Add(InviteTTL+time.Second)) != roomTTL {
		t.Errorf("table lasts %s while held, %s after", r.ttl(start), r.ttl(start.Add(InviteTTL+time.Second)))
	}
	r.sweep(alive, start.Add(inviteGrace+time.Second))
	if r.member(1) != nil || r.held(start) {
		t.Fatalf("the seat was kept past its time: %d members", len(r.Members))
	}

	// Not at an online table, where strangers would be left waiting.
	r = asked(true)
	r.drop(1, "c1")
	r.sweep(alive, start.Add(2*awayGrace))
	if r.member(1) != nil || r.ttl(start) != roomTTL {
		t.Error("an online table was held")
	}

	// A friend may arrive before the server has noticed that the asker's phone
	// locked, so arriving alone does not end the wait.
	r = asked(false)
	r.join(2, "ravi", "instB", "c2")
	r.join(2, "ravi", "instB", "c3") // and reconnecting is no different
	r.drop(1, "c1")
	r.sweep(alive, start.Add(2*awayGrace))
	if r.member(1) == nil || r.Host != 1 {
		t.Fatal("a friend arriving before the drop was noticed cost the asker their seat")
	}

	// The asker doing something with company there does end it; doing so
	// alone, or the friend doing something, does not.
	do := func(r *RoomState, id int64) {
		t.Helper()
		r.changed = false
		if err := r.handle(id, "x", inMsg{T: "here"}); err != nil {
			t.Fatal(err)
		}
	}
	r = asked(false)
	do(r, 1)
	r.join(2, "ravi", "instB", "c2")
	do(r, 2)
	if !holding(r, 1) {
		t.Fatal("let go without a sign of the asker")
	}
	do(r, 1)
	if holding(r, 1) || !r.changed {
		t.Errorf("still holding once the asker was seen there: saved %v", r.changed)
	}

	// Arriving while they are away does not end it, but their coming back to
	// the company does.
	r = asked(false)
	r.drop(1, "c1")
	r.join(2, "ravi", "instB", "c2")
	if !holding(r, 1) {
		t.Error("let go of the seat before its owner was back")
	}
	r.join(1, "asha", "instA", "c4")
	if holding(r, 1) {
		t.Error("still holding once both were there")
	}
}

// Company at the time of asking, or company that comes or goes afterwards,
// changes nothing about the kept seat. Only the host's part moves on, once two
// others are there to play.
func TestSeatIsKeptWhateverTheCompanyDoes(t *testing.T) {
	alive := func(string) bool { return true }
	now := time.Now()
	later := now.Add(2 * awayGrace)
	asked := func() *RoomState {
		r := &RoomState{ID: "HOLD2", GameID: "tictactoe"}
		r.join(1, "asha", "instA", "c1")
		r.join(2, "ravi", "instB", "c2")
		r.holdFor(1, now)
		// Something they do at the table afterwards does not end it.
		if err := r.handle(1, "asha", inMsg{T: "here"}); err != nil {
			t.Fatal(err)
		}
		if !holding(r, 1) {
			t.Fatal("company they already had ended the wait")
		}
		return r
	}
	kept := func(r *RoomState, what string) {
		t.Helper()
		if !holding(r, 1) {
			t.Fatalf("%s: the seat was not kept (%d members)", what, len(r.Members))
		}
	}

	r := asked()
	r.drop(1, "c1")
	r.sweep(alive, later)
	kept(r, "company stayed")
	if r.Host != 1 {
		t.Fatalf("host %d: one other person cannot play alone", r.Host)
	}
	r.join(3, "meera", "instC", "c3")
	r.sweep(alive, now.Add(awayGrace/2))
	if r.Host != 1 {
		t.Fatal("the host's part moved at once")
	}
	r.changed = false
	r.sweep(alive, later)
	kept(r, "the friend joined them")
	if r.Host != 2 || !r.changed {
		t.Fatalf("the two there cannot start: host %d, saved %v", r.Host, r.changed)
	}
	r.sweep(alive, now.Add(inviteGrace+time.Second))
	if r.member(1) != nil || r.held(now) {
		t.Fatal("the seat was kept past its time")
	}

	r = asked()
	r.remove(2)
	r.drop(1, "c1")
	r.sweep(alive, later)
	kept(r, "company left")

	// The friend who was asked arrives after the asker is alone and away.
	r = asked()
	r.remove(2)
	r.drop(1, "c1")
	r.join(3, "meera", "instC", "c3")
	r.sweep(alive, later)
	kept(r, "the friend arrived")
	if r.Host != 1 {
		t.Errorf("host %d, want still the asker", r.Host)
	}

	// Company whose phone had died is noticed only after the invite went.
	r = asked()
	r.drop(1, "c1")
	r.sweep(alive, now.Add(awayGrace+time.Second))
	kept(r, "a dead phone not yet noticed")
	r.drop(2, "c2")
	r.sweep(alive, later)
	kept(r, "a dead phone noticed late")
	if r.member(2) != nil {
		t.Error("the dead phone kept its seat")
	}

	// Asking again once alone: their being seen with company ends it, as for
	// anyone who asked alone.
	r = asked()
	r.remove(2)
	r.holdFor(1, now)
	r.join(3, "meera", "instC", "c3")
	if err := r.handle(1, "asha", inMsg{T: "here"}); err != nil {
		t.Fatal(err)
	}
	if holding(r, 1) {
		t.Error("still holding once the friend was there")
	}
}

// Two at one table who each asked a friend who was away both keep their seats.
func TestEachAskerKeepsTheirSeat(t *testing.T) {
	alive := func(string) bool { return true }
	now := time.Now()
	r := &RoomState{ID: "HOLD3", GameID: "tictactoe"}
	r.join(1, "asha", "instA", "c1")
	r.join(2, "ravi", "instB", "c2")
	r.holdFor(1, now)
	r.holdFor(2, now.Add(40*time.Second))
	r.drop(1, "c1")
	r.sweep(alive, now.Add(2*awayGrace))
	if r.member(1) == nil {
		t.Fatal("the second to ask cost the first their seat")
	}
	r.drop(2, "c2")
	r.sweep(alive, now.Add(3*awayGrace))
	if r.member(2) == nil {
		t.Fatal("the second asker's seat was not kept")
	}
}

// A running game waits for the one holding the table no longer than for anyone.
func TestHeldSeatDoesNotStallAGame(t *testing.T) {
	r := twoPlayerRoom(t)
	r.member(2).HeldUntil = time.Now().Add(InviteTTL).UnixMilli()
	r.drop(2, "c2")
	r.sweep(func(string) bool { return true }, time.Now().Add(2*awayGrace))
	if r.member(2) != nil || r.playing() {
		t.Fatal("a held seat stalled the game")
	}
}

// A deleted account leaves nothing of itself on a table it shared.
func TestForgetTakesADeletedAccountOffTheTable(t *testing.T) {
	r := &RoomState{ID: "GONE1", Name: "asha's table", GameID: "tictactoe", By: 1, Members: []*Member{}, Chat: []ChatMsg{}}
	do := func(id int64, name string, m inMsg) {
		t.Helper()
		if err := r.handle(id, name, m); err != nil {
			t.Fatal(err)
		}
	}
	r.join(1, "asha", "instA", "c1")
	r.join(2, "ravi", "instB", "c2")
	r.join(3, "meera", "instB", "c3")
	do(1, "asha", inMsg{T: "chat", Text: "one"})
	do(2, "ravi", inMsg{T: "chat", Text: "two"})
	do(3, "meera", inMsg{T: "chat", Text: "three"})
	r.remove(3) // gone from the table, not yet from what was said at it
	do(1, "asha", inMsg{T: "start"})
	said := func() (all string) {
		for _, m := range r.Chat {
			all += m.Name + ":" + m.Text + "|"
		}
		return all
	}

	r.changed, r.out = false, nil
	r.forget(99)
	if r.changed || len(r.out) != 0 {
		t.Fatal("touched a table they were never at")
	}
	r.forget(3)
	if strings.Contains(said(), "meera") || !strings.Contains(said(), "ravi:two") || !r.changed || r.Name != "asha's table" {
		t.Fatalf("after forgetting meera: %s (saved %v, table %q)", said(), r.changed, r.Name)
	}
	r.changed, r.out = false, nil
	r.forget(1)
	if r.member(1) != nil || r.playing() || r.Host != 2 || r.Name != "Game table" || r.By != 0 {
		t.Fatalf("after forgetting asha: member %v, playing %v, host %d, table %q", r.member(1), r.playing(), r.Host, r.Name)
	}
	if strings.Contains(said(), "asha") || !strings.Contains(said(), "ravi joined") || !strings.Contains(said(), "ravi:two") {
		t.Fatalf("after forgetting asha: %s", said())
	}
	for _, o := range r.out {
		b, _ := json.Marshal(o.Body)
		if strings.Contains(string(b), "asha") {
			t.Errorf("the table was still told %s", b)
		}
	}
	last, _ := r.out[len(r.out)-1].Body.(map[string]any)
	if !r.changed || last["t"] != "history" {
		t.Fatalf("the table was not sent what is left: %v", r.out)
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

// Only those who are there and looking count as met (see asks.go).
func TestPresentIsWhoIsReallyAtTheTable(t *testing.T) {
	r := &RoomState{Members: []*Member{{ID: 1}, {ID: 2}, {ID: 3, Away: 1}, {ID: 4, Bg: true}, {ID: -5, Bot: true}}}
	if got := r.present(1); !slices.Equal(got, []int64{2}) {
		t.Fatalf("present beside 1: %v", got)
	}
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
			for _, mv := range games.BotMoves(r.game, r.seat(id), "medium") {
				if r.game.Act(r.seat(id), json.RawMessage(mv)) == nil {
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

// A computer player that makes the last move must leave a countdown to the
// next game behind: a table with no countdown has nothing that wakes it.
func TestBotLastMoveStartsCountdown(t *testing.T) {
	for try := 0; try < 200; try++ {
		r := &RoomState{ID: "SOLO2", GameID: "tictactoe", Auto: true, Solo: true, Members: []*Member{}, Chat: []ChatMsg{}}
		now := time.Now()
		if err := r.join(1, "asha", "i1", "c1"); err != nil {
			t.Fatal(err)
		}
		r.step(now) // the computer player sits down and the countdown starts
		now = now.Add(fullWait + time.Second)
		r.step(now)
		if !r.playing() {
			t.Fatal("the solo game did not start")
		}
		botLast := false
		for r.playing() {
			now = now.Add(10 * time.Second) // longer than any thinking time
			if seats, _ := r.botTurn(); len(seats) > 0 {
				r.step(now)
				botLast = !r.playing()
				continue
			}
			// The person plays badly on purpose: the last move on offer.
			me, moved := r.seat(1), false
			moves := games.BotMoves(r.game, me, "medium")
			for i := len(moves) - 1; i >= 0 && !moved; i-- {
				moved = r.handle(1, "asha", inMsg{T: "act", Data: json.RawMessage(moves[i])}) == nil
			}
			if !moved {
				t.Fatal("no move possible")
			}
			r.afterMove()
			botLast = false
		}
		if !botLast {
			continue
		}
		if r.StartAt == 0 {
			t.Fatal("the computer made the last move and no next game was scheduled")
		}
		return
	}
	t.Skip("the computer never made the last move in 200 games")
}

// soloTable is one person at a table against the computer, with the first
// game running.
func soloTable(t *testing.T, game string) (*RoomState, time.Time) {
	t.Helper()
	r := &RoomState{ID: "SOLO3", GameID: game, Auto: true, Solo: true, Members: []*Member{}, Chat: []ChatMsg{}}
	now := time.Now()
	if err := r.join(1, "asha", "i1", "c1"); err != nil {
		t.Fatal(err)
	}
	r.step(now) // the computer player sits down and the countdown starts
	now = now.Add(fullWait + time.Second)
	r.step(now)
	if !r.playing() || !r.Idle {
		t.Fatalf("%s: the solo game did not start idle: playing=%v idle=%v", game, r.playing(), r.Idle)
	}
	return r, now
}

// runOut lets timers and computer players carry the game to its end, the way
// the hub does: a tick, then a step, each time the table asks to be woken.
func runOut(t *testing.T, r *RoomState, now time.Time) time.Time {
	t.Helper()
	for i := 0; r.playing(); i++ {
		if i > 40000 {
			t.Fatal("the game never ended")
		}
		now = now.Add(400 * time.Millisecond)
		r.tick(now)
		r.step(now)
	}
	return now
}

// A game that no person touched pays nothing, and the table then waits to be
// asked for the next game instead of playing on by itself for ever.
func TestUntouchedGamePaysNothingAndTableRests(t *testing.T) {
	for _, game := range []string{"quiz", "scramble", "tambola"} {
		r, now := soloTable(t, game)
		now = runOut(t, r, now)
		if r.result != nil {
			t.Fatalf("%s: a game nobody touched was recorded: %+v", game, r.result)
		}
		r.step(now.Add(time.Hour))
		if !r.resting() || r.StartAt != 0 || r.playing() || r.wake() != 0 {
			t.Fatalf("%s: the table should rest: resting=%v startAt=%d playing=%v wake=%d", game, r.resting(), r.StartAt, r.playing(), r.wake())
		}
		// It keeps resting when written out and read back.
		r = reload(t, r)
		r.step(now.Add(2 * time.Hour))
		if !r.resting() || r.playing() {
			t.Fatalf("%s: the table stopped resting after a reload", game)
		}
		// The person asks: the next game starts at once.
		if err := r.handle(1, "asha", inMsg{T: "next"}); err != nil {
			t.Fatal(err)
		}
		now = now.Add(3 * time.Hour)
		r.step(now)
		if !r.playing() || !r.Idle || r.resting() {
			t.Fatalf("%s: asking did not start the next game: playing=%v idle=%v", game, r.playing(), r.Idle)
		}
		// This time the person touches the board once: that is playing.
		if err := r.handle(1, "asha", inMsg{T: "here"}); err != nil || r.Idle || !r.changed {
			t.Fatalf("%s: a touch should count as playing: err=%v idle=%v", game, err, r.Idle)
		}
		now = runOut(t, r, now)
		if r.result == nil || !r.result.practice {
			t.Fatalf("%s: a played game against the computer must be recorded as practice, got %+v", game, r.result)
		}
		if r.resting() || r.StartAt == 0 {
			t.Fatalf("%s: after a played game the next one should count down: resting=%v startAt=%d", game, r.resting(), r.StartAt)
		}
	}
}

// A resting table is not offered to newcomers, a reconnect does not wake it,
// and someone who still sits down there (by code, or a stale list) gets a game.
func TestSomeoneSittingDownAtARestingTableGetsAGame(t *testing.T) {
	for _, game := range []string{"quiz", "scramble", "tambola"} {
		r, now := soloTable(t, game)
		r.Solo = false // an online table with seats to spare
		now = runOut(t, r, now)
		r.step(now)
		if !r.resting() || r.Open {
			t.Fatalf("%s: a resting table is still offered to newcomers: resting=%v open=%v", game, r.resting(), r.Open)
		}
		r.drop(1, "c1")
		if err := r.join(1, "asha", "i1", "c2"); err != nil {
			t.Fatal(err)
		}
		r.step(now)
		if !r.resting() || r.StartAt != 0 {
			t.Fatalf("%s: reconnecting ended the rest: startAt=%d", game, r.StartAt)
		}
		if err := r.join(2, "ben", "i2", "c3"); err != nil {
			t.Fatal(err)
		}
		r.step(now)
		if r.resting() || r.StartAt == 0 || !r.Open || !r.Idle {
			t.Fatalf("%s: a newcomer must get a countdown: resting=%v startAt=%d open=%v idle=%v", game, r.resting(), r.StartAt, r.Open, r.Idle)
		}
		r.step(now.Add(rematchWait + time.Second))
		if !r.playing() || r.seat(2) < 0 {
			t.Fatalf("%s: the newcomer is not in the next game: playing=%v seat=%d", game, r.playing(), r.seat(2))
		}
	}
}

// The next game never starts while someone's full-screen ad is open, and a
// message that never arrives only holds the table for a limited time.
func TestNextGameWaitsForAnOpenAd(t *testing.T) {
	r := &RoomState{ID: "AD", GameID: "tictactoe", Auto: true}
	r.join(1, "a", "i", "c1")
	r.join(2, "b", "i", "c2")
	now := time.Now()
	if !r.begin(games.ByID("tictactoe")) {
		t.Fatal("no game")
	}
	for _, cell := range []string{"0", "3", "1", "4", "2"} {
		moved := false
		for _, id := range []int64{1, 2} {
			if r.handle(id, "", inMsg{T: "act", Data: json.RawMessage(`{"i":` + cell + `}`)}) == nil {
				moved = true
				break
			}
		}
		if !moved {
			t.Fatalf("cell %s was refused", cell)
		}
	}
	if r.playing() {
		t.Fatal("the game should be over")
	}
	r.step(now)
	if r.StartAt == 0 {
		t.Fatal("no countdown after the game")
	}
	if err := r.handle(1, "a", inMsg{T: "ad", On: true}); err != nil {
		t.Fatal(err)
	}
	r.step(now)
	r.step(now.Add(rematchWait + time.Second))
	if r.playing() || r.StartAt != 0 || r.wake() == 0 {
		t.Fatalf("the game must wait for the ad: playing=%v startAt=%d wake=%d", r.playing(), r.StartAt, r.wake())
	}
	// Even if everyone else asks for it.
	r.handle(2, "b", inMsg{T: "next"})
	r.step(now)
	if r.playing() || r.StartAt != 0 {
		t.Fatal("asking for another game must not start one behind an ad")
	}
	r.handle(1, "a", inMsg{T: "ad"})
	r.step(now)
	if r.StartAt == 0 {
		t.Fatal("no countdown once the ad closed")
	}
	// A second message for the same game does not hold the table again.
	r.handle(1, "a", inMsg{T: "ad", On: true})
	r.step(now)
	if r.StartAt == 0 || r.heldByAd(now) {
		t.Fatal("one game, one wait")
	}
	// If the app never says the ad closed, the wait lapses.
	r.handle(2, "b", inMsg{T: "ad", On: true})
	r.step(now)
	if r.StartAt != 0 {
		t.Fatal("the second player's ad should hold the table")
	}
	later := now.Add(adHold + time.Second)
	r.step(later)
	if r.StartAt == 0 || r.member(2).AdUntil != 0 {
		t.Fatalf("the wait should lapse: startAt=%d", r.StartAt)
	}
}

// Leaving and sitting down again does not earn a second wait, a private
// table is not woken by a wait that has run out, and a table whose people are
// all away does not start early.
func TestAdWaitCannotBeRepeatedOrLeftBehind(t *testing.T) {
	r := &RoomState{ID: "AD2", GameID: "tictactoe"}
	r.join(1, "a", "i", "c1")
	r.join(2, "b", "i", "c2")
	over := func() {
		t.Helper()
		if !r.begin(games.ByID("tictactoe")) {
			t.Fatal("no game")
		}
		for _, cell := range []string{"0", "3", "1", "4", "2"} {
			for _, id := range []int64{1, 2} {
				if r.handle(id, "", inMsg{T: "act", Data: json.RawMessage(`{"i":` + cell + `}`)}) == nil {
					break
				}
			}
		}
		if r.playing() {
			t.Fatal("the game should be over")
		}
	}
	over()
	now := time.Now()
	r.handle(2, "b", inMsg{T: "ad", On: true})
	if !r.heldByAd(now) {
		t.Fatal("no wait")
	}
	if err := r.handle(1, "a", inMsg{T: "start"}); err == nil {
		t.Fatal("the host must not start a game behind an ad")
	}
	r.remove(2)
	if err := r.join(2, "b", "i", "c3"); err != nil {
		t.Fatal(err)
	}
	r.handle(2, "b", inMsg{T: "ad", On: true})
	if r.heldByAd(now) {
		t.Fatal("leaving and coming back must not earn another wait")
	}
	r.handle(1, "a", inMsg{T: "ad", On: true})
	r.step(now.Add(adHold + time.Second))
	if r.wake() != 0 {
		t.Fatalf("a wait that ran out still wakes the table: %d", r.wake())
	}

	r.Auto = true
	if r.allAsked() {
		t.Fatal("nobody has asked")
	}
	for _, m := range r.Members {
		m.Away = now.UnixMilli()
	}
	if r.allAsked() {
		t.Fatal("people who are away have not asked")
	}
}

// Only someone seated in a running game can mark it as played.
func TestTouchOnlyCountsFromAPlayerDuringAGame(t *testing.T) {
	r := &RoomState{ID: "T2", GameID: "tictactoe", Auto: true}
	r.join(1, "a", "i", "c1")
	r.join(2, "b", "i", "c2")
	if err := r.handle(1, "a", inMsg{T: "here"}); err != nil || r.Idle {
		t.Fatalf("a touch with no game running must do nothing: err=%v idle=%v", err, r.Idle)
	}
	if !r.begin(games.ByID("tictactoe")) || !r.Idle {
		t.Fatal("the game did not begin idle")
	}
	r.Members = append(r.Members, &Member{ID: 3, Name: "c"}) // came to watch
	if err := r.handle(3, "c", inMsg{T: "here"}); err != nil || !r.Idle {
		t.Fatalf("someone watching must not mark the game as played: err=%v idle=%v", err, r.Idle)
	}
	if err := r.handle(2, "b", inMsg{T: "here"}); err != nil || r.Idle {
		t.Fatalf("a seated player's touch should count: err=%v idle=%v", err, r.Idle)
	}
	// A turn the game refuses is not a turn: it changes nothing by itself.
	r2 := &RoomState{ID: "T3", GameID: "tictactoe", Auto: true}
	r2.join(1, "a", "i", "c1")
	r2.join(2, "b", "i", "c2")
	r2.begin(games.ByID("tictactoe"))
	if err := r2.handle(1, "a", inMsg{T: "act", Data: json.RawMessage(`{"i":99}`)}); err == nil || !r2.Idle {
		t.Fatalf("a refused turn must be an error and leave the game idle: err=%v idle=%v", err, r2.Idle)
	}
	if err := r2.handle(r2.Players[0], "", inMsg{T: "act", Data: json.RawMessage(`{"i":4}`)}); err != nil || r2.Idle {
		t.Fatalf("an accepted turn should count: err=%v idle=%v", err, r2.Idle)
	}
}

// A table saved by a server from before the idle mark has no such field. Its
// game must still be paid, as it always was.
func TestTableSavedBeforeIdleMarkIsStillPaid(t *testing.T) {
	r := twoPlayerRoom(t)
	blob, err := r.encode()
	if err != nil {
		t.Fatal(err)
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(blob, &raw); err != nil {
		t.Fatal(err)
	}
	if string(raw["idle"]) != "true" {
		t.Fatalf("a new game should be saved as idle, got %s", raw["idle"])
	}
	delete(raw, "idle")
	blob, _ = json.Marshal(raw)
	old := &RoomState{}
	if err := json.Unmarshal(blob, old); err != nil {
		t.Fatal(err)
	}
	if err := old.decode(); err != nil {
		t.Fatal(err)
	}
	// The game ends without this server ever seeing a turn.
	for _, mv := range []struct {
		p int
		i string
	}{{0, "0"}, {1, "3"}, {0, "1"}, {1, "4"}, {0, "2"}} {
		if err := old.game.Act(mv.p, json.RawMessage(`{"i":`+mv.i+`}`)); err != nil {
			t.Fatal(err)
		}
	}
	old.afterMove()
	if old.result == nil || len(old.result.winners) != 1 {
		t.Fatalf("a game from an older server was not recorded: %+v", old.result)
	}
}

// A player who is away for a moment keeps the seat: no computer player takes
// the table over while they are gone. One sits down only once they have been
// removed for staying away too long.
func TestAwaySeatIsNotGivenToAComputerPlayer(t *testing.T) {
	for _, game := range []string{"tictactoe", "ludo"} { // two seats, and two to four
		r := &RoomState{ID: "AWAY1", GameID: game, Auto: true, Open: true, Members: []*Member{}, Chat: []ChatMsg{}}
		now := time.Now()
		r.join(1, "asha", "i1", "c1")
		r.join(2, "ravi", "i1", "c2")
		r.step(now)
		if r.StartAt == 0 {
			t.Fatalf("%s: two players should start a countdown", game)
		}
		r.drop(2, "c2")
		r.step(now)
		if r.StartAt != 0 || r.FillAt != 0 {
			t.Fatalf("%s: with a player away the countdown stops and no seat is filled: startAt=%d fillAt=%d", game, r.StartAt, r.FillAt)
		}
		now = now.Add(botWait + time.Second)
		r.step(now)
		now = now.Add(botWait + time.Second)
		r.step(now)
		if len(r.Members) != 2 || r.playing() {
			t.Fatalf("%s: a computer player sat down beside someone who was only away: members=%d playing=%v", game, len(r.Members), r.playing())
		}
		// Back in time: the countdown starts again with the same two.
		back := reload(t, r)
		back.join(2, "ravi", "i1", "c3")
		back.step(now)
		if back.StartAt == 0 || len(back.Members) != 2 {
			t.Fatalf("%s: coming back should restart the countdown: startAt=%d members=%d", game, back.StartAt, len(back.Members))
		}
		// Gone too long: removed, and only then does a computer player sit down.
		alive := func(string) bool { return true }
		now = now.Add(awayGrace + time.Second)
		r.sweep(alive, now)
		r.step(now)
		if len(r.Members) != 1 || r.FillAt == 0 {
			t.Fatalf("%s: the player who stayed away should be removed and the seat offered: members=%d fillAt=%d", game, len(r.Members), r.FillAt)
		}
		now = now.Add(botWait + time.Second)
		r.step(now)
		if len(r.Members) != 2 || !r.Members[1].Bot || r.StartAt == 0 {
			t.Fatalf("%s: a computer player should take the free seat: members=%d startAt=%d", game, len(r.Members), r.StartAt)
		}
	}
}

// No computer player sits down to a conversation game: a lone player waits for
// a person.
func TestConversationGamesWaitForAPerson(t *testing.T) {
	for game := range games.NoSolo {
		r := &RoomState{ID: "TALK1", GameID: game, Auto: true, Open: true, Members: []*Member{}, Chat: []ChatMsg{}}
		now := time.Now()
		r.join(1, "asha", "i1", "c1")
		for range 3 {
			r.step(now)
			now = now.Add(botWait + time.Second)
		}
		if len(r.Members) != 1 || r.FillAt != 0 || r.StartAt != 0 || !r.Open {
			t.Fatalf("%s: a lone player should wait for a person, not a computer: members=%d fillAt=%d startAt=%d open=%v", game, len(r.Members), r.FillAt, r.StartAt, r.Open)
		}
		r.join(2, "ravi", "i1", "c2")
		r.step(now)
		if r.StartAt == 0 {
			t.Fatalf("%s: a second person should start the countdown", game)
		}
	}
}

// A lone player at a conversation table who is not looking (their app or tab is
// in the background) must not be found by newcomers: no computer player will
// fill the seat, and they would wait on someone who never answers.
func TestConversationTableNobodyIsLookingAt(t *testing.T) {
	for _, game := range []string{"vibe", "ludo"} {
		r := &RoomState{ID: "BG1", GameID: game, Auto: true, Members: []*Member{}, Chat: []ChatMsg{}}
		now := time.Now()
		r.join(1, "asha", "i1", "c1")
		r.member(1).Bg = true
		r.step(now)
		if open := game == "ludo"; r.Open != open {
			t.Fatalf("%s with its player in the background: open=%v, want %v", game, r.Open, open)
		}
		r.member(1).Bg = false
		r.step(now)
		if !r.Open {
			t.Fatalf("%s: offered again once they are back", game)
		}
	}
}

// A table kept from before the rule may still hold a computer player.
func TestComputerPlayerLeavesConversationTable(t *testing.T) {
	r := &RoomState{ID: "OLD1", GameID: "vibe", Auto: true, Members: []*Member{}, Chat: []ChatMsg{}}
	now := time.Now()
	r.join(1, "asha", "i1", "c1")
	r.addBot()
	r.step(now)
	if len(r.Members) != 1 || r.Members[0].Bot || r.StartAt != 0 || !r.Open {
		t.Fatalf("the computer player should be gone: members=%d startAt=%d open=%v", len(r.Members), r.StartAt, r.Open)
	}
}

// At a solo table the person being away must not bring more computer players
// in, or start a game between computer players only.
func TestSoloTableWaitsForItsPerson(t *testing.T) {
	r := &RoomState{ID: "SOLO4", GameID: "ludo", Auto: true, Solo: true, Members: []*Member{}, Chat: []ChatMsg{}}
	now := time.Now()
	r.join(1, "asha", "i1", "c1")
	r.step(now)
	bots := len(r.Members) - 1
	if bots < 1 || r.StartAt == 0 {
		t.Fatalf("a computer player should sit down at once: members=%d startAt=%d", len(r.Members), r.StartAt)
	}
	r.drop(1, "c1")
	r.step(now)
	now = now.Add(fullWait + botWait + time.Second)
	r.step(now)
	if len(r.Members)-1 != bots || r.playing() || r.StartAt != 0 {
		t.Fatalf("the table should wait for its person: members=%d playing=%v startAt=%d", len(r.Members), r.playing(), r.StartAt)
	}
}

// A table nobody is connected to is not offered to the next player, who would
// sit waiting for the seats of people who have gone.
func TestTableWithNobodyConnectedIsNotOffered(t *testing.T) {
	r := &RoomState{ID: "GONE", GameID: "quiz", Auto: true}
	now := time.Now()
	for id, name := range map[int64]string{1: "asha", 2: "ben"} {
		if err := r.join(id, name, "i1", name); err != nil {
			t.Fatal(err)
		}
	}
	r.step(now)
	if !r.Open {
		t.Fatal("a table with people and a seat to spare should be offered")
	}
	r.drop(1, "asha")
	r.step(now)
	if !r.Open {
		t.Fatal("one person is still there: still offered")
	}
	r.drop(2, "ben")
	r.step(now)
	if r.Open {
		t.Fatal("offered with nobody connected")
	}
	if err := r.join(1, "asha", "i1", "asha2"); err != nil {
		t.Fatal(err)
	}
	r.step(now)
	if !r.Open {
		t.Fatal("offered again once someone is back")
	}
}
