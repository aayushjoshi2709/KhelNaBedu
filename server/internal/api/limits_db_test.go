package api

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"
)

// tryLogin types a name and a password into the sign-in box.
func (a *App) tryLogin(t *testing.T, login, password string) (int, string) {
	t.Helper()
	code, out := a.as(t, 0, "POST", "/api/login", map[string]any{"username": login, "password": password})
	why, _ := out["error"].(string)
	return code, why
}

// post sends body and hands back the whole reply.
func (a *App) post(t *testing.T, path string, body any) *httptest.ResponseRecorder {
	var buf bytes.Buffer
	json.NewEncoder(&buf).Encode(body)
	w := httptest.NewRecorder()
	a.Handler().ServeHTTP(w, httptest.NewRequest("POST", path, &buf))
	return w
}

// gone checks that the tries under each key, and the day's, are forgotten.
func (a *App) gone(t *testing.T, keys ...string) {
	t.Helper()
	for _, k := range keys {
		if n := a.rdb.Exists(context.Background(), k, dayKey(k)).Val(); n != 0 {
			t.Fatalf("%s is still counted", k)
		}
	}
}

// wrong gives n wrong passwords, each of which has to be checked and refused.
func (a *App) wrong(t *testing.T, login string, n int) {
	t.Helper()
	for i := range n {
		if code, why := a.tryLogin(t, login, "not-it"); code != 401 {
			t.Fatalf("wrong password %d for %q: %d %q", i+1, login, code, why)
		}
	}
}

func TestWrongPasswordsPauseOnlyThatWayIn(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")

	a.wrong(t, "amy", passTries)
	code, why := a.tryLogin(t, "amy", "secret1")
	if code != 429 || why != "Too many wrong passwords. Wait 15 minutes, log in with your email address, or use Forgot password" {
		t.Fatalf("after %d wrong ones, the right one: %d %q", passTries, code, why)
	}
	// Capitals and spaces do not buy more tries.
	if code, _ := a.tryLogin(t, "  AMY ", "secret1"); code != 429 {
		t.Fatalf("another spelling of the same name: %d", code)
	}
	left := a.rdb.PTTL(context.Background(), fmt.Sprintf(keyLoginName, amy)).Val()
	if left <= 14*time.Minute || left > passPause {
		t.Fatalf("the pause lasts %v", left)
	}
	// Someone who only knows the username cannot keep its owner out.
	if code, why := a.tryLogin(t, "amy@example.com", "secret1"); code != 200 {
		t.Fatalf("by email while the username rests: %d %q", code, why)
	}
	a.wrong(t, "amy@example.com", passTries)
	code, why = a.tryLogin(t, "Amy@Example.com", "secret1")
	if code != 429 || why != "Too many wrong passwords. Wait 15 minutes, or use Forgot password" {
		t.Fatalf("by email after too many: %d %q", code, why)
	}
}

func TestRightPasswordForgetsTheWrongOnes(t *testing.T) {
	a := deletionApp(t)
	bea := a.testAccount(t, "bea", "secret1")

	a.wrong(t, "bea", passTries-1)
	if code, why := a.tryLogin(t, "bea", "secret1"); code != 200 {
		t.Fatalf("the right one on the last try: %d %q", code, why)
	}
	a.gone(t, fmt.Sprintf(keyLoginName, bea))
	a.wrong(t, "bea", passTries)
	if code, _ := a.tryLogin(t, "bea", "secret1"); code != 429 {
		t.Fatalf("the count did not start again: %d", code)
	}
}

// A refusal must not say whether there is an account of that name.
func TestANameNobodyHasIsPausedTheSameWay(t *testing.T) {
	a := deletionApp(t)
	a.testAccount(t, "cal", "secret1")
	b := make([]byte, 4)
	rand.Read(b)
	nobody := "no" + hex.EncodeToString(b)
	a.passForget(a.loginKey(0, nobody)) // Redis outlives a test run

	a.wrong(t, "cal", passTries)
	a.wrong(t, nobody, passTries)
	code, why := a.tryLogin(t, "cal", "not-it")
	other, whyOther := a.tryLogin(t, nobody, "not-it")
	if code != 429 || other != code || whyOther != why {
		t.Fatalf("an account: %d %q; nobody: %d %q", code, why, other, whyOther)
	}
	// Capitals and spaces get no further with either.
	for _, login := range []string{" CAL ", " " + strings.ToUpper(nobody) + " "} {
		if code, why := a.tryLogin(t, login, "not-it"); code != 429 {
			t.Fatalf("%q: %d %q", login, code, why)
		}
	}
}

// Which count a made-up name shares cannot be worked out without the server's
// secret, or one could be picked to share the count of any address.
func TestSharedCountsNeedTheSecret(t *testing.T) {
	a, b := &App{secret: []byte("one")}, &App{secret: []byte("two")}
	for i := range 20 {
		name := fmt.Sprintf("nobody_%d", i)
		if a.loginKey(0, name) != b.loginKey(0, name) {
			return
		}
	}
	t.Fatal("the counts do not depend on the secret")
}

// Past its limit a reset code is refused like any wrong one, or like a name
// nobody has: else the refusals would pair a username with its email address.
func TestResetRefusalsTellNothing(t *testing.T) {
	a := deletionApp(t)
	a.testAccount(t, "hal", "secret1")
	reset := func(login string) (int, string) {
		code, out := a.as(t, 0, "POST", "/api/password/reset", map[string]any{"login": login, "code": "000000", "password": "newpass1"})
		why, _ := out["error"].(string)
		return code, why
	}
	code, why := reset("nobody@example.com")
	if code != 400 {
		t.Fatalf("a name nobody has: %d %q", code, why)
	}
	for _, login := range []string{"hal", "hal@example.com"} {
		for i := range codeMaxTry + 1 {
			if got, said := reset(login); got != code || said != why {
				t.Fatalf("%s, try %d: %d %q, want %d %q", login, i+1, got, said, code, why)
			}
		}
	}
}

// Made-up names share a fixed number of counts, so that they cannot fill Redis.
func TestMadeUpNamesCannotFillRedis(t *testing.T) {
	a := &App{secret: []byte("secret")}
	seen := map[string]bool{}
	for i := range 50000 {
		seen[a.loginKey(0, fmt.Sprintf("nobody_%d", i))] = true
	}
	if len(seen) > otherCounts || len(seen) < otherCounts/2 {
		t.Fatalf("%d names made %d counts", 50000, len(seen))
	}
}

func TestWrongPasswordsHaveADailyEnd(t *testing.T) {
	a := deletionApp(t)
	dee := a.testAccount(t, "dee", "secret1")
	day := dayKey(fmt.Sprintf(keyLoginName, dee))
	ctx := context.Background()
	a.wrong(t, "dee", 1)
	if left := a.rdb.PTTL(ctx, day).Val(); left <= 23*time.Hour || left > passDay {
		t.Fatalf("the day's count lasts %v", left)
	}
	if err := a.rdb.Set(ctx, day, passDayTries-1, redis.KeepTTL).Err(); err != nil {
		t.Fatal(err)
	}
	a.wrong(t, "dee", 1) // the day's last
	// Past it, the wait given is the day's, also once the short pause has begun.
	for i := range passTries + 2 {
		code, why := a.tryLogin(t, "dee", "secret1")
		if code != 429 || why != "Too many wrong passwords. Wait 24 hours, log in with your email address, or use Forgot password" {
			t.Fatalf("try %d past the day's end: %d %q", i+1, code, why)
		}
	}
}

// Trying again while paused does not make the pause longer, and the wait told
// is the one that is left.
func TestThePauseCountsDown(t *testing.T) {
	a := deletionApp(t)
	gil := a.testAccount(t, "gil", "secret1")
	a.wrong(t, "gil", passTries)
	key := fmt.Sprintf(keyLoginName, gil)
	if err := a.rdb.PExpire(context.Background(), key, 90*time.Second).Err(); err != nil {
		t.Fatal(err)
	}
	for range 3 {
		w := a.post(t, "/api/login", map[string]any{"username": "gil", "password": "not-it"})
		wait, _ := strconv.Atoi(w.Header().Get("Retry-After"))
		if w.Code != 429 || wait < 80 || wait > 90 || !strings.Contains(w.Body.String(), "Wait 2 minutes") {
			t.Fatalf("%d, Retry-After %d, %s", w.Code, wait, w.Body)
		}
	}
}

// However many are sent at once, only the allowed number are looked at.
func TestPasswordsSentTogetherAreCountedFirst(t *testing.T) {
	a := deletionApp(t)
	a.testAccount(t, "hal", "secret1")
	var checked, refused atomic.Int32
	var wg sync.WaitGroup
	for range 100 {
		wg.Go(func() {
			switch w := a.post(t, "/api/login", map[string]any{"username": "hal", "password": "not-it"}); w.Code {
			case 401:
				checked.Add(1)
			case 429:
				refused.Add(1)
			default:
				t.Errorf("%d %s", w.Code, w.Body)
			}
		})
	}
	wg.Wait()
	if checked.Load() != passTries || refused.Load() != 100-passTries {
		t.Fatalf("%d checked, %d refused", checked.Load(), refused.Load())
	}
}

// A limit that cannot be kept must not stand open.
func TestNoPasswordIsCheckedWhenTriesCannotBeCounted(t *testing.T) {
	a := deletionApp(t)
	a.testAccount(t, "ida", "secret1")
	up := a.rdb
	a.rdb = redis.NewClient(&redis.Options{Addr: "127.0.0.1:1", MaxRetries: -1, DialerRetries: 1})
	defer func() {
		a.rdb.Close()
		a.rdb = up
	}()
	if code, why := a.tryLogin(t, "ida", "secret1"); code != 500 || why != "Could not log you in. Try again" {
		t.Fatalf("with no count: %d %q", code, why)
	}
}

func TestANewPasswordLiftsThePause(t *testing.T) {
	a := deletionApp(t)
	eve := a.testAccount(t, "eve", "secret1")
	a.wrong(t, "eve", passTries)
	a.wrong(t, "eve@example.com", passTries)

	if err := a.rdb.Set(context.Background(), fmt.Sprintf(keyReset, eve), "123456", codeTTL).Err(); err != nil {
		t.Fatal(err)
	}
	change := fmt.Sprintf(keyChangeTry, eve)
	if err := a.rdb.Set(context.Background(), change, passTries, passPause).Err(); err != nil {
		t.Fatal(err)
	}
	code, out := a.as(t, 0, "POST", "/api/password/reset", map[string]any{"login": "eve", "code": "123456", "password": "newpass1"})
	if code != 200 {
		t.Fatalf("reset: %d %v", code, out)
	}
	a.gone(t, fmt.Sprintf(keyLoginName, eve), fmt.Sprintf(keyLoginMail, eve), change)
	for _, login := range []string{"eve", "eve@example.com"} {
		if code, why := a.tryLogin(t, login, "newpass1"); code != 200 {
			t.Fatalf("%s after the reset: %d %q", login, code, why)
		}
	}
}

// Holding someone's logged-in phone is no way to find their password.
func TestChangingThePasswordCountsWrongOnes(t *testing.T) {
	a := deletionApp(t)
	fay := a.testAccount(t, "fay", "secret1")
	change := func(current, next string) (int, string) {
		code, out := a.as(t, fay, "POST", "/api/password/change", map[string]any{"current": current, "password": next})
		why, _ := out["error"].(string)
		return code, why
	}
	for i := range passTries {
		if code, why := change("not-it", "newpass1"); code != 400 {
			t.Fatalf("wrong current password %d: %d %q", i+1, code, why)
		}
	}
	if code, why := change("secret1", "newpass1"); code != 429 || why != "Too many wrong passwords. Wait 15 minutes" {
		t.Fatalf("after too many: %d %q", code, why)
	}
	// Nothing was changed, and logging in is counted apart.
	if code, why := a.tryLogin(t, "fay", "secret1"); code != 200 {
		t.Fatalf("log in: %d %q", code, why)
	}
	// A right one, once the pause is over, forgets the wrong ones everywhere.
	tries := fmt.Sprintf(keyChangeTry, fay)
	a.rdb.Del(context.Background(), tries)
	a.wrong(t, "fay", 1)
	if code, why := change("secret1", "newpass1"); code != 200 {
		t.Fatalf("change: %d %q", code, why)
	}
	a.gone(t, tries, fmt.Sprintf(keyLoginName, fay), fmt.Sprintf(keyLoginMail, fay))
}

// Asking to delete the account checks the password too, out of the same
// allowance as changing it.
func TestDeletingTheAccountSharesThePasswordCount(t *testing.T) {
	a := deletionApp(t)
	jan := a.testAccount(t, "jan", "secret1")
	day := dayKey(fmt.Sprintf(keyChangeTry, jan))
	if err := a.rdb.Set(context.Background(), day, passDayTries, passDay).Err(); err != nil {
		t.Fatal(err)
	}
	code, out := a.as(t, jan, "POST", "/api/account/delete", map[string]any{"password": "secret1"})
	if code != 429 || out["error"] != "Too many wrong passwords. Wait 24 hours" {
		t.Fatalf("delete past the day's end: %d %v", code, out)
	}
	if n := a.count(t, aboutPlayer["users"], jan); n != 1 {
		t.Fatalf("the account is gone")
	}
}

func TestWaitWords(t *testing.T) {
	for d, want := range map[time.Duration]string{
		time.Second:                "1 minute",
		time.Minute:                "1 minute",
		time.Minute + time.Second:  "2 minutes",
		passPause:                  "15 minutes",
		time.Hour:                  "60 minutes",
		time.Hour + time.Second:    "2 hours",
		23*time.Hour + time.Minute: "24 hours",
	} {
		if got := waitWords(d); got != want {
			t.Errorf("%v: %q, want %q", d, got, want)
		}
	}
}
