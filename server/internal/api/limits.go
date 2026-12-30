package api

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Wrong passwords are counted, so that one cannot be found by trying without
// end. The username and the email address of an account are counted apart:
// players see each other's usernames, and someone who knows only that must not
// be able to keep its owner from logging in by email. A name nobody has is
// refused the same way. Those names share a fixed number of counts: Redis also
// holds the live tables, and made-up names must not be able to fill it.

const (
	passTries    = 10               // wrong passwords, then a pause
	passPause    = 15 * time.Minute // counted from the first of them
	passDayTries = 100              // and in one day, then a longer one
	passDay      = 24 * time.Hour
)

const (
	keyLoginName  = "gr:lg:u:%d" // tries by username
	keyLoginMail  = "gr:lg:e:%d" // tries by email address
	keyLoginOther = "gr:lg:x:%d" // tries at logins nobody has
	keyChangeTry  = "gr:pwc:%d"  // tries at the current password, logged in

	otherCounts = 4096 // the counts that names nobody has share
)

// dayKey counts the same tries over a day.
func dayKey(key string) string { return key + ":d" }

// loginKey is where the tries at what was typed in the sign-in box are
// counted. id is the account it names, or 0.
func (a *App) loginKey(id int64, login string) string {
	login = strings.ToLower(strings.TrimSpace(login))
	switch {
	case id == 0:
		// No addresses in Redis keys, and which count a name falls in is the
		// server's secret: else a made-up name could be picked to share an
		// address's count, and so tell whether that address has an account.
		sum := sha256.Sum256([]byte(a.mac("login:" + login)))
		return fmt.Sprintf(keyLoginOther, binary.BigEndian.Uint16(sum[:2])%otherCounts)
	case strings.Contains(login, "@"): // a username cannot hold one
		return fmt.Sprintf(keyLoginMail, id)
	}
	return fmt.Sprintf(keyLoginName, id)
}

// passTry counts one try at a password before it is checked, so that many sent
// at once cannot all get through. It returns how long the caller has to wait,
// or zero when the password may be checked.
func (a *App) passTry(ctx context.Context, key string) (time.Duration, error) {
	n, err := a.countTry(ctx, key, passPause)
	if err != nil {
		return 0, err
	}
	day := dayKey(key)
	if n > passTries {
		// With the day's tries gone too, the pause ending would not be enough.
		if made, err := a.rdb.Get(ctx, day).Int(); err == nil && made >= passDayTries {
			return a.waitLeft(ctx, day, passDay), nil
		}
		return a.waitLeft(ctx, key, passPause), nil
	}
	if n, err = a.countTry(ctx, day, passDay); err != nil {
		return 0, err
	}
	if n > passDayTries {
		return a.waitLeft(ctx, day, passDay), nil
	}
	return 0, nil
}

// waitLeft is how long the count under key still has to run, or all of it when
// Redis will not say.
func (a *App) waitLeft(ctx context.Context, key string, all time.Duration) time.Duration {
	if left, err := a.rdb.PTTL(ctx, key).Result(); err == nil && left > 0 {
		return left
	}
	return all
}

// passForget drops the tries counted under each key: the right password has
// been given, or a new one set.
func (a *App) passForget(keys ...string) {
	var all []string
	for _, k := range keys {
		all = append(all, k, dayKey(k))
	}
	if err := a.rdb.Del(context.Background(), all...).Err(); err != nil {
		log.Printf("forget password tries: %v", err)
	}
}

// otherWayIn ends the refusal at the sign-in box. Every app has Forgot
// password; the older ones have no room for an email address in the box.
func otherWayIn(login string) string {
	if strings.Contains(login, "@") {
		return ", or use Forgot password"
	}
	return ", log in with your email address, or use Forgot password"
}

// waitWords says a wait the way an error message would: "9 minutes".
func waitWords(d time.Duration) string {
	n, unit := int((d+time.Minute-1)/time.Minute), "minute"
	if n > 60 {
		n, unit = int((d+time.Hour-1)/time.Hour), "hour"
	}
	if n != 1 {
		unit += "s"
	}
	return strconv.Itoa(n) + " " + unit
}

// tooManyTries refuses a password unchecked. instead names another way in.
func tooManyTries(w http.ResponseWriter, wait time.Duration, instead string) {
	w.Header().Set("Retry-After", strconv.Itoa(int((wait+time.Second-1)/time.Second)))
	fail(w, http.StatusTooManyRequests, "Too many wrong passwords. Wait "+waitWords(wait)+instead)
}
