package api

import (
	"crypto/ecdsa"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"net/url"
	"os"
	"strings"
	"time"
)

// Apple asks that deleting an account made with "Sign in with Apple" also
// revokes Apple's grant to the app. That takes a fresh authorization code from
// the phone and the developer team's key:
//
//	APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (the text of the .p8 file)
//
// Without them the app does not ask for Apple and nothing is revoked.

// appleBase is where Apple's sign-in service lives; a test points it elsewhere.
var appleBase = "https://appleid.apple.com"

func appleKey() (*ecdsa.PrivateKey, error) {
	// A key pasted into one line of a settings file has its line breaks as \n.
	text := strings.ReplaceAll(os.Getenv("APPLE_PRIVATE_KEY"), `\n`, "\n")
	block, _ := pem.Decode([]byte(text))
	if block == nil {
		return nil, errors.New("APPLE_PRIVATE_KEY is not a key file")
	}
	k, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return nil, err
	}
	key, ok := k.(*ecdsa.PrivateKey)
	if !ok {
		return nil, errors.New("APPLE_PRIVATE_KEY is not an elliptic curve key")
	}
	return key, nil
}

func appleCanRevoke() bool {
	return len(csv("APPLE_CLIENT_IDS")) > 0 && AppleRevokeProblem() == ""
}

// AppleRevokeProblem says why deleting an account will not withdraw Apple's
// grant although Sign in with Apple is switched on, or "" if nothing is wrong.
// It is for the log at start-up: without it a mistyped key is silent.
func AppleRevokeProblem() string {
	if len(csv("APPLE_CLIENT_IDS")) == 0 {
		return ""
	}
	for _, name := range []string{"APPLE_TEAM_ID", "APPLE_KEY_ID"} {
		if os.Getenv(name) == "" {
			return name + " is not set"
		}
	}
	if _, err := appleKey(); err != nil {
		return err.Error()
	}
	return ""
}

// appleSecret is the short-lived client secret Apple wants: a JWT signed with
// the team's key.
func appleSecret(client string, now time.Time) (string, error) {
	key, err := appleKey()
	if err != nil {
		return "", err
	}
	enc := base64.RawURLEncoding.EncodeToString
	head, _ := json.Marshal(map[string]string{"alg": "ES256", "kid": os.Getenv("APPLE_KEY_ID")})
	body, _ := json.Marshal(map[string]any{
		"iss": os.Getenv("APPLE_TEAM_ID"), "iat": now.Unix(), "exp": now.Add(5 * time.Minute).Unix(),
		"aud": "https://appleid.apple.com", "sub": client,
	})
	msg := enc(head) + "." + enc(body)
	sum := sha256.Sum256([]byte(msg))
	r, s, err := ecdsa.Sign(rand.Reader, key, sum[:])
	if err != nil {
		return "", err
	}
	sig := make([]byte, 64) // two 32-byte numbers, as a JWT carries them
	r.FillBytes(sig[:32])
	s.FillBytes(sig[32:])
	return msg + "." + enc(sig), nil
}

func applePost(path string, form url.Values, into any) error {
	res, err := oauthHTTP.PostForm(appleBase+path, form)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return fmt.Errorf("apple %s: status %d", path, res.StatusCode)
	}
	if into == nil {
		return nil
	}
	return json.NewDecoder(res.Body).Decode(into)
}

// revokeApple trades the phone's code for a refresh token and revokes it.
func revokeApple(client, code string) error {
	secret, err := appleSecret(client, time.Now())
	if err != nil {
		return err
	}
	var tok struct {
		Refresh string `json:"refresh_token"`
	}
	if err := applePost("/auth/token", url.Values{
		"client_id": {client}, "client_secret": {secret}, "code": {code}, "grant_type": {"authorization_code"},
	}, &tok); err != nil {
		return err
	}
	if tok.Refresh == "" {
		return errors.New("apple sent no refresh token")
	}
	return applePost("/auth/revoke", url.Values{
		"client_id": {client}, "client_secret": {secret}, "token": {tok.Refresh}, "token_type_hint": {"refresh_token"},
	}, nil)
}

// appleOwner checks a fresh Apple identity token and reports whether it is the
// Apple ID this account signs in with, and the client id it was issued to.
func (a *App) appleOwner(uid int64, token string) (client string, ok bool) {
	keys, err := appleJWKS()
	if err != nil {
		return "", false
	}
	c, err := verifyRS256(token, keys)
	if err != nil {
		return "", false
	}
	id, err := checkAppleClaims(c, csv("APPLE_CLIENT_IDS"), time.Now())
	if err != nil {
		return "", false
	}
	var n int
	a.db.QueryRow(`SELECT count(*) FROM identities WHERE user_id = $1 AND provider = 'apple' AND sub = $2`, uid, id.Sub).Scan(&n)
	return c.Aud, n > 0
}
