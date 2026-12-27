package games

import (
	"encoding/json"
	"fmt"
	mrand "math/rand"
)

// OnTurn is the seat whose move it is, for games played in turns.
func (b *Base) OnTurn() int { return b.Turn }

// BotMoves lists moves for player p to try, in order; the first one the game
// accepts is played. Bots play legally but not well.
func BotMoves(g Game, p int) []string {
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
