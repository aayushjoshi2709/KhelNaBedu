package api

import "testing"

func TestStarter(t *testing.T) {
	if starterAll != 15 {
		t.Fatalf("starterAll = %d", starterAll)
	}
	// A new player has met nothing and sees four open steps.
	if got := starterMet(life{}); got != 0 {
		t.Errorf("nothing done met %04b", got)
	}
	steps := starterList(0)
	if len(steps) != 4 {
		t.Fatalf("steps: %+v", steps)
	}
	for _, s := range steps {
		if s.Done || s.Have != 0 || !s.Start || s.XP <= 0 {
			t.Errorf("new step %+v", s)
		}
	}
	// A game against the computer meets only the first step.
	solo := starterMet(life{games: 1})
	if solo != 1 || starterXP(0, solo) != 10 {
		t.Errorf("solo game: met %04b, paid %d", solo, starterXP(0, solo))
	}
	// A game with a stranger meets the first two, and pays only the new one
	// when the first is already paid.
	met := starterMet(life{games: 2, people: 1})
	if met != 3 || starterXP(solo, met) != 15 {
		t.Errorf("first game with a person: met %04b, paid %d", met, starterXP(solo, met))
	}
	// A friend can come before any game. (Only an accepted request counts:
	// lifeOf sets added from accepted friendships.)
	if got := starterMet(life{added: true}); got != 4 {
		t.Errorf("friend only met %04b", got)
	}
	// Everything done pays everything once, and nothing a second time.
	all := starterMet(life{games: 3, people: 2, friend: 1, added: true})
	if all != starterAll || starterXP(0, all) != 65 || starterXP(all, all) != 0 {
		t.Errorf("all done: met %04b, paid %d then %d", all, starterXP(0, all), starterXP(all, all))
	}
	// The list ticks exactly the paid steps.
	for i, s := range starterList(5) {
		if want := i == 0 || i == 2; s.Done != want || (s.Have == s.Goal) != want {
			t.Errorf("step %d of paid=0101: %+v", i, s)
		}
	}
}

// A wrong or missing key must be said at start-up: deletion works without it,
// so nothing else would show that Apple's access is left in place.
func TestAppleRevokeProblemIsNamed(t *testing.T) {
	for _, name := range []string{"APPLE_CLIENT_IDS", "APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY"} {
		t.Setenv(name, "")
	}
	if got := AppleRevokeProblem(); got != "" || appleCanRevoke() {
		t.Errorf("with Apple off: %q, %v", got, appleCanRevoke())
	}
	t.Setenv("APPLE_CLIENT_IDS", "com.example.khelnabedu")
	if got := AppleRevokeProblem(); got != "APPLE_TEAM_ID is not set" {
		t.Errorf("no team: %q", got)
	}
	t.Setenv("APPLE_TEAM_ID", "T")
	t.Setenv("APPLE_KEY_ID", "K")
	t.Setenv("APPLE_PRIVATE_KEY", "not a key")
	if got := AppleRevokeProblem(); got == "" || appleCanRevoke() {
		t.Errorf("bad key: %q, %v", got, appleCanRevoke())
	}
}
