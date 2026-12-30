package realtime

import (
	"encoding/json"
	"gameroom/server/internal/games"
	mrand "math/rand"
	"time"
)

// Computer players for online tables. When a player has waited botWait and
// the table still lacks players, bots take the empty seats so a game can
// start. Bots are members with negative ids and Bot set; clients label them.
// They live in the room state like everything else, so any instance can move
// them: whichever one ticks the room plays the bot's turn. A solo table's
// computer players are at the level it was opened with (RoomState.Level);
// those that fill seats at other tables are medium.

const (
	botWait      = 6 * time.Second // how long a player waits before a bot sits down
	botThinkMin  = 700             // ms before a bot moves
	botThinkSpan = 900
	botPollMin   = 1200 // ms between tries in games where everyone plays at once
	botPollSpan  = 800
)

var botNames = []string{"Arjun", "Meera", "Kabir", "Isha", "Rohan", "Tara", "Dev", "Nisha"}

func (r *RoomState) humans() int {
	n := 0
	for _, m := range r.Members {
		if !m.Bot {
			n++
		}
	}
	return n
}

func (r *RoomState) addBot() {
	used := map[string]bool{}
	for _, m := range r.Members {
		used[m.Name] = true
	}
	name := ""
	for _, i := range mrand.Perm(len(botNames)) {
		if name = "Bot " + botNames[i]; !used[name] {
			break
		}
	}
	r.Members = append(r.Members, &Member{ID: -1 - mrand.Int63n(1<<40), Name: name, Bot: true})
	r.say(0, "", name+" joined")
}

// botTurn says whether a bot has something to do in the running game.
func (r *RoomState) botTurn() (seats []int, turn int) {
	turn = -1
	if !r.playing() {
		return nil, turn
	}
	if t, ok := r.game.(interface{ OnTurn() int }); ok {
		turn = t.OnTurn()
	}
	for i, id := range r.Players {
		if id < 0 && (turn < 0 || turn == i) {
			seats = append(seats, i)
		}
	}
	return seats, turn
}

// The dice games walk their tokens for a while after a throw: a computer player
// waits that out, so that it does not throw over a move still being shown.
var botWalk = map[string]int64{"ludo": 1200, "snakes": 1200}

// bots plays for the computer players. Called after every change and on
// timer ticks, like auto.
func (r *RoomState) bots(now time.Time) {
	seats, turn := r.botTurn()
	if len(seats) == 0 {
		if r.BotAt != 0 {
			r.BotAt, r.changed = 0, true
		}
		return
	}
	ms := now.UnixMilli()
	if r.BotAt == 0 {
		r.BotAt, r.changed = ms+botWalk[r.GameID]+botThinkMin+mrand.Int63n(botThinkSpan), true
		return
	}
	if ms < r.BotAt {
		return
	}
	acted := false
	for _, p := range seats {
		for _, mv := range games.BotMoves(r.game, p, r.Level) {
			if r.game.Act(p, json.RawMessage(mv)) == nil {
				acted = true
				break
			}
		}
	}
	if acted {
		r.afterMove()
	}
	r.BotAt, r.changed = 0, true
	if seats, turn = r.botTurn(); len(seats) > 0 {
		if turn >= 0 && acted {
			r.BotAt = ms + botWalk[r.GameID] + botThinkMin + mrand.Int63n(botThinkSpan)
		} else {
			r.BotAt = ms + botPollMin + mrand.Int63n(botPollSpan)
		}
	}
}
