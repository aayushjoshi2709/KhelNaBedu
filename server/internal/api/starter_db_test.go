package api

import (
	"bytes"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"sync"
	"testing"

	"github.com/redis/go-redis/v9"
)

// These tests run the reward rules against a real Postgres and Redis. They
// are skipped unless TEST_DATABASE_URL names a database that may be written
// to (TEST_REDIS_URL defaults to database 15 on localhost). Each test works
// in a schema of its own and drops it afterwards, so nothing is left behind.
//
//	createdb khelnabedu_test
//	TEST_DATABASE_URL=postgres://localhost:5432/khelnabedu_test?sslmode=disable go test ./internal/api/

func testApp(t *testing.T) *App {
	t.Helper()
	raw := os.Getenv("TEST_DATABASE_URL")
	if raw == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	t.Setenv("PUSH_URL", "off") // never send a real push from a test
	admin, err := sql.Open("pgx", raw)
	if err != nil {
		t.Fatal(err)
	}
	b := make([]byte, 6)
	rand.Read(b)
	schema := "t_" + hex.EncodeToString(b)
	if _, err := admin.Exec(`CREATE SCHEMA ` + schema); err != nil {
		t.Fatalf("test database: %v", err)
	}
	u, err := url.Parse(raw)
	if err != nil {
		t.Fatal(err)
	}
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()
	db, err := sql.Open("pgx", u.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		db.Close()
		admin.Exec(`DROP SCHEMA ` + schema + ` CASCADE`)
		admin.Close()
	})
	if err := Migrate(db); err != nil {
		t.Fatal(err)
	}
	opt, err := redis.ParseURL(env("TEST_REDIS_URL", "redis://localhost:6379/15"))
	if err != nil {
		t.Fatal(err)
	}
	rdb := redis.NewClient(opt)
	t.Cleanup(func() { rdb.Close() })
	if err := rdb.Ping(t.Context()).Err(); err != nil {
		t.Skipf("no Redis for the test: %v", err)
	}
	return New(db, rdb, []byte("test-secret"))
}

func (a *App) testUser(t *testing.T, name string) int64 {
	t.Helper()
	var id int64
	if err := a.db.QueryRow(`INSERT INTO users (username, pass) VALUES ($1, 'x') RETURNING id`, name).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

// state is what the tests read back about a player.
type state struct{ xp, coins, starter, gain, bonus, played, wins int }

func (a *App) testState(t *testing.T, id int64) state {
	t.Helper()
	var s state
	if err := a.db.QueryRow(`SELECT xp, coins, starter, last_gain, last_bonus, played, wins FROM users WHERE id = $1`, id).
		Scan(&s.xp, &s.coins, &s.starter, &s.gain, &s.bonus, &s.played, &s.wins); err != nil {
		t.Fatal(err)
	}
	return s
}

func (a *App) testTally(t *testing.T, id int64) tally {
	t.Helper()
	var c tally
	a.db.QueryRow(`SELECT games, people, friend, wins FROM daily WHERE uid = $1 AND day = $2::date`, id, today()).
		Scan(&c.games, &c.people, &c.friend, &c.wins)
	return c
}

// testCall runs one handler as the given player and returns the status and body.
func (a *App) testCall(h http.HandlerFunc, uid int64, path string, body any) (int, []byte) {
	var rd bytes.Buffer
	method := http.MethodGet
	if body != nil {
		method = http.MethodPost
		json.NewEncoder(&rd).Encode(body)
	}
	req := httptest.NewRequest(method, path, &rd)
	req.Header.Set("Authorization", "Bearer "+a.sign(uid, "t"))
	w := httptest.NewRecorder()
	h(w, req)
	return w.Code, w.Body.Bytes()
}

// The whole path of a new player: a game against the computer, a game with a
// person at a table that also has a computer player, a friend, a game with
// that friend. Every step is paid exactly once, to the right people.
func TestStepsArePaidOnceEach(t *testing.T) {
	a := testApp(t)
	asha, ravi := a.testUser(t, "asha"), a.testUser(t, "ravi")
	day := today()

	// A new player sees the four steps, none done.
	code, body := a.testCall(a.missions, asha, "/api/missions", nil)
	var steps []mission
	if code != 200 || json.Unmarshal(body, &steps) != nil || len(steps) != 4 {
		t.Fatalf("new player's missions: %d %s", code, body)
	}
	for _, s := range steps {
		if !s.Start || s.Done {
			t.Fatalf("new player's step %+v", s)
		}
	}
	if s := a.testState(t, asha); s.xp != 0 || s.starter != 0 {
		t.Fatalf("reading the steps paid something: %+v", s)
	}

	// 1. Asha alone against the computer: only "first".
	a.recordResult([]int64{asha, -7}, nil, true)
	s := a.testState(t, asha)
	c := a.testTally(t, asha)
	if s.starter != 1 || c != (tally{games: 1}) || s.played != 0 {
		t.Fatalf("after a game against the computer: %+v tally %+v", s, c)
	}
	want := rewardFor(0, "", day, false, false, 1).gain + missionXP(day, tally{}, c) + starterXP(0, 1)
	if s.gain-s.bonus != want || s.xp != s.gain || s.coins != s.xp {
		t.Fatalf("first game paid %d (bonus %d), want %d without the bonus; xp %d coins %d", s.gain, s.bonus, want, s.xp, s.coins)
	}

	// 2. Asha and Ravi at a table that also seats a computer player. The game
	// is practice (no win, not on the board), but each met another person.
	before, wasA := s, c
	a.recordResult([]int64{asha, ravi, -8}, []int64{asha}, true)
	s, c = a.testState(t, asha), a.testTally(t, asha)
	if s.starter != 3 || c.people != 1 || c.games != 2 || c.wins != 0 || s.played != 0 || s.wins != 0 {
		t.Fatalf("after a game with a person and a computer player: %+v tally %+v", s, c)
	}
	want = rewardFor(1, day, day, false, false, 1).gain + missionXP(day, wasA, c) + starterXP(1, 3)
	if s.gain-s.bonus != want || s.xp != before.xp+s.gain {
		t.Fatalf("that game paid Asha %d (bonus %d), want %d without the bonus", s.gain, s.bonus, want)
	}
	if r := a.testState(t, ravi); r.starter != 3 || a.testTally(t, ravi).people != 1 {
		t.Fatalf("Ravi after the same game: %+v", r)
	}

	// 3. Asha asks Ravi to be friends. Asking pays nothing.
	before = s
	code, body = a.testCall(a.friendAdd, asha, "/api/friends/add", map[string]any{"id": ravi})
	var list friendList
	if code != 200 || json.Unmarshal(body, &list) != nil || list.XP != 0 || len(list.Sent) != 1 {
		t.Fatalf("sending a request: %d %s", code, body)
	}
	if s = a.testState(t, asha); s.xp != before.xp || s.starter != 3 {
		t.Fatalf("a request nobody answered was paid: %+v", s)
	}
	if _, xp, err := a.starterSync(asha); err != nil || xp != 0 {
		t.Fatalf("sync after a pending request: xp %d err %v", xp, err)
	}

	// Ravi accepts: now both have a friend, and both are paid for it, once.
	ravi0 := a.testState(t, ravi)
	code, body = a.testCall(a.friendAdd, ravi, "/api/friends/add", map[string]any{"id": asha})
	list = friendList{}
	if code != 200 || json.Unmarshal(body, &list) != nil || list.XP != 15 || len(list.Friends) != 1 {
		t.Fatalf("accepting a request: %d %s", code, body)
	}
	if r := a.testState(t, ravi); r.starter != 7 || r.xp != ravi0.xp+15 || r.coins != r.xp {
		t.Fatalf("Ravi after accepting: %+v (was %+v)", r, ravi0)
	}
	if s = a.testState(t, asha); s.starter != 7 || s.xp != before.xp+15 || s.coins != s.xp {
		t.Fatalf("Asha after Ravi accepted: %+v (was %+v)", s, before)
	}
	for _, id := range []int64{asha, ravi} {
		if _, xp, err := a.starterSync(id); err != nil || xp != 0 {
			t.Fatalf("the friend step was paid twice: xp %d err %v", xp, err)
		}
	}

	// 4. They play together, no computer player: the last step, and a real win.
	before, wasA = s, a.testTally(t, asha)
	a.recordResult([]int64{asha, ravi}, []int64{asha}, false)
	s, c = a.testState(t, asha), a.testTally(t, asha)
	if s.starter != starterAll || c.friend != 1 || c.people != 2 || c.wins != 1 || s.played != 1 || s.wins != 1 {
		t.Fatalf("after a game with a friend: %+v tally %+v", s, c)
	}
	want = rewardFor(1, day, day, true, true, 1).gain + missionXP(day, wasA, c) + starterXP(7, starterAll)
	if s.gain-s.bonus != want || s.xp != before.xp+s.gain || s.coins != s.xp {
		t.Fatalf("the game with a friend paid Asha %d (bonus %d), want %d without the bonus", s.gain, s.bonus, want)
	}
	if r := a.testState(t, ravi); r.starter != starterAll || r.wins != 0 || r.played != 1 {
		t.Fatalf("Ravi after the game with a friend: %+v", r)
	}

	// /api/me counts recorded games, practice included: three so far.
	if u, err := a.user(asha); err != nil || u.Games != 3 {
		t.Fatalf("games recorded for Asha: %d, err %v", u.Games, err)
	}

	// With all four done, the daily missions take their place.
	code, body = a.testCall(a.missions, asha, "/api/missions", nil)
	var daily []mission
	if code != 200 || json.Unmarshal(body, &daily) != nil || len(daily) != 3 {
		t.Fatalf("missions after the steps: %d %s", code, body)
	}
	for _, m := range daily {
		if m.Start {
			t.Fatalf("a step is still listed after all four: %+v", m)
		}
	}
	// And nothing more is ever paid for the steps.
	before = s
	a.recordResult([]int64{asha, ravi}, nil, false)
	s = a.testState(t, asha)
	want = rewardFor(1, day, day, false, true, 1).gain + missionXP(day, c, a.testTally(t, asha))
	if s.gain-s.bonus != want {
		t.Fatalf("a later game paid %d (bonus %d), want %d without the bonus", s.gain, s.bonus, want)
	}
}

// Asking a stranger and taking the request back earns nothing at any point,
// and neither does a request that was declined.
func TestFriendRequestAloneEarnsNothing(t *testing.T) {
	a := testApp(t)
	x, y := a.testUser(t, "xena"), a.testUser(t, "yash")
	if code, body := a.testCall(a.friendAdd, x, "/api/friends/add", map[string]any{"id": y}); code != 200 {
		t.Fatalf("add: %d %s", code, body)
	}
	if code, body := a.testCall(a.friendRemove, x, "/api/friends/remove", map[string]any{"id": y}); code != 200 {
		t.Fatalf("withdraw: %d %s", code, body)
	}
	a.testCall(a.friendAdd, x, "/api/friends/add", map[string]any{"id": y})
	if code, body := a.testCall(a.friendRemove, y, "/api/friends/remove", map[string]any{"id": x}); code != 200 {
		t.Fatalf("decline: %d %s", code, body)
	}
	for _, id := range []int64{x, y} {
		a.testCall(a.missions, id, "/api/missions", nil)
		if s := a.testState(t, id); s.xp != 0 || s.coins != 0 || s.starter != 0 {
			t.Fatalf("player %d was paid for a request that led nowhere: %+v", id, s)
		}
	}
}

// A declined person can ask again, but it never reaches the one who declined
// them. Adding them afterwards makes the two friends.
func TestDeclineSticks(t *testing.T) {
	a := testApp(t)
	x, y := a.testUser(t, "xena"), a.testUser(t, "yash")
	list := func(who int64) friendList {
		t.Helper()
		l, err := a.friendList(who)
		if err != nil {
			t.Fatal(err)
		}
		return l
	}
	a.testCall(a.friendAdd, x, "/api/friends/add", map[string]any{"id": y})
	a.testCall(a.friendRemove, y, "/api/friends/remove", map[string]any{"id": x})
	a.testCall(a.friendAdd, x, "/api/friends/add", map[string]any{"id": y})
	if l := list(y); len(l.Requests) != 0 || len(l.Friends) != 0 {
		t.Fatalf("a declined request came back: %+v", l)
	}
	if l := list(x); len(l.Sent) != 1 {
		t.Fatalf("the sender should see it as waiting: %+v", l)
	}
	a.testCall(a.friendAdd, y, "/api/friends/add", map[string]any{"id": x})
	if l := list(y); len(l.Friends) != 1 {
		t.Fatalf("adding them should make friends: %+v", l)
	}
	if a.declined(y, x) {
		t.Fatal("the decline should be forgotten")
	}
}

// Taking back your own request is not a decline: the other person's later
// request arrives as usual.
func TestWithdrawIsNotADecline(t *testing.T) {
	a := testApp(t)
	x, y := a.testUser(t, "xena"), a.testUser(t, "yash")
	a.testCall(a.friendAdd, x, "/api/friends/add", map[string]any{"id": y})
	a.testCall(a.friendRemove, x, "/api/friends/remove", map[string]any{"id": y})
	a.testCall(a.friendAdd, y, "/api/friends/add", map[string]any{"id": x})
	l, err := a.friendList(x)
	if err != nil || len(l.Requests) != 1 {
		t.Fatalf("the request should arrive: %v %+v", err, l)
	}
}

// Someone whose request was turned down is not suggested as a friend to add.
func TestDeclinedPlayerIsMarkedInRecent(t *testing.T) {
	a := testApp(t)
	x, y := a.testUser(t, "xena"), a.testUser(t, "yash")
	if _, err := a.db.Exec(`INSERT INTO recent (a, b) VALUES ($1, $2)`, y, x); err != nil {
		t.Fatal(err)
	}
	recent := func() Friend {
		t.Helper()
		l, err := a.friendList(y)
		if err != nil || len(l.Recent) != 1 {
			t.Fatalf("recent: %v %+v", err, l.Recent)
		}
		return l.Recent[0]
	}
	if recent().Declined {
		t.Fatal("nothing declined yet")
	}
	a.testCall(a.friendAdd, x, "/api/friends/add", map[string]any{"id": y})
	a.testCall(a.friendRemove, y, "/api/friends/remove", map[string]any{"id": x})
	if r := recent(); !r.Declined || r.Tie != "" {
		t.Fatalf("declined, so it must be marked: %+v", r)
	}
	a.testCall(a.friendAdd, y, "/api/friends/add", map[string]any{"id": x})
	if r := recent(); r.Declined {
		t.Fatalf("adding them takes the decline back: %+v", r)
	}
}

// An account that never confirmed its email cannot send friend requests.
func TestUnconfirmedCannotAskToBeFriends(t *testing.T) {
	a := testApp(t)
	x, y := a.testUser(t, "xena"), a.testUser(t, "yash")
	if _, err := a.db.Exec(`UPDATE users SET verified = FALSE WHERE id = $1`, x); err != nil {
		t.Fatal(err)
	}
	if code, body := a.testCall(a.friendAdd, x, "/api/friends/add", map[string]any{"id": y}); code != 403 {
		t.Fatalf("add: %d %s", code, body)
	}
	if l, err := a.friendList(y); err != nil || len(l.Requests) != 0 {
		t.Fatalf("the request arrived: %v %+v", err, l.Requests)
	}
}

// Many readers at once (the app asks for missions from several screens) pay
// a finished step once, not once each.
func TestStepIsPaidOnceUnderLoad(t *testing.T) {
	a := testApp(t)
	x, y := a.testUser(t, "xena"), a.testUser(t, "yash")
	if _, err := a.db.Exec(`INSERT INTO friends (a, b, accepted) VALUES ($1, $2, TRUE)`, x, y); err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	var mu sync.Mutex
	total := 0
	for i := 0; i < 24; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, xp, err := a.starterSync(x)
			if err != nil {
				t.Error(err)
			}
			mu.Lock()
			total += xp
			mu.Unlock()
		}()
	}
	wg.Wait()
	if s := a.testState(t, x); total != 15 || s.xp != 15 || s.coins != 15 || s.starter != 4 {
		t.Fatalf("paid %d in total, player now %+v", total, s)
	}
}

// When the steps cannot be read, the answer is an error, never an empty list
// of open steps: the app keeps what it has on an error.
func TestMissionsFailLoudly(t *testing.T) {
	a := testApp(t)
	id := a.testUser(t, "zoya")
	// An account that no longer exists is told to log in again.
	if code, body := a.testCall(a.missions, id+1000, "/api/missions", nil); code != 401 {
		t.Fatalf("missing account: %d %s", code, body)
	}
	// A database that does not answer is a server error.
	broken := *a
	dead, err := sql.Open("pgx", "postgres://127.0.0.1:1/none?sslmode=disable&connect_timeout=1")
	if err != nil {
		t.Fatal(err)
	}
	defer dead.Close()
	broken.db = dead
	if code, body := broken.testCall(broken.missions, id, "/api/missions", nil); code != 500 {
		t.Fatalf("unreachable database: %d %s", code, body)
	}
	if _, _, err := broken.starterSync(id); err == nil {
		t.Fatal("starterSync hid a database error")
	}
}
