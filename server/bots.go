package main

import (
	"encoding/json"
	"fmt"
	mrand "math/rand"
	"time"
)

// Computer players for online tables. When a player has waited botWait and
// the table still lacks players, bots take the empty seats so a game can
// start. Bots are members with negative ids and Bot set; clients label them.
// They live in the room state like everything else, so any instance can move
// them: whichever one ticks the room plays the bot's turn.

const (
	botWait      = 6 * time.Second // how long a player waits before a bot sits down
	botThinkMin  = 700             // ms before a bot moves
	botThinkSpan = 900
	botPollMin   = 1200 // ms between tries in games where everyone plays at once
	botPollSpan  = 800
)

var botNames = []string{"Arjun", "Meera", "Kabir", "Isha", "Rohan", "Tara", "Dev", "Nisha"}

func (b *Base) turn() int { return b.Turn }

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
	if t, ok := r.game.(interface{ turn() int }); ok {
		turn = t.turn()
	}
	for i, id := range r.Players {
		if id < 0 && (turn < 0 || turn == i) {
			seats = append(seats, i)
		}
	}
	return seats, turn
}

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
		r.BotAt, r.changed = ms+botThinkMin+mrand.Int63n(botThinkSpan), true
		return
	}
	if ms < r.BotAt {
		return
	}
	acted := false
	for _, p := range seats {
		for _, mv := range botMoves(r.game, p) {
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
			r.BotAt = ms + botThinkMin + mrand.Int63n(botThinkSpan)
		} else {
			r.BotAt = ms + botPollMin + mrand.Int63n(botPollSpan)
		}
	}
}

// botMoves lists moves for player p to try, in order; the first one the game
// accepts is played. Bots play legally but not well.
func botMoves(g Game, p int) []string {
	each := func(format string, n int) []string {
		out := make([]string, 0, n)
		for _, i := range mrand.Perm(n) {
			out = append(out, fmt.Sprintf(format, i))
		}
		return out
	}
	switch g := g.(type) {
	case *TTT:
		return each(`{"i":%d}`, 9)
	case *Connect4:
		return each(`{"c":%d}`, 7)
	case *Reversi:
		out := []string{}
		for _, i := range mrand.Perm(len(g.Valid)) {
			out = append(out, fmt.Sprintf(`{"i":%d}`, g.Valid[i]))
		}
		return out
	case *Dots:
		out := append(each(`{"k":"h","i":%d}`, len(g.H)), each(`{"k":"v","i":%d}`, len(g.V))...)
		mrand.Shuffle(len(out), func(i, j int) { out[i], out[j] = out[j], out[i] })
		return out
	case *Memory:
		return each(`{"i":%d}`, 16)
	case *Snakes:
		return []string{`{}`}
	case *Ludo:
		if g.Phase == "roll" {
			return []string{`{"roll":true}`}
		}
		out := []string{}
		for _, i := range mrand.Perm(len(g.Movable)) {
			out = append(out, fmt.Sprintf(`{"tok":%d}`, g.Movable[i]))
		}
		return out
	case *RPS:
		return each(`{"m":%d}`, 3)[:1]
	case *Quiz:
		if mrand.Intn(3) == 0 { // take a moment before answering
			return nil
		}
		return each(`{"a":%d}`, 4)[:1]
	case *Scramble:
		if mrand.Intn(7) != 0 { // usually still "thinking"
			return nil
		}
		w, _ := json.Marshal(map[string]string{"w": g.S.Word})
		return []string{string(w)}
	case *Vibe:
		return each(`{"pick":%d}`, 2)[:1]
	case *ToD:
		if g.Phase == "choose" {
			return []string{[]string{`{"pick":"truth"}`, `{"pick":"dare"}`}[mrand.Intn(2)]}
		}
		return []string{`{"done":true}`}
	case *Talk:
		return []string{`{"next":true}`}
	case *Tambola:
		out := []string{}
		for prize := range tambolaPrizes {
			c, _ := json.Marshal(map[string]string{"claim": prize})
			out = append(out, string(c))
		}
		return out
	}
	return nil
}
