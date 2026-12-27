package api

import (
	"testing"
	"time"
)

func TestLevelOf(t *testing.T) {
	for _, c := range []struct{ xp, level, at, next int }{
		{0, 1, 0, 50}, {49, 1, 0, 50}, {50, 2, 50, 200}, {199, 2, 50, 200}, {200, 3, 200, 450}, {800, 5, 800, 1250},
	} {
		l, a, n := levelOf(c.xp)
		if l != c.level || a != c.at || n != c.next {
			t.Errorf("levelOf(%d) = %d,%d,%d want %d,%d,%d", c.xp, l, a, n, c.level, c.at, c.next)
		}
	}
}

func TestRewardFor(t *testing.T) {
	const day, yday, old = "2026-12-27", "2026-12-26", "2026-12-20"
	cases := []struct {
		name               string
		streak             int
		last               string
		won, friend        bool
		roll               float64
		gain, bonus, after int
	}{
		{"first ever game", 0, "", false, false, 0.9, 15, 0, 1},
		{"second game today adds no streak", 3, day, false, false, 0.9, 10, 0, 3},
		{"continued from yesterday", 3, yday, false, false, 0.9, 30, 0, 4},
		{"missed a day resets", 9, old, false, false, 0.9, 15, 0, 1},
		{"streak bonus stops at 7 days", 20, yday, false, false, 0.9, 45, 0, 21},
		{"win with a friend", 3, day, true, true, 0.9, 25, 0, 3},
		{"smallest lucky bonus", 3, day, false, false, 0.0, 15, 5, 3},
		{"largest lucky bonus", 3, day, false, false, 0.249, 35, 25, 3},
		{"just missed the bonus", 3, day, false, false, 0.25, 10, 0, 3},
	}
	for _, c := range cases {
		r := rewardFor(c.streak, c.last, day, c.won, c.friend, c.roll)
		if r.gain != c.gain || r.bonus != c.bonus || r.streak != c.after {
			t.Errorf("%s: got %+v want gain %d bonus %d streak %d", c.name, r, c.gain, c.bonus, c.after)
		}
	}
}

func TestNextStreak(t *testing.T) {
	for _, c := range []struct {
		streak    int
		last, day string
		want      int
	}{
		{0, "", "2026-12-27", 1},
		{3, "2026-12-26", "2026-12-27", 4},
		{3, "2026-12-27", "2026-12-27", 3},
		{9, "2026-12-20", "2026-12-27", 1},
	} {
		if got := nextStreak(c.streak, c.last, c.day); got != c.want {
			t.Errorf("nextStreak(%d, %q, %q) = %d, want %d", c.streak, c.last, c.day, got, c.want)
		}
	}
}

func TestShownStreak(t *testing.T) {
	const day = "2026-12-27"
	if shownStreak(4, day, day) != 4 || shownStreak(4, "2026-12-26", day) != 4 {
		t.Error("a streak played today or yesterday is still alive")
	}
	if shownStreak(4, "2026-12-25", day) != 0 || shownStreak(0, "", day) != 0 {
		t.Error("a streak that missed a day shows 0")
	}
}

func TestWeekStart(t *testing.T) {
	for day, want := range map[string]string{
		"2026-12-27": "2026-12-21", // Sunday belongs to the week that began Monday
		"2026-12-28": "2026-12-28", // Monday
		"2027-01-01": "2026-12-28", // Friday, across the new year
	} {
		if got := weekStart(day); got != want {
			t.Errorf("weekStart(%s) = %s, want %s", day, got, want)
		}
	}
}

func TestMissions(t *testing.T) {
	day := "2026-12-27"
	ms := missionsFor(day, tally{})
	if len(ms) != 3 || ms[0].ID != "play" || ms[1].ID == ms[2].ID {
		t.Fatalf("missions: %+v", ms)
	}
	for _, m := range ms {
		if m.Done || m.Have != 0 {
			t.Errorf("%s done with nothing played", m.ID)
		}
	}
	// The first game completes "play a game" and pays it once.
	if got := missionXP(day, tally{}, tally{games: 1}); got < 10 {
		t.Errorf("first game paid %d", got)
	}
	if got := missionXP(day, tally{games: 5, people: 5, friend: 5, wins: 5}, tally{games: 6, people: 6, friend: 6, wins: 6}); got != 0 {
		t.Errorf("finished missions paid again: %d", got)
	}
	// Seven days in a row never repeat a mission within a day.
	d, _ := time.Parse("2006-01-02", day)
	for i := 0; i < 7; i++ {
		ms := missionsFor(d.AddDate(0, 0, i).Format("2006-01-02"), tally{})
		if ms[1].ID == ms[2].ID {
			t.Errorf("day %d repeats %s", i, ms[1].ID)
		}
	}
}

func TestFrozen(t *testing.T) {
	day := "2026-12-27"
	if l, used := frozen("2026-12-25", day, 1); l != "2026-12-26" || !used {
		t.Fatal("one missed day with a freeze should count as yesterday")
	}
	if l, used := frozen("2026-12-25", day, 0); l != "2026-12-25" || used {
		t.Fatal("no freeze, no cover")
	}
	if _, used := frozen("2026-12-24", day, 2); used {
		t.Fatal("two missed days are not covered")
	}
	if _, used := frozen("2026-12-26", day, 1); used {
		t.Fatal("a freeze is not used when no day was missed")
	}
	if _, used := frozen("", day, 1); used {
		t.Fatal("a new player uses no freeze")
	}
}
