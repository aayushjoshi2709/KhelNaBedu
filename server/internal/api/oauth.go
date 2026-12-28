package api

import (
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"gameroom/server/internal/realtime"
	"log"
	"math/big"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Sign-in with Google, Apple or Facebook. The app gets a token from the
// provider and posts it here; the server checks it with the provider and
// never trusts what the app says about who the person is.
//
// Each provider is off until its ids are set:
//   GOOGLE_CLIENT_IDS   comma-separated OAuth client ids (web, Android, iOS)
//   APPLE_CLIENT_IDS    comma-separated bundle id and Services id
//   FACEBOOK_APP_ID, FACEBOOK_APP_SECRET

type identity struct {
	Sub   string // the provider's stable id for the person
	Email string // only when the provider says it is verified
	Name  string
}

var errNotSetUp = errors.New("not set up")

var oauthHTTP = &http.Client{Timeout: 10 * time.Second}

func csv(k string) []string {
	var out []string
	for _, v := range strings.Split(os.Getenv(k), ",") {
		if v = strings.TrimSpace(v); v != "" {
			out = append(out, v)
		}
	}
	return out
}

func has(list []string, v string) bool {
	for _, x := range list {
		if x == v {
			return true
		}
	}
	return false
}

func oauthProviders() []string {
	var out []string
	if len(csv("GOOGLE_CLIENT_IDS")) > 0 {
		out = append(out, "google")
	}
	if len(csv("APPLE_CLIENT_IDS")) > 0 {
		out = append(out, "apple")
	}
	if os.Getenv("FACEBOOK_APP_ID") != "" && os.Getenv("FACEBOOK_APP_SECRET") != "" {
		out = append(out, "facebook")
	}
	return out
}

func getJSON(u string, into any) error {
	res, err := oauthHTTP.Get(u)
	if err != nil {
		// The address carries the sign-in token, with the person's email in
		// it, and this error is logged: keep the address out.
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err
		}
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return fmt.Errorf("status %d", res.StatusCode)
	}
	return json.NewDecoder(res.Body).Decode(into)
}

// ---- Google: ID token, checked by Google's tokeninfo endpoint ----

func verifyGoogle(token string) (identity, error) {
	ids := csv("GOOGLE_CLIENT_IDS")
	if len(ids) == 0 {
		return identity{}, errNotSetUp
	}
	var t struct {
		Iss, Aud, Sub, Email, Name, Exp string
		EmailVerified                   string `json:"email_verified"`
	}
	if err := getJSON("https://oauth2.googleapis.com/tokeninfo?id_token="+url.QueryEscape(token), &t); err != nil {
		return identity{}, err
	}
	if !has(ids, t.Aud) || t.Sub == "" || (t.Iss != "accounts.google.com" && t.Iss != "https://accounts.google.com") {
		return identity{}, errors.New("token is not for this app")
	}
	id := identity{Sub: t.Sub, Name: t.Name}
	if t.EmailVerified == "true" {
		id.Email = t.Email
	}
	return id, nil
}

// ---- Apple: identity token, an RS256 JWT signed with Apple's public keys ----

type jwk struct {
	Kid, N, E string
}

var appleKeys struct {
	sync.Mutex
	keys []jwk
	at   time.Time
}

func appleJWKS() ([]jwk, error) {
	appleKeys.Lock()
	defer appleKeys.Unlock()
	if time.Since(appleKeys.at) < time.Hour && len(appleKeys.keys) > 0 {
		return appleKeys.keys, nil
	}
	var set struct{ Keys []jwk }
	if err := getJSON(appleBase+"/auth/keys", &set); err != nil {
		return nil, err
	}
	appleKeys.keys, appleKeys.at = set.Keys, time.Now()
	return set.Keys, nil
}

type jwtClaims struct {
	Iss           string `json:"iss"`
	Aud           string `json:"aud"`
	Sub           string `json:"sub"`
	Exp           int64  `json:"exp"`
	Email         string `json:"email"`
	EmailVerified any    `json:"email_verified"` // Apple sends true or "true"
}

// verifyRS256 checks a JWT's signature against a set of keys and returns its
// claims. It does not look at iss, aud or exp: the caller does.
func verifyRS256(token string, keys []jwk) (jwtClaims, error) {
	var c jwtClaims
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return c, errors.New("not a JWT")
	}
	var head struct{ Alg, Kid string }
	hb, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil || json.Unmarshal(hb, &head) != nil || head.Alg != "RS256" {
		return c, errors.New("bad JWT header")
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return c, errors.New("bad JWT signature")
	}
	sum := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	for _, k := range keys {
		if k.Kid != head.Kid {
			continue
		}
		nb, err1 := base64.RawURLEncoding.DecodeString(k.N)
		eb, err2 := base64.RawURLEncoding.DecodeString(k.E)
		if err1 != nil || err2 != nil {
			continue
		}
		pub := &rsa.PublicKey{N: new(big.Int).SetBytes(nb), E: int(new(big.Int).SetBytes(eb).Int64())}
		if rsa.VerifyPKCS1v15(pub, crypto.SHA256, sum[:], sig) != nil {
			return c, errors.New("JWT signature does not match")
		}
		body, err := base64.RawURLEncoding.DecodeString(parts[1])
		if err != nil || json.Unmarshal(body, &c) != nil {
			return c, errors.New("bad JWT body")
		}
		return c, nil
	}
	return c, errors.New("JWT signed with an unknown key")
}

func checkAppleClaims(c jwtClaims, ids []string, now time.Time) (identity, error) {
	if c.Iss != "https://appleid.apple.com" || !has(ids, c.Aud) || c.Sub == "" || c.Exp < now.Unix() {
		return identity{}, errors.New("token is not for this app")
	}
	id := identity{Sub: c.Sub}
	if c.EmailVerified == true || c.EmailVerified == "true" {
		id.Email = c.Email
	}
	return id, nil
}

func verifyApple(token string) (identity, error) {
	ids := csv("APPLE_CLIENT_IDS")
	if len(ids) == 0 {
		return identity{}, errNotSetUp
	}
	keys, err := appleJWKS()
	if err != nil {
		return identity{}, err
	}
	c, err := verifyRS256(token, keys)
	if err != nil {
		return identity{}, err
	}
	return checkAppleClaims(c, ids, time.Now())
}

// ---- Facebook: access token, checked with the Graph API ----

func verifyFacebook(token string) (identity, error) {
	app, secret := os.Getenv("FACEBOOK_APP_ID"), os.Getenv("FACEBOOK_APP_SECRET")
	if app == "" || secret == "" {
		return identity{}, errNotSetUp
	}
	var dbg struct {
		Data struct {
			AppID   string `json:"app_id"`
			IsValid bool   `json:"is_valid"`
			UserID  string `json:"user_id"`
		}
	}
	u := "https://graph.facebook.com/debug_token?input_token=" + url.QueryEscape(token) +
		"&access_token=" + url.QueryEscape(app+"|"+secret)
	if err := getJSON(u, &dbg); err != nil {
		return identity{}, err
	}
	if !dbg.Data.IsValid || dbg.Data.AppID != app || dbg.Data.UserID == "" {
		return identity{}, errors.New("token is not for this app")
	}
	var me struct{ Name string }
	getJSON("https://graph.facebook.com/me?fields=name&access_token="+url.QueryEscape(token), &me)
	// Facebook does not promise the email is verified, so it is not used.
	return identity{Sub: dbg.Data.UserID, Name: me.Name}, nil
}

// ---- accounts ----

var notName = regexp.MustCompile(`[^a-z0-9_]+`)

// nameBase turns a display name or email into the start of a username.
func nameBase(id identity) string {
	src := id.Name
	if src == "" {
		src, _, _ = strings.Cut(id.Email, "@")
	}
	base := notName.ReplaceAllString(strings.ToLower(strings.ReplaceAll(strings.TrimSpace(src), " ", "_")), "")
	base = strings.Trim(base, "_")
	if len(base) > 11 {
		base = base[:11]
	}
	if len(base) < 3 {
		base = "player"
	}
	return base
}

var errNoAccount = errors.New("no account")

// socialUser finds the account tied to a provider identity. With create it
// makes one when there is none.
func (a *App) socialUser(provider string, id identity, create bool) (User, error) {
	var uid int64
	if a.db.QueryRow(`SELECT user_id FROM identities WHERE provider = $1 AND sub = $2`, provider, id.Sub).Scan(&uid) == nil {
		return a.user(uid)
	}
	// A verified email that already has a confirmed account is the same
	// person: tie this sign-in to it instead of making a second account.
	if id.Email != "" {
		if a.db.QueryRow(`SELECT id FROM users WHERE lower(email) = lower($1) AND verified`, id.Email).Scan(&uid) == nil {
			if _, err := a.db.Exec(`INSERT INTO identities (provider, sub, user_id) VALUES ($1, $2, $3)`, provider, id.Sub, uid); err != nil {
				return User{}, err
			}
			return a.user(uid)
		}
	}
	if !create {
		return User{}, errNoAccount
	}
	base := nameBase(id)
	for try := 0; try < 8; try++ {
		name := fmt.Sprintf("%s_%s", base, realtime.RandID(2))
		var email any
		if id.Email != "" {
			email = strings.ToLower(id.Email)
		}
		// pass is empty: no password can ever match, so this account can
		// only be opened through the provider.
		err := a.db.QueryRow(`INSERT INTO users (username, pass, email, verified) VALUES ($1, '', $2, TRUE) RETURNING id`, name, email).Scan(&uid)
		if err != nil {
			email = nil // an unconfirmed account may hold this email; keep going without it
			if a.db.QueryRow(`INSERT INTO users (username, pass, email, verified) VALUES ($1, '', NULL, TRUE) RETURNING id`, name).Scan(&uid) != nil {
				continue
			}
		}
		if _, err := a.db.Exec(`INSERT INTO identities (provider, sub, user_id) VALUES ($1, $2, $3)`, provider, id.Sub, uid); err != nil {
			return User{}, err
		}
		return a.user(uid)
	}
	return User{}, errors.New("could not pick a username")
}

func (a *App) oauth(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Provider string `json:"provider"`
		Token    string `json:"token"`
		// Existing asks only for an account that is already there, as the
		// account deletion page does: it must never make a new one.
		Existing bool `json:"existing"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in) != nil || in.Token == "" {
		fail(w, 400, "Bad request")
		return
	}
	var id identity
	var err error
	label := map[string]string{"google": "Google", "apple": "Apple", "facebook": "Facebook"}[in.Provider]
	switch in.Provider {
	case "google":
		id, err = verifyGoogle(in.Token)
	case "apple":
		id, err = verifyApple(in.Token)
	case "facebook":
		id, err = verifyFacebook(in.Token)
	default:
		fail(w, 400, "Unknown sign-in")
		return
	}
	if err == errNotSetUp {
		fail(w, 501, label+" sign-in is not set up yet")
		return
	}
	if err != nil {
		log.Printf("oauth %s: %v", in.Provider, err)
		fail(w, 401, label+" sign-in did not work. Try again")
		return
	}
	u, err := a.socialUser(in.Provider, id, !in.Existing)
	if err == errNoAccount {
		fail(w, 404, "No account here uses that "+label+" sign-in")
		return
	}
	if err != nil {
		log.Printf("oauth account: %v", err)
		fail(w, 500, "Could not open your account. Try again")
		return
	}
	writeJSON(w, 200, map[string]any{"token": a.sign(u.ID, u.Name), "user": u})
}
