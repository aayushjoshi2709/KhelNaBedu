package games

import (
	"encoding/json"
	"errors"
	"log"
	"time"
)

// Game is one running match. The server owns all state: clients only send
// actions and render the public JSON view.
//
// A game is its state as JSON, because rooms live in Redis and any server
// instance may handle the next action. Anything players must not see is in the
// "secret" field, which is stripped before sending.
type Game interface {
	Act(player int, raw json.RawMessage) error
	Tick(now time.Time) bool // advance timers; true if the state changed
	Wake() time.Time         // when Tick next has work to do; zero if never
	Done() bool
	Winners() []int
}

type Info struct {
	ID   string           `json:"id"`
	Name string           `json:"name"`
	Desc string           `json:"desc"`
	Min  int              `json:"min"`
	Max  int              `json:"max"`
	New  func(n int) Game `json:"-"`
}

// All lists the games as the rules do (app/src/rules/index.ts).
//
// NoSolo lists the conversation games: they are about getting to know a
// person, so they are not offered against the computer, and no computer player
// sits down to one at an online table.
var All, NoSolo = catalog()

func catalog() (all []Info, noSolo map[string]bool) {
	var list []struct {
		Info
		Social bool `json:"social"`
	}
	with(func(e *engine) {
		s, err := e.catalog()
		if err == nil {
			err = json.Unmarshal([]byte(s), &list)
		}
		if err != nil {
			panic("game rules: " + err.Error())
		}
	})
	noSolo = map[string]bool{}
	for _, g := range list {
		info := g.Info
		info.New = func(n int) Game { return start(info.ID, n) }
		all = append(all, info)
		if g.Social {
			noSolo[info.ID] = true
		}
	}
	return all, noSolo
}

func ByID(id string) *Info {
	for i := range All {
		if All[i].ID == id {
			return &All[i]
		}
	}
	return nil
}

// match is a game the rules run: their state, and the parts of it the server
// reads for itself.
type match struct {
	id    string
	state json.RawMessage
	turn  int // -1 when everyone plays at once
	over  bool
	win   []int
}

func (m *match) set(state []byte) error {
	var s struct {
		Turn    int   `json:"turn"`
		Over    bool  `json:"over"`
		Winners []int `json:"winners"`
	}
	if err := json.Unmarshal(state, &s); err != nil {
		return err
	}
	m.state, m.turn, m.over, m.win = state, s.Turn, s.Over, s.Winners
	return nil
}

func start(id string, n int) Game {
	m := &match{id: id}
	with(func(e *engine) {
		s, err := e.start(id, n, time.Now().UnixMilli())
		if err == nil {
			err = m.set([]byte(s))
		}
		if err != nil {
			panic("game rules: " + err.Error())
		}
	})
	return m
}

// Load rebuilds a stored game.
func Load(id string, raw json.RawMessage) (Game, error) {
	if ByID(id) == nil {
		return nil, errors.New("unknown game " + id)
	}
	m := &match{id: id}
	return m, m.set(append(json.RawMessage(nil), raw...))
}

func (m *match) MarshalJSON() ([]byte, error) { return m.state, nil }

// The longest move looked at, in bytes, and what the rules say of a bad one.
const (
	maxMove    = 1024
	notAllowed = "That move is not allowed"
)

// broken is what a player is told when the rules themselves fail: the cause
// goes in the log.
var broken = errors.New("That move could not be played")

// Act plays a player's move, or says why the rules refuse it.
func (m *match) Act(p int, raw json.RawMessage) (err error) {
	// A move is a few bytes. Something far longer is not one, and would cost
	// the interpreter dearly to take apart.
	if len(raw) > maxMove {
		return errors.New(notAllowed)
	}
	with(func(e *engine) {
		var out string
		var res struct {
			State string `json:"state"`
			Error string `json:"error"`
		}
		if out, err = e.act(m.id, string(m.state), p, string(raw), time.Now().UnixMilli()); err == nil {
			err = json.Unmarshal([]byte(out), &res)
		}
		switch {
		case err != nil:
			log.Printf("game rules: %s: %v", m.id, err)
			err = broken
		case res.Error != "":
			err = errors.New(res.Error)
		default:
			err = m.set([]byte(res.State))
		}
	})
	return err
}

func (m *match) Tick(now time.Time) (changed bool) {
	with(func(e *engine) {
		s, err := e.tick(m.id, string(m.state), now.UnixMilli())
		if err == nil && s != "" {
			err = m.set([]byte(s))
			changed = err == nil
		}
		if err != nil {
			log.Printf("game rules: %s: %v", m.id, err)
		}
	})
	return changed
}

func (m *match) Wake() (at time.Time) {
	if m.over {
		return at
	}
	with(func(e *engine) {
		ms, err := e.wake(m.id, string(m.state))
		if err != nil {
			log.Printf("game rules: %s: %v", m.id, err)
		} else if ms > 0 {
			at = time.UnixMilli(ms)
		}
	})
	return at
}

func (m *match) Done() bool     { return m.over }
func (m *match) Winners() []int { return m.win }

// OnTurn is the seat whose move it is, -1 when everyone plays at once.
func (m *match) OnTurn() int { return m.turn }

// Level is a computer player's level as the rules know it: "easy", "medium" or
// "hard". Anything else, and nothing at all, is medium.
func Level(s string) string {
	if s == "easy" || s == "hard" {
		return s
	}
	return "medium"
}

// BotMoves lists moves for player p to try, best first; the first one the game
// accepts is played. level is how well it plays (see Level).
func BotMoves(g Game, p int, level string) (moves []string) {
	m, ok := g.(*match)
	if !ok {
		return nil
	}
	with(func(e *engine) {
		s, err := e.bot(m.id, string(m.state), p, Level(level))
		if err == nil {
			err = json.Unmarshal([]byte(s), &moves)
		}
		if err != nil {
			log.Printf("game rules: %s: %v", m.id, err)
		}
	})
	return moves
}

// PublicView is the game as players may see it: everything but the secrets.
func PublicView(g Game) json.RawMessage {
	full, _ := json.Marshal(g)
	var fields map[string]json.RawMessage
	if json.Unmarshal(full, &fields) != nil {
		return full
	}
	if _, has := fields["secret"]; !has {
		return full
	}
	delete(fields, "secret")
	out, _ := json.Marshal(fields)
	return out
}
