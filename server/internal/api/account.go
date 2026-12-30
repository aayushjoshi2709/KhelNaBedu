package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

// Deleting an account. Everything about the player goes at once, with two
// things set aside where nothing in the app reads them: the sign-up details,
// which Indian rules have a platform keep for 180 days after an account is
// cancelled, and the reports other people made about it, so that deleting an
// account does not wipe them away. Both are erased after DELETED_KEEP_DAYS
// (180 unless set; 0 keeps nothing).

const (
	keyDeleteTry = "gr:del:%d" // attempts, so a password cannot be guessed here
	deleteMaxTry = 5
	deleteTryTTL = 10 * time.Minute
)

// keepDays is how long the set-aside record lasts.
func keepDays() int {
	n, err := strconv.Atoi(env("DELETED_KEEP_DAYS", "180"))
	if err != nil || n < 0 {
		return 180
	}
	return n
}

type deletionInfo struct {
	Password bool `json:"password"` // confirm with the password, else by typing the username
	Apple    bool `json:"apple"`    // confirm with Apple, so that its grant can be revoked
	KeepDays int  `json:"keepDays"`
}

// deletionAsk says what the app has to ask before deleting.
func (a *App) deletionAsk(w http.ResponseWriter, r *http.Request, c claims) {
	var hash string
	var apple bool
	if err := a.db.QueryRow(`SELECT pass, EXISTS (SELECT 1 FROM identities WHERE user_id = users.id AND provider = 'apple')
		FROM users WHERE id = $1`, c.UID).Scan(&hash, &apple); err != nil {
		fail(w, 500, "Could not load your account")
		return
	}
	writeJSON(w, 200, deletionInfo{Password: hash != "", Apple: apple && appleCanRevoke(), KeepDays: keepDays()})
}

// deleteAccount deletes the caller's account. It needs proof that the caller
// is its owner and not just someone holding the phone. A wrong proof is 403,
// never 401: the app takes 401 to mean the login is over.
func (a *App) deleteAccount(w http.ResponseWriter, r *http.Request, c claims) {
	var in struct {
		Password   string `json:"password"`
		Username   string `json:"username"`   // for an account that has no password
		AppleToken string `json:"appleToken"` // a fresh Sign in with Apple
		AppleCode  string `json:"appleCode"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in) != nil {
		fail(w, 400, "Bad request")
		return
	}
	ctx := r.Context()
	try := fmt.Sprintf(keyDeleteTry, c.UID)
	switch n, err := a.countTry(ctx, try, deleteTryTTL); {
	case err != nil:
		log.Printf("delete account %d: %v", c.UID, err)
		fail(w, 500, "Could not delete the account. Try again")
		return
	case n > deleteMaxTry:
		fail(w, 429, "Too many tries. Wait a few minutes")
		return
	}
	var hash, name string
	if err := a.db.QueryRow(`SELECT pass, username FROM users WHERE id = $1`, c.UID).Scan(&hash, &name); err != nil {
		fail(w, 500, "Could not delete the account. Try again")
		return
	}
	appleClient := "" // set when Apple's grant is to be revoked
	switch {
	case in.AppleToken != "":
		client, ok := a.appleOwner(c.UID, in.AppleToken)
		if !ok {
			fail(w, 403, "That is not the Apple Account you used here")
			return
		}
		appleClient = client
	case hash != "":
		// The same allowance as changing it: a right guess here would give the
		// password away too.
		wait, err := a.passTry(ctx, fmt.Sprintf(keyChangeTry, c.UID))
		if err != nil {
			log.Printf("delete account %d: %v", c.UID, err)
			fail(w, 500, "Could not delete the account. Try again")
			return
		}
		if wait > 0 {
			tooManyTries(w, wait, "")
			return
		}
		if bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Password)) != nil {
			fail(w, 403, "That password is not right")
			return
		}
	case !strings.EqualFold(strings.TrimSpace(in.Username), name):
		fail(w, 403, "Type your username exactly to confirm")
		return
	}
	if err := a.erase(ctx, c.UID, keepDays()); err != nil {
		log.Printf("delete account %d: %v", c.UID, err)
		fail(w, 500, "Could not delete the account. Try again")
		return
	}
	// The account is gone from here on: what follows only tidies up.
	a.rdb.Del(context.Background(), try,
		fmt.Sprintf(keyCode, c.UID), fmt.Sprintf(keyCodeTry, c.UID), fmt.Sprintf(keyCodeGate, c.UID),
		fmt.Sprintf(keyReset, c.UID), fmt.Sprintf(keyResetTry, c.UID), fmt.Sprintf(keyResetGate, c.UID))
	a.passForget(fmt.Sprintf(keyLoginName, c.UID), fmt.Sprintf(keyLoginMail, c.UID), fmt.Sprintf(keyChangeTry, c.UID))
	a.hub.Gone(c.UID)
	if appleClient != "" && in.AppleCode != "" && appleCanRevoke() {
		if err := revokeApple(appleClient, in.AppleCode); err != nil {
			log.Printf("revoke Apple for deleted account %d: %v", c.UID, err)
		}
	}
	log.Printf("account %d deleted", c.UID)
	writeJSON(w, 200, map[string]bool{"ok": true})
}

// erase removes an account and, through the foreign keys, everything that
// points at it, after setting aside the record kept for keep days.
func (a *App) erase(ctx context.Context, uid int64, keep int) error {
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// Holding the row makes anything writing about this player wait, and then
	// find no account.
	var one int
	err = tx.QueryRow(`SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, uid).Scan(&one)
	if errors.Is(err, sql.ErrNoRows) {
		return nil // already gone
	}
	if err != nil {
		return err
	}
	if keep > 0 {
		if _, err := tx.Exec(`INSERT INTO deleted_accounts (uid, username, email, providers, joined, reports)
			SELECT id, username, email,
				coalesce((SELECT string_agg(provider || ':' || sub, ' ') FROM identities WHERE user_id = users.id), ''),
				created,
				coalesce((SELECT jsonb_agg(jsonb_build_object('by', by, 'reason', reason, 'at', created))
					FROM reports WHERE about = users.id), '[]')
			FROM users WHERE id = $1`, uid); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`DELETE FROM users WHERE id = $1`, uid); err != nil {
		return err
	}
	// Reports this player made stay without a name, inside the records set aside
	// for others too: no foreign key reaches in there.
	if _, err := tx.Exec(`UPDATE deleted_accounts SET reports = (
			SELECT jsonb_agg(CASE WHEN e->'by' = to_jsonb($1::bigint) THEN jsonb_set(e, '{by}', 'null') ELSE e END)
			FROM jsonb_array_elements(reports) e)
		WHERE reports @> jsonb_build_array(jsonb_build_object('by', $1::bigint))`, uid); err != nil {
		return err
	}
	return tx.Commit()
}

// exists reports whether the account is still there. A login token outlives
// the account it names, so every request asks. When the database cannot say,
// the answer is yes: the request then fails on its own, and nobody is logged
// out over a passing fault.
func (a *App) exists(uid int64) bool {
	var ok bool
	if err := a.db.QueryRow(`SELECT EXISTS (SELECT 1 FROM users WHERE id = $1)`, uid).Scan(&ok); err != nil {
		return true
	}
	return ok
}

// PurgeDeleted erases set-aside records that have had their time.
func (a *App) PurgeDeleted() error {
	_, err := a.db.Exec(`DELETE FROM deleted_accounts WHERE deleted < now() - make_interval(days => $1)`, keepDays())
	return err
}
