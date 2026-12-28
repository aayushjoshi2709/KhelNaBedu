package api

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"math/big"
	"strings"
	"testing"
	"time"
)

func signedJWT(t *testing.T, key *rsa.PrivateKey, kid string, claims any) string {
	t.Helper()
	enc := base64.RawURLEncoding.EncodeToString
	h, _ := json.Marshal(map[string]string{"alg": "RS256", "kid": kid})
	b, _ := json.Marshal(claims)
	msg := enc(h) + "." + enc(b)
	sum := sha256.Sum256([]byte(msg))
	sig, err := rsa.SignPKCS1v15(rand.Reader, key, crypto.SHA256, sum[:])
	if err != nil {
		t.Fatal(err)
	}
	return msg + "." + enc(sig)
}

func TestAppleTokenChecks(t *testing.T) {
	key, _ := rsa.GenerateKey(rand.Reader, 2048)
	other, _ := rsa.GenerateKey(rand.Reader, 2048)
	enc := base64.RawURLEncoding.EncodeToString
	keys := []jwk{{Kid: "k1", N: enc(key.N.Bytes()), E: enc(big.NewInt(int64(key.E)).Bytes())}}
	now := time.Now()
	good := map[string]any{"iss": "https://appleid.apple.com", "aud": "com.app", "sub": "abc", "exp": now.Add(time.Hour).Unix(), "email": "a@b.co", "email_verified": "true"}

	c, err := verifyRS256(signedJWT(t, key, "k1", good), keys)
	if err != nil {
		t.Fatalf("good token refused: %v", err)
	}
	id, err := checkAppleClaims(c, []string{"com.app"}, now)
	if err != nil || id.Sub != "abc" || id.Email != "a@b.co" {
		t.Fatalf("good claims: %+v %v", id, err)
	}
	if _, err := verifyRS256(signedJWT(t, other, "k1", good), keys); err == nil {
		t.Fatal("token signed with another key was accepted")
	}
	if _, err := verifyRS256(signedJWT(t, key, "k2", good), keys); err == nil {
		t.Fatal("token with an unknown key id was accepted")
	}
	if _, err := checkAppleClaims(c, []string{"com.other"}, now); err == nil {
		t.Fatal("token for another app was accepted")
	}
	if _, err := checkAppleClaims(c, []string{"com.app"}, now.Add(2*time.Hour)); err == nil {
		t.Fatal("expired token was accepted")
	}
	c.Iss = "https://evil.example"
	if _, err := checkAppleClaims(c, []string{"com.app"}, now); err == nil {
		t.Fatal("token from another issuer was accepted")
	}
}

func TestNameBase(t *testing.T) {
	for in, want := range map[identity]string{
		{Name: "Priya Sharma"}:          "priya_sharm",
		{Email: "rk.verma+x@gmail.com"}: "rkvermax",
		{Name: "李"}:                     "player",
		{}:                              "player",
	} {
		if got := nameBase(in); got != want {
			t.Errorf("nameBase(%+v) = %q, want %q", in, got, want)
		}
	}
}

func TestProviderErrorsDoNotCarryTheToken(t *testing.T) {
	var into struct{}
	err := getJSON("http://127.0.0.1:1/tokeninfo?id_token=SECRET-TOKEN", &into)
	if err == nil || strings.Contains(err.Error(), "SECRET-TOKEN") {
		t.Fatalf("error = %v", err)
	}
}
