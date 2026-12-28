package api

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"math/big"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

// Deleting an account that signs in with Apple asks for a fresh Apple sign-in
// and revokes Apple's grant. Apple is played by a local server.
func TestDeleteRevokesApple(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "")
	if _, err := a.db.Exec(`INSERT INTO identities (provider, sub, user_id) VALUES ('apple', 'apple-amy', $1)`, amy); err != nil {
		t.Fatal(err)
	}
	if _, info := a.as(t, amy, "GET", "/api/account/delete", nil); info["apple"] != false {
		t.Errorf("with no Apple key the app must not ask for Apple: %v", info)
	}

	appleSigns, _ := rsa.GenerateKey(rand.Reader, 2048) // signs identity tokens
	team, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	der, err := x509.MarshalPKCS8PrivateKey(team)
	if err != nil {
		t.Fatal(err)
	}
	enc := base64.RawURLEncoding.EncodeToString
	// As the key arrives from a settings file: one line, with \n in it.
	onOneLine := strings.ReplaceAll(string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})), "\n", `\n`)
	t.Setenv("APPLE_PRIVATE_KEY", onOneLine)
	t.Setenv("APPLE_TEAM_ID", "TEAM123456")
	t.Setenv("APPLE_KEY_ID", "KEY1234567")
	t.Setenv("APPLE_CLIENT_IDS", "com.example.khelnabedu")

	var mu sync.Mutex
	var codes, revoked []string
	// secretOK checks the client secret as Apple would.
	secretOK := func(secret, client string) bool {
		parts := strings.Split(secret, ".")
		if len(parts) != 3 {
			return false
		}
		sig, _ := base64.RawURLEncoding.DecodeString(parts[2])
		sum := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
		if len(sig) != 64 || !ecdsa.Verify(&team.PublicKey, sum[:], new(big.Int).SetBytes(sig[:32]), new(big.Int).SetBytes(sig[32:])) {
			return false
		}
		head, _ := base64.RawURLEncoding.DecodeString(parts[0])
		body, _ := base64.RawURLEncoding.DecodeString(parts[1])
		var h struct{ Alg, Kid string }
		var c struct {
			Iss, Aud, Sub string
			Exp           int64
		}
		json.Unmarshal(head, &h)
		json.Unmarshal(body, &c)
		return h.Alg == "ES256" && h.Kid == "KEY1234567" && c.Iss == "TEAM123456" &&
			c.Aud == "https://appleid.apple.com" && c.Sub == client && c.Exp > time.Now().Unix()
	}
	apple := http.NewServeMux()
	apple.HandleFunc("GET /auth/keys", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]any{"keys": []jwk{{Kid: "k1",
			N: enc(appleSigns.N.Bytes()), E: enc(big.NewInt(int64(appleSigns.E)).Bytes())}}})
	})
	apple.HandleFunc("POST /auth/token", func(w http.ResponseWriter, r *http.Request) {
		if r.FormValue("grant_type") != "authorization_code" || !secretOK(r.FormValue("client_secret"), r.FormValue("client_id")) {
			fail(w, 400, "invalid_client")
			return
		}
		mu.Lock()
		codes = append(codes, r.FormValue("code"))
		mu.Unlock()
		writeJSON(w, 200, map[string]string{"refresh_token": "refresh-for-" + r.FormValue("code")})
	})
	apple.HandleFunc("POST /auth/revoke", func(w http.ResponseWriter, r *http.Request) {
		if r.FormValue("token_type_hint") != "refresh_token" || !secretOK(r.FormValue("client_secret"), r.FormValue("client_id")) {
			fail(w, 400, "invalid_client")
			return
		}
		mu.Lock()
		revoked = append(revoked, r.FormValue("token"))
		mu.Unlock()
		w.WriteHeader(200)
	})
	srv := httptest.NewServer(apple)
	defer srv.Close()
	was := appleBase
	appleBase = srv.URL
	forget := func() {
		appleKeys.Lock()
		appleKeys.keys, appleKeys.at = nil, time.Time{}
		appleKeys.Unlock()
	}
	forget()
	defer func() { appleBase = was; forget() }()

	identityToken := func(sub string) string {
		return signedJWT(t, appleSigns, "k1", map[string]any{"iss": "https://appleid.apple.com",
			"aud": "com.example.khelnabedu", "sub": sub, "exp": time.Now().Add(time.Hour).Unix()})
	}
	if _, info := a.as(t, amy, "GET", "/api/account/delete", nil); info["apple"] != true {
		t.Errorf("with an Apple key the app should ask for Apple: %v", info)
	}
	if code, _ := a.as(t, amy, "POST", "/api/account/delete",
		map[string]any{"appleToken": identityToken("somebody-else"), "appleCode": "c0"}); code != 403 {
		t.Errorf("another Apple ID: %d, want 403", code)
	}
	if code, out := a.as(t, amy, "POST", "/api/account/delete",
		map[string]any{"appleToken": identityToken("apple-amy"), "appleCode": "c1"}); code != 200 {
		t.Fatalf("delete: %d %v", code, out)
	}
	if a.count(t, `SELECT count(*) FROM users WHERE id = $1`, amy) != 0 {
		t.Error("the account is still there")
	}
	mu.Lock()
	defer mu.Unlock()
	if len(codes) != 1 || codes[0] != "c1" || len(revoked) != 1 || revoked[0] != "refresh-for-c1" {
		t.Errorf("Apple saw codes %v and revoked %v", codes, revoked)
	}
}
