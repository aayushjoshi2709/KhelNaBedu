package games

import (
	"encoding/json"
	"errors"
	mrand "math/rand"
	"time"
)

// Games for getting to know someone. They are played together rather than
// against each other: nobody wins, so Winners stays empty and Coop tells the
// app to show a shared result instead of a winner.

// ---- Vibe Check: both pick one of two, secretly; see how often you match ----

var vibeQs = [][3]string{
	{"A perfect evening is…", "Out somewhere lively", "In with a film and food"},
	{"On a free Sunday I'd rather", "Sleep in till noon", "Be out by sunrise"},
	{"Pick a trip", "Mountains", "Beach"},
	{"Chai or coffee?", "Chai, always", "Coffee, always"},
	{"Texting style", "Reply in seconds", "Reply in hours"},
	{"In an argument I", "Talk it out right away", "Need time to cool off"},
	{"Street food pick", "Pani puri", "Momos"},
	{"I'd rather get", "A thoughtful gift", "A whole day hanging out"},
	{"Plans should be", "Made in advance", "Made up on the spot"},
	{"Movie night", "Comedy", "Thriller"},
	{"My phone is usually", "On silent", "On loud"},
	{"Ideal weekend", "Meet lots of people", "One or two close ones"},
	{"I show up for friends by", "Saying it", "Doing things"},
	{"Late-night craving", "Maggi", "Ice cream"},
	{"A long drive needs", "Loud music", "Long conversations"},
	{"When I'm upset I want", "Someone to listen", "Someone to distract me"},
	{"Pets", "Dog person", "Cat person"},
	{"Rainy day", "Go out and get wet", "Blanket and a window"},
	{"Birthdays should be", "A big party", "Quiet and close"},
	{"Money is for", "Saving up", "Making memories"},
	{"Catching up", "Coffee and a walk", "Dinner somewhere nice"},
	{"I'm more of a", "Morning person", "Night owl"},
	{"Friends are coming over", "Cook something", "Order in"},
	{"Surprises", "Love them", "Tell me in advance"},
}

type Vibe struct {
	Base
	Coop    bool     `json:"coop"`
	Q       string   `json:"q"`
	Opts    []string `json:"opts"`
	Round   int      `json:"round"`
	Total   int      `json:"total"`
	Reveal  bool     `json:"reveal"`
	Picked  []bool   `json:"picked"`
	Picks   []int    `json:"picks"` // shown only during the reveal
	Matches int      `json:"matches"`
	Same    bool     `json:"same"`
	S       struct {
		Order   []int
		Picks   []int
		ShowEnd time.Time
	} `json:"secret"`
}

func newVibe(n int) Game {
	g := &Vibe{Base: newBase(n), Coop: true, Total: 8}
	g.Turn = -1
	g.S.Order = mrand.Perm(len(vibeQs))[:g.Total]
	g.ask()
	return g
}

func (g *Vibe) ask() {
	q := vibeQs[g.S.Order[g.Round]]
	g.Round++
	g.Q, g.Opts = q[0], []string{q[1], q[2]}
	g.Reveal, g.Same, g.Picks = false, false, []int{}
	g.Picked, g.S.Picks = make([]bool, g.N), make([]int, g.N)
	g.S.ShowEnd = time.Time{}
}

func (g *Vibe) Wake() time.Time { return g.S.ShowEnd }

func (g *Vibe) Act(p int, raw json.RawMessage) error {
	var a struct{ Pick int }
	if err := g.check(p); err != nil {
		return err
	}
	if g.Reveal || g.Picked[p] || json.Unmarshal(raw, &a) != nil || a.Pick < 0 || a.Pick > 1 {
		return errBad
	}
	g.S.Picks[p], g.Picked[p] = a.Pick, true
	for _, done := range g.Picked {
		if !done {
			return nil
		}
	}
	g.Reveal, g.Picks, g.Same = true, append([]int{}, g.S.Picks...), true
	for _, v := range g.Picks {
		if v != g.Picks[0] {
			g.Same = false
		}
	}
	if g.Same {
		g.Matches++
	}
	g.S.ShowEnd = time.Now().Add(4 * time.Second)
	return nil
}

func (g *Vibe) Tick(now time.Time) bool {
	if !g.Reveal || now.Before(g.S.ShowEnd) {
		return false
	}
	if g.Round >= g.Total {
		g.finish()
	} else {
		g.ask()
	}
	return true
}

// ---- Truth or Dare: take turns; dares are things you can do on a call ----

var truths = []string{
	"What is a small thing that makes your whole day better?",
	"What were you like as a kid in school?",
	"What is the most spontaneous thing you have ever done?",
	"What is a song you secretly love?",
	"What is your most useless talent?",
	"Who knows you better than anyone else?",
	"What is a habit of yours that you find funny?",
	"What is the best compliment you have ever received?",
	"What did you want to be when you grew up?",
	"What is something you are proud of but rarely get to talk about?",
	"What is your go-to comfort food after a bad day?",
	"What is a fear you have that makes no sense?",
	"What is the last thing that made you laugh until it hurt?",
	"What do people usually get wrong about you?",
	"What is one thing on your bucket list?",
	"What is the kindest thing a stranger has done for you?",
	"What is a film or show you can watch again and again?",
	"What would your friends say is your best quality?",
}

var dares = []string{
	"Sing the chorus of the last song you listened to.",
	"Do your best impression of a Bollywood villain.",
	"Describe your day so far as a cricket commentator.",
	"Talk in rhymes until your next turn.",
	"Say a tongue twister three times, fast.",
	"Tell a joke. If nobody laughs, tell another.",
	"Speak only in questions until your next turn.",
	"Give a 20-second speech on why samosas deserve an award.",
	"Do your best news-anchor voice and report what you had for lunch.",
	"Hum a song and let the others guess it.",
	"Invent a new word and explain what it means.",
	"Narrate the next 15 seconds of your life like a nature documentary.",
	"Describe yourself using only three film titles.",
	"Make up a two-line poem about the next player.",
	"Say the alphabet backwards as far as you can.",
	"Do your best auto-driver negotiating a fare.",
}

type ToD struct {
	Base
	Coop   bool   `json:"coop"`
	Phase  string `json:"phase"` // "choose" or "do"
	Kind   string `json:"kind"`  // "truth" or "dare"
	Prompt string `json:"prompt"`
	Round  int    `json:"round"`
	Total  int    `json:"total"`
	Done_  []int  `json:"done"` // prompts each player completed
	S      struct {
		Truths []int
		Dares  []int
	} `json:"secret"`
}

func newToD(n int) Game {
	g := &ToD{Base: newBase(n), Coop: true, Phase: "choose", Round: 1, Total: n * 3, Done_: make([]int, n)}
	g.S.Truths, g.S.Dares = mrand.Perm(len(truths)), mrand.Perm(len(dares))
	return g
}

func (g *ToD) Act(p int, raw json.RawMessage) error {
	var a struct {
		Pick string
		Done bool
		Skip bool
	}
	if err := g.check(p); err != nil {
		return err
	}
	if json.Unmarshal(raw, &a) != nil {
		return errBad
	}
	if g.Phase == "choose" {
		switch a.Pick {
		case "truth":
			g.Prompt = truths[g.S.Truths[0]]
			g.S.Truths = append(g.S.Truths[1:], g.S.Truths[0])
		case "dare":
			g.Prompt = dares[g.S.Dares[0]]
			g.S.Dares = append(g.S.Dares[1:], g.S.Dares[0])
		default:
			return errors.New("Pick truth or dare")
		}
		g.Kind, g.Phase = a.Pick, "do"
		return nil
	}
	if !a.Done && !a.Skip {
		return errBad
	}
	if a.Done {
		g.Done_[p]++
	}
	g.Phase, g.Kind, g.Prompt = "choose", "", ""
	if g.Round >= g.Total {
		g.finish()
		return nil
	}
	g.Round++
	g.next()
	return nil
}

// ---- Deep Talk: question cards that go from light to personal ----

var talkCards = [3][]string{
	{
		"What does a perfect lazy day look like for you?",
		"What is a food you could eat every single day?",
		"What is the best trip you have ever taken?",
		"What is something you are weirdly good at?",
		"What was the last thing you got really excited about?",
		"Which city would you live in for a year if you could?",
		"What is a small luxury you never regret spending on?",
		"What is your favourite way to spend an evening?",
	},
	{
		"What is something you have changed your mind about recently?",
		"Who has shaped who you are the most?",
		"What does a good friendship look like to you?",
		"What is a memory you would love to relive?",
		"What are you working on in yourself right now?",
		"When do you feel most like yourself?",
		"What is a risk you are glad you took?",
		"What is something you wish people asked you about more?",
	},
	{
		"What does a friend do that means a lot to you?",
		"What is something you find hard to ask for?",
		"What does home mean to you?",
		"What is a dream you have not told many people?",
		"What do you hope the next five years bring?",
		"What have you learned about yourself from an old friendship?",
		"What is one thing you would like us to do together?",
		"What made you smile during this conversation?",
	},
}

type Talk struct {
	Base
	Coop  bool   `json:"coop"`
	Card  string `json:"card"`
	Level int    `json:"level"` // 1 light, 2 deeper, 3 closest
	Round int    `json:"round"`
	Total int    `json:"total"`
	S     struct {
		Deck []string
	} `json:"secret"`
}

func newTalk(n int) Game {
	g := &Talk{Base: newBase(n), Coop: true, Total: 12}
	for _, level := range talkCards {
		for _, i := range mrand.Perm(len(level))[:4] {
			g.S.Deck = append(g.S.Deck, level[i])
		}
	}
	g.draw()
	return g
}

func (g *Talk) draw() {
	g.Card, g.Level = g.S.Deck[g.Round], g.Round/4+1
	g.Round++
}

func (g *Talk) Act(p int, raw json.RawMessage) error {
	var a struct{ Next bool }
	if err := g.check(p); err != nil {
		return err
	}
	if json.Unmarshal(raw, &a) != nil || !a.Next {
		return errBad
	}
	if g.Round >= g.Total {
		g.finish()
		return nil
	}
	g.draw()
	g.next()
	return nil
}
