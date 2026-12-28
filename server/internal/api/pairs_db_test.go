package api

import (
	"fmt"
	"os"
	"slices"
	"testing"
	"time"
)

// pairRows lists what is recorded, as "a b day games friends first".
func (a *App) pairRows(t *testing.T) []string {
	t.Helper()
	rows, err := a.db.Query(`SELECT a, b, day::text, games, friends, first_time FROM pair_days ORDER BY a, b, day`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var x, y int64
		var day string
		var games int
		var friends, first bool
		if err := rows.Scan(&x, &y, &day, &games, &friends, &first); err != nil {
			t.Fatal(err)
		}
		out = append(out, fmt.Sprint(x, y, day, games, friends, first))
	}
	return out
}

func TestGamesPlayedTogetherAreRecorded(t *testing.T) {
	a := deletionApp(t)
	asha := a.testAccount(t, "asha", "secret1")
	ravi := a.testAccount(t, "ravi", "secret1")
	mina := a.testAccount(t, "mina", "secret1")
	day := pairDay(time.Now())

	// Alone with computer players: there is no pair.
	a.recordResult([]int64{asha, -7, -8}, nil, true)
	if got := a.pairRows(t); len(got) != 0 {
		t.Fatalf("a game against the computer recorded %v", got)
	}

	// Two people, a computer player beside them, seated in either order.
	a.recordResult([]int64{ravi, asha, -7}, nil, true)
	a.recordResult([]int64{asha, ravi}, []int64{asha}, false)
	want := []string{fmt.Sprint(asha, ravi, day, 2, false, true)}
	if got := a.pairRows(t); !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}

	// Becoming friends later the same day leaves how that day began. A third
	// player makes two more pairs, one of them friends from the start.
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE), ($3, $1, TRUE)`, asha, ravi, mina); err != nil {
		t.Fatal(err)
	}
	a.recordResult([]int64{mina, ravi, asha}, nil, false)
	want = []string{
		fmt.Sprint(asha, ravi, day, 3, false, true),
		fmt.Sprint(asha, mina, day, 1, true, true),
		fmt.Sprint(ravi, mina, day, 1, false, true),
	}
	slices.Sort(want)
	got := a.pairRows(t)
	slices.Sort(got)
	if !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

// Midnight is the middle of an evening's play, not the end of it.
func TestANightIsOneDay(t *testing.T) {
	for at, want := range map[time.Time]string{
		time.Date(2026, 3, 5, 23, 58, 0, 0, ist):      "2026-03-05",
		time.Date(2026, 3, 6, 0, 2, 0, 0, ist):        "2026-03-05",
		time.Date(2026, 3, 6, 3, 59, 0, 0, ist):       "2026-03-05",
		time.Date(2026, 3, 6, 4, 0, 0, 0, ist):        "2026-03-06",
		time.Date(2026, 3, 5, 22, 30, 0, 0, time.UTC): "2026-03-06", // 4 a.m. in India
	} {
		if got := pairDay(at); got != want {
			t.Errorf("%v counts under %s, want %s", at, got, want)
		}
	}
}

// A pair is new only once. Old days are purged, so what is left on record
// cannot say: recent still knows.
func TestAPairIsNewOnlyOnce(t *testing.T) {
	a := deletionApp(t)
	asha := a.testAccount(t, "asha", "secret1")
	ravi := a.testAccount(t, "ravi", "secret1")
	mina := a.testAccount(t, "mina", "secret1")
	// asha and ravi played before, and no day of it is left. asha and mina
	// still have an earlier day on record.
	if _, err := a.db.Exec(`INSERT INTO recent (a, b) VALUES ($1, $2), ($2, $1)`, asha, ravi); err != nil {
		t.Fatal(err)
	}
	if _, err := a.db.Exec(`INSERT INTO pair_days (a, b, day, first_time) VALUES ($1, $2, $3::date - 3, TRUE)`,
		asha, mina, pairDay(time.Now())); err != nil {
		t.Fatal(err)
	}
	a.recordResult([]int64{asha, ravi}, nil, false)
	a.recordResult([]int64{asha, mina}, nil, false)
	if n := a.count(t, `SELECT count(*) FROM pair_days WHERE day = $1::date`, pairDay(time.Now())); n != 2 {
		t.Fatalf("%d pairs recorded today, want 2", n)
	}
	if n := a.count(t, `SELECT count(*) FROM pair_days WHERE first_time AND day = $1::date`, pairDay(time.Now())); n != 0 {
		t.Fatalf("%d pairs counted as new again", n)
	}
}

func TestOldGamesPlayedTogetherArePurged(t *testing.T) {
	a := deletionApp(t)
	asha := a.testAccount(t, "asha", "secret1")
	ravi := a.testAccount(t, "ravi", "secret1")
	if _, err := a.db.Exec(`INSERT INTO pair_days (a, b, day) VALUES
		($1, $2, $3::date - 181), ($1, $2, $3::date - 180), ($1, $2, $3::date)`, asha, ravi, today()); err != nil {
		t.Fatal(err)
	}
	if err := a.PurgePairs(); err != nil {
		t.Fatal(err)
	}
	if n := a.count(t, `SELECT count(*) FROM pair_days`); n != 2 {
		t.Fatalf("%d days left, want the 2 that are 180 days old or younger", n)
	}
}

// The query the owner runs, run as written.
func TestPairsReport(t *testing.T) {
	a := deletionApp(t)
	query, err := os.ReadFile("../../../deploy/pairs.sql")
	if err != nil {
		t.Fatal(err)
	}
	var ids []int64
	for _, name := range []string{"asha", "ravi", "mina", "dev_1", "dev_2"} {
		ids = append(ids, a.testAccount(t, name, "secret1"))
	}
	now, err := time.Parse("2006-01-02", pairDay(time.Now()))
	if err != nil {
		t.Fatal(err)
	}
	// The Monday of the week four weeks back.
	monday := now.AddDate(0, 0, -28-(int(now.AddDate(0, 0, -28).Weekday())+6)%7)
	const first, again = true, false
	played := func(x, y int, on time.Time, games int, friends, firstTime bool) {
		t.Helper()
		if _, err := a.db.Exec(`INSERT INTO pair_days (a, b, day, games, friends, first_time) VALUES ($1, $2, $3::date, $4, $5, $6)`,
			ids[x], ids[y], on.Format("2006-01-02"), games, friends, firstTime); err != nil {
			t.Fatal(err)
		}
	}
	// Back a week later to the day, after a rematch on the first one.
	played(0, 1, monday, 2, false, first)
	played(0, 1, monday.AddDate(0, 0, 7), 1, true, again)
	// Back a day too late.
	played(0, 2, monday.AddDate(0, 0, 6), 1, false, first)
	played(0, 2, monday.AddDate(0, 0, 14), 1, false, again)
	// Friends already, and not back.
	played(1, 2, monday.AddDate(0, 0, 1), 1, true, first)
	// Too new to judge. Too old to show although they played lately. And a
	// pair whose first day has been purged, which is not new for that.
	played(3, 4, now, 1, false, first)
	played(0, 3, now.AddDate(0, 0, -120), 1, false, first)
	played(0, 3, now.AddDate(0, 0, -20), 1, false, again)
	played(1, 3, monday, 1, false, again)

	rows, err := a.db.Query(string(query))
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	got := []string{}
	for rows.Next() {
		var week time.Time
		var metAs, percent string
		var pairs, rematched, back int
		if err := rows.Scan(&week, &metAs, &pairs, &rematched, &back, &percent); err != nil {
			t.Fatal(err)
		}
		got = append(got, fmt.Sprint(week.Format("2006-01-02"), "|", metAs, "|", pairs, rematched, back, "|", percent))
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	w := monday.Format("2006-01-02")
	want := []string{
		fmt.Sprint(w, "|", "not yet friends", "|", 2, 1, 1, "|", "50.0"),
		fmt.Sprint(w, "|", "friends", "|", 1, 0, 0, "|", "0.0"),
	}
	if !slices.Equal(got, want) {
		t.Fatalf("report:\n got %q\nwant %q", got, want)
	}
}
