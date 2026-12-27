package games

import (
	"encoding/json"
	"errors"
	"math/rand"
	"sort"
	"strings"
	"time"
)

// Games in this file run on a clock: everyone plays at once and the room's
// ticker moves them forward.

// ---- Quiz Rush ----

const (
	quizRounds  = 6
	quizAnswer  = 12 * time.Second
	quizReveal  = 3 * time.Second
	wordRounds  = 6
	wordAnswer  = 25 * time.Second
	wordReveal  = 3 * time.Second
	tambolaGap  = 3500 * time.Millisecond
	tambolaSize = 15
)

// Each question lists the correct answer first; options are shuffled per game.
var quizBank = [][]string{
	{"What is the capital of India?", "New Delhi", "Mumbai", "Kolkata", "Chennai"},
	{"Which planet is known as the Red Planet?", "Mars", "Venus", "Jupiter", "Saturn"},
	{"How many players does a cricket team field?", "11", "9", "10", "12"},
	{"Who wrote India's national anthem?", "Rabindranath Tagore", "Bankim Chandra Chatterjee", "Sarojini Naidu", "Subramania Bharati"},
	{"Which is India's largest state by area?", "Rajasthan", "Madhya Pradesh", "Maharashtra", "Uttar Pradesh"},
	{"What is the national animal of India?", "Tiger", "Lion", "Elephant", "Leopard"},
	{"In which city is the Taj Mahal?", "Agra", "Jaipur", "Delhi", "Lucknow"},
	{"Which festival is called the festival of lights?", "Diwali", "Holi", "Onam", "Baisakhi"},
	{"Who was the first Prime Minister of India?", "Jawaharlal Nehru", "Sardar Patel", "Lal Bahadur Shastri", "Indira Gandhi"},
	{"What is the currency of Japan?", "Yen", "Won", "Yuan", "Baht"},
	{"Which gas do plants absorb from the air?", "Carbon dioxide", "Oxygen", "Nitrogen", "Hydrogen"},
	{"Who captained India to the 2011 Cricket World Cup?", "MS Dhoni", "Sourav Ganguly", "Virat Kohli", "Rahul Dravid"},
	{"Which Indian city is called the Pink City?", "Jaipur", "Udaipur", "Jodhpur", "Mysuru"},
	{"Which is the largest ocean?", "Pacific", "Atlantic", "Indian", "Arctic"},
	{"Which film has the line \"Kitne aadmi the?\"", "Sholay", "Deewaar", "Don", "Zanjeer"},
	{"What is ISRO's Mars orbiter mission called?", "Mangalyaan", "Chandrayaan", "Gaganyaan", "Aditya"},
	{"Which sport uses a shuttlecock?", "Badminton", "Tennis", "Squash", "Table tennis"},
	{"H2O is the chemical formula of what?", "Water", "Salt", "Oxygen", "Hydrogen peroxide"},
	{"Which state is famous for its backwaters?", "Kerala", "Goa", "Punjab", "Gujarat"},
	{"How many days are there in a leap year?", "366", "365", "364", "367"},
	{"Who is called the Missile Man of India?", "A. P. J. Abdul Kalam", "Vikram Sarabhai", "Homi Bhabha", "C. V. Raman"},
	{"What is the smallest prime number?", "2", "1", "3", "0"},
	{"Which is the highest mountain in the world?", "Mount Everest", "K2", "Kangchenjunga", "Nanda Devi"},
	{"Which city is the home of Bollywood?", "Mumbai", "Hyderabad", "Chennai", "Kolkata"},
	{"What is the national bird of India?", "Peacock", "Parrot", "Sparrow", "Eagle"},
	{"How many balls are bowled in one over?", "6", "5", "8", "4"},
	{"Who is called the God of Cricket?", "Sachin Tendulkar", "Kapil Dev", "Sunil Gavaskar", "Virat Kohli"},
	{"Which instrument did Ustad Zakir Hussain play?", "Tabla", "Sitar", "Flute", "Sarod"},
	{"Which is the longest river in India?", "Ganga", "Yamuna", "Godavari", "Narmada"},
	{"How many states does India have?", "28", "29", "27", "30"},
}

type Quiz struct {
	Base
	Q        string   `json:"q"`
	Opts     []string `json:"opts"`
	Num      int      `json:"num"`
	Total    int      `json:"total"`
	Ends     int64    `json:"ends"` // unix ms when the current phase ends
	Reveal   bool     `json:"reveal"`
	Correct  int      `json:"correct"` // -1 until the reveal
	Scores   []int    `json:"scores"`
	Answered []bool   `json:"answered"`
	Picks    []int    `json:"picks"` // shown only during the reveal
	S        struct {
		Order   []int
		Correct int
		Picks   []int
		End     time.Time
	} `json:"secret"`
}

func (g *Quiz) Wake() time.Time { return g.S.End }

func newQuiz(n int) Game {
	g := &Quiz{Base: newBase(n), Total: quizRounds, Scores: make([]int, n)}
	g.S.Order = rand.Perm(len(quizBank))[:quizRounds]
	g.Turn = -1
	g.ask(0)
	return g
}

func (g *Quiz) ask(i int) {
	q := quizBank[g.S.Order[i]]
	perm := rand.Perm(4)
	g.Opts = make([]string, 4)
	for at, src := range perm {
		g.Opts[at] = q[1+src]
		if src == 0 {
			g.S.Correct = at
		}
	}
	g.Q, g.Num, g.Reveal, g.Correct, g.Picks = q[0], i+1, false, -1, []int{}
	g.Answered, g.S.Picks = make([]bool, g.N), make([]int, g.N)
	for p := range g.S.Picks {
		g.S.Picks[p] = -1
	}
	g.S.End = time.Now().Add(quizAnswer)
	g.Ends = g.S.End.UnixMilli()
}

func (g *Quiz) show() {
	g.Reveal, g.Correct, g.Picks = true, g.S.Correct, g.S.Picks
	g.S.End = time.Now().Add(quizReveal)
	g.Ends = g.S.End.UnixMilli()
}

func (g *Quiz) Act(p int, raw json.RawMessage) error {
	var a struct{ A int }
	if err := g.check(p); err != nil {
		return err
	}
	if g.Reveal || g.Answered[p] || json.Unmarshal(raw, &a) != nil || a.A < 0 || a.A > 3 {
		return errBad
	}
	g.S.Picks[p], g.Answered[p] = a.A, true
	if a.A == g.S.Correct {
		g.Scores[p] += 10 + max(0, int(time.Until(g.S.End).Seconds()))
	}
	for _, done := range g.Answered {
		if !done {
			return nil
		}
	}
	g.show()
	return nil
}

func (g *Quiz) Tick(now time.Time) bool {
	if now.Before(g.S.End) {
		return false
	}
	if !g.Reveal {
		g.show()
	} else if g.Num == g.Total {
		g.finish(top(g.Scores)...)
	} else {
		g.ask(g.Num)
	}
	return true
}

// ---- Word Scramble ----

var wordBank = strings.Fields(`MANGO CRICKET MONSOON BIRYANI PEACOCK RICKSHAW FESTIVAL MARKET TEMPLE
	VILLAGE MOBILE FRIEND DOCTOR TEACHER SCHOOL GARDEN WINDOW BOTTLE ORANGE PLANET SILVER GUITAR JUNGLE
	KITCHEN HOLIDAY STATION DIAMOND BLANKET CHUTNEY SAMOSA KURTA RUPEE TIGER RIVER MUSIC DANCE TRAIN
	MONKEY BRIDGE CANDLE POCKET SUMMER WINTER FARMER`)

type Scramble struct {
	Base
	Letters string `json:"letters"`
	Round   int    `json:"round"`
	Total   int    `json:"total"`
	Ends    int64  `json:"ends"`
	Reveal  bool   `json:"reveal"`
	Answer  string `json:"answer"` // empty until the reveal
	LastWin int    `json:"lastWin"`
	Scores  []int  `json:"scores"`
	S       struct {
		Order []int
		Word  string
		End   time.Time
	} `json:"secret"`
}

func (g *Scramble) Wake() time.Time { return g.S.End }

func newScramble(n int) Game {
	g := &Scramble{Base: newBase(n), Total: wordRounds, Scores: make([]int, n)}
	g.S.Order = rand.Perm(len(wordBank))[:wordRounds]
	g.Turn = -1
	g.deal(0)
	return g
}

func (g *Scramble) deal(i int) {
	g.S.Word = wordBank[g.S.Order[i]]
	b := []byte(g.S.Word)
	for string(b) == g.S.Word {
		rand.Shuffle(len(b), func(x, y int) { b[x], b[y] = b[y], b[x] })
	}
	g.Letters, g.Round, g.Reveal, g.Answer, g.LastWin = string(b), i+1, false, "", -1
	g.S.End = time.Now().Add(wordAnswer)
	g.Ends = g.S.End.UnixMilli()
}

func (g *Scramble) show() {
	g.Reveal, g.Answer = true, g.S.Word
	g.S.End = time.Now().Add(wordReveal)
	g.Ends = g.S.End.UnixMilli()
}

func (g *Scramble) Act(p int, raw json.RawMessage) error {
	var a struct{ W string }
	if err := g.check(p); err != nil {
		return err
	}
	if g.Reveal || json.Unmarshal(raw, &a) != nil {
		return errBad
	}
	if strings.ToUpper(strings.TrimSpace(a.W)) != g.S.Word {
		return errors.New("Not the word, try again")
	}
	g.Scores[p]++
	g.LastWin = p
	g.show()
	return nil
}

func (g *Scramble) Tick(now time.Time) bool {
	if now.Before(g.S.End) {
		return false
	}
	if !g.Reveal {
		g.show()
	} else if g.Round == g.Total {
		g.finish(top(g.Scores)...)
	} else {
		g.deal(g.Round)
	}
	return true
}

// ---- Tambola (housie) ----

var tambolaPrizes = map[string]int{"early5": 10, "top": 15, "middle": 15, "bottom": 15, "full": 40}

type Tambola struct {
	Base
	Tickets [][]int        `json:"tickets"` // 15 numbers each: three rows of five
	Called  []int          `json:"called"`
	Last    int            `json:"last"`
	NextAt  int64          `json:"nextAt"`
	Claims  map[string]int `json:"claims"` // prize -> player, -1 while open
	Scores  []int          `json:"scores"`
	S       struct {
		Bag  []int
		Next time.Time
	} `json:"secret"`
}

func (g *Tambola) Wake() time.Time { return g.S.Next }

func newTambola(n int) Game {
	g := &Tambola{Base: newBase(n), Called: []int{}, Scores: make([]int, n), Claims: map[string]int{}}
	g.S.Bag, g.S.Next = rand.Perm(90), time.Now().Add(tambolaGap)
	g.Turn = -1
	g.NextAt = g.S.Next.UnixMilli()
	for prize := range tambolaPrizes {
		g.Claims[prize] = -1
	}
	for p := 0; p < n; p++ {
		t := rand.Perm(90)[:tambolaSize]
		for i := range t {
			t[i]++
		}
		for row := 0; row < 3; row++ {
			sort.Ints(t[row*5 : row*5+5])
		}
		g.Tickets = append(g.Tickets, t)
	}
	return g
}

func (g *Tambola) Tick(now time.Time) bool {
	if now.Before(g.S.Next) {
		return false
	}
	if len(g.S.Bag) == 0 {
		g.finish(top(g.Scores)...)
		return true
	}
	g.Last = g.S.Bag[0] + 1
	g.S.Bag = g.S.Bag[1:]
	g.Called = append(g.Called, g.Last)
	g.S.Next = now.Add(tambolaGap)
	g.NextAt = g.S.Next.UnixMilli()
	return true
}

func (g *Tambola) Act(p int, raw json.RawMessage) error {
	var a struct{ Claim string }
	if err := g.check(p); err != nil {
		return err
	}
	if json.Unmarshal(raw, &a) != nil {
		return errBad
	}
	points, ok := tambolaPrizes[a.Claim]
	if !ok {
		return errBad
	}
	if g.Claims[a.Claim] != -1 {
		return errors.New("Someone already claimed that")
	}
	hit := map[int]bool{}
	for _, v := range g.Called {
		hit[v] = true
	}
	count := func(nums []int) (n int) {
		for _, v := range nums {
			if hit[v] {
				n++
			}
		}
		return
	}
	t := g.Tickets[p]
	valid := false
	switch a.Claim {
	case "early5":
		valid = count(t) >= 5
	case "top":
		valid = count(t[0:5]) == 5
	case "middle":
		valid = count(t[5:10]) == 5
	case "bottom":
		valid = count(t[10:15]) == 5
	case "full":
		valid = count(t) == tambolaSize
	}
	if !valid {
		return errors.New("Not yet, check your ticket")
	}
	g.Claims[a.Claim] = p
	g.Scores[p] += points
	if a.Claim == "full" {
		g.finish(top(g.Scores)...)
	}
	return nil
}
