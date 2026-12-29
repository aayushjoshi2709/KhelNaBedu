package api

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/hkdf"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"math/big"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"net/url"
	"strings"
	"testing"
	"time"
)

func unb64(t *testing.T, s string) []byte {
	t.Helper()
	b, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

// The worked example of RFC 8291, appendix A.
func TestEncryptWebMatchesRFC8291(t *testing.T) {
	as, err := ecdh.P256().NewPrivateKey(unb64(t, "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"))
	if err != nil {
		t.Fatal(err)
	}
	sub := webSub{
		p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
		auth:   "BTBZMqHH6r4Tts7J_aSIgg",
	}
	ua, auth, err := sub.keys()
	if err != nil {
		t.Fatal(err)
	}
	got, err := encryptWeb([]byte("When I grow up, I want to be a watermelon"), ua, auth, as, unb64(t, "DGv6ra1nlYgDCS1FRnbzlw"))
	if err != nil {
		t.Fatal(err)
	}
	header := unb64(t, "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8")
	sealed := unb64(t, "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ")
	if want := string(header) + string(sealed); string(got) != want {
		t.Errorf("got %s", base64.RawURLEncoding.EncodeToString(got))
	}
}

// openPush is the browser's side of encryptWeb.
func openPush(t *testing.T, body []byte, ua *ecdh.PrivateKey, auth []byte) []byte {
	t.Helper()
	salt, idlen := body[:16], int(body[20])
	asPublic, sealed := body[21:21+idlen], body[21+idlen:]
	as, err := ecdh.P256().NewPublicKey(asPublic)
	if err != nil {
		t.Fatal(err)
	}
	shared, err := ua.ECDH(as)
	if err != nil {
		t.Fatal(err)
	}
	key := func(secret, salt []byte, info string, n int) []byte {
		b, err := hkdf.Key(sha256.New, secret, salt, info, n)
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	ikm := key(shared, auth, "WebPush: info\x00"+string(ua.PublicKey().Bytes())+string(asPublic), 32)
	block, err := aes.NewCipher(key(ikm, salt, "Content-Encoding: aes128gcm\x00", 16))
	if err != nil {
		t.Fatal(err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		t.Fatal(err)
	}
	plain, err := gcm.Open(nil, key(ikm, salt, "Content-Encoding: nonce\x00", 12), sealed, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(plain) == 0 || plain[len(plain)-1] != 2 {
		t.Fatalf("no end mark: %q", plain)
	}
	return plain[:len(plain)-1]
}

// signedBy checks a push's Authorization header as a push service would, and
// returns what the token claims.
func signedBy(t *testing.T, header, publicKey string) map[string]any {
	t.Helper()
	token, k, ok := strings.Cut(strings.TrimPrefix(header, "vapid t="), ", k=")
	if !ok || !strings.HasPrefix(header, "vapid t=") || k != publicKey {
		t.Fatalf("Authorization: %s", header)
	}
	public, err := ecdsa.ParseUncompressedPublicKey(elliptic.P256(), unb64(t, k))
	if err != nil {
		t.Fatal(err)
	}
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		t.Fatalf("token: %s", token)
	}
	sig := unb64(t, parts[2])
	hash := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	if len(sig) != 64 || !ecdsa.Verify(public, hash[:], new(big.Int).SetBytes(sig[:32]), new(big.Int).SetBytes(sig[32:])) {
		t.Fatal("the signature does not check out")
	}
	if got := string(unb64(t, parts[0])); got != `{"typ":"JWT","alg":"ES256"}` {
		t.Fatalf("token header: %s", got)
	}
	claims := map[string]any{}
	if err := json.Unmarshal(unb64(t, parts[1]), &claims); err != nil {
		t.Fatal(err)
	}
	return claims
}

func TestVapidHeader(t *testing.T) {
	a := &App{secret: []byte("test-secret")}
	endpoint, _ := url.Parse("https://push.example.net:443/push/abc")
	now := time.Now()
	header, err := a.vapidHeader(endpoint, now)
	if err != nil {
		t.Fatal(err)
	}
	// Every instance with the same secret signs with the same key.
	public := (&App{secret: []byte("test-secret")}).sitePublicKey()
	claims := signedBy(t, header, public)
	if claims["aud"] != "https://push.example.net" || claims["sub"] != vapidSubject {
		t.Errorf("claims %v", claims)
	}
	if exp := int64(claims["exp"].(float64)); exp <= now.Unix() || exp > now.Add(24*time.Hour).Unix() {
		t.Errorf("expires %d, now %d", exp, now.Unix())
	}
	if other := (&App{secret: []byte("another")}).sitePublicKey(); other == public {
		t.Error("two secrets, one key")
	}
}

func TestPushGoesOnlyToPublicAddresses(t *testing.T) {
	for _, s := range []string{"127.0.0.1", "10.1.2.3", "172.20.0.5", "192.168.1.1", "10.43.0.1", "169.254.169.254",
		"100.64.0.1", "0.0.0.0", "0.1.2.3", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fd00::1",
		"::ffff:10.0.0.1", "::ffff:127.0.0.1", "64:ff9b::a00:1", "2002:a00:1::",
		"::%a.b", "64:ff9b::a00:1%a.b", "2002:a00:1::%a.b", "2606:4700::6810:1%a.b"} {
		if publicIP(netip.MustParseAddr(s)) {
			t.Errorf("%s is taken for a public address", s)
		}
	}
	for _, s := range []string{"142.250.193.10", "17.57.144.1", "2606:4700::6810:1"} {
		if !publicIP(netip.MustParseAddr(s)) {
			t.Errorf("%s is refused", s)
		}
	}
	// The sender itself refuses to connect.
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { t.Error("a push reached this machine") }))
	defer srv.Close()
	if res, err := webPushHTTP.Get(srv.URL); err == nil {
		res.Body.Close()
		t.Error("connected to " + srv.URL)
	}
	// A zone once slipped past both checks, to this machine.
	if _, err := webPushHTTP.Get("https://[::%25a.b]/"); err == nil || !strings.Contains(err.Error(), "not a public address") {
		t.Errorf("zoned address: %v", err)
	}
}

func TestValidEndpoint(t *testing.T) {
	for _, s := range []string{
		"https://fcm.googleapis.com/fcm/send/abc:def",
		"https://updates.push.services.mozilla.com/wpush/v2/abc",
		"https://web.push.apple.com/abc",
		"https://wns2-par02p.notify.windows.com/w/?token=abc",
	} {
		if !validEndpoint(s) {
			t.Errorf("refused %s", s)
		}
	}
	for _, s := range []string{
		"", "http://fcm.googleapis.com/x", "https://localhost/x", "https://postgres:5432/x", "https://10.0.0.1/x",
		"https://[::1]/x", "https://fcm.googleapis.com:8443/x", "https://me@fcm.googleapis.com/x",
		"https://[::%25a.b]/x", "https://[64:ff9b::a00:1%25a.b]/x",
		"https://fcm.googleapis.com/" + strings.Repeat("a", 2048),
	} {
		if validEndpoint(s) {
			t.Errorf("accepted %s", s)
		}
	}
}

func TestBrowsersGetPushes(t *testing.T) {
	a := deletionApp(t)
	amy := a.testAccount(t, "amy", "secret1")
	bo := a.testAccount(t, "bo", "secret1")
	t.Setenv("PUSH_URL", "http://127.0.0.1:1") // on, with no phones to send to

	ua, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	auth := make([]byte, 16)
	rand.Read(auth)
	keys := map[string]any{"p256dh": base64.RawURLEncoding.EncodeToString(ua.PublicKey().Bytes()), "auth": base64.RawURLEncoding.EncodeToString(auth)}
	subscribe := func(endpoint string, keys map[string]any) int {
		t.Helper()
		code, _ := a.as(t, bo, "POST", "/api/push/subscribe", map[string]any{"endpoint": endpoint, "expirationTime": nil, "keys": keys})
		return code
	}
	if code := subscribe("https://push.example.com/one", keys); code != 200 {
		t.Fatalf("subscribe: %d", code)
	}
	for what, code := range map[string]int{
		"a local address": subscribe("https://127.0.0.1/x", keys),
		"no keys":         subscribe("https://push.example.com/two", map[string]any{}),
		"a short auth":    subscribe("https://push.example.com/two", map[string]any{"p256dh": keys["p256dh"], "auth": "c2hvcnQ"}),
	} {
		if code != 400 {
			t.Errorf("%s: %d", what, code)
		}
	}
	if code, _ := a.as(t, 0, "POST", "/api/push/subscribe", map[string]any{}); code != 401 {
		t.Errorf("signed out: %d", code)
	}
	// Ten browsers and phones are kept, the latest ones.
	for i := range 12 {
		subscribe("https://push.example.com/more"+string(rune('a'+i)), keys)
	}
	if n := a.count(t, `SELECT count(*) FROM devices WHERE uid = $1`, bo); n != 10 {
		t.Errorf("%d browsers kept", n)
	}
	if code, _ := a.as(t, bo, "POST", "/api/push/register", map[string]any{"token": "ExponentPushToken[phone]", "platform": "android"}); code != 200 {
		t.Fatalf("phone: %d", code)
	}
	if n := a.count(t, `SELECT count(*) FROM devices WHERE uid = $1`, bo); n != 10 ||
		a.count(t, `SELECT count(*) FROM devices WHERE uid = $1 AND token = 'ExponentPushToken[phone]'`, bo) != 1 {
		t.Errorf("%d browsers and phones kept", n)
	}
	if code, _ := a.as(t, bo, "POST", "/api/push/unregister", map[string]any{"token": "https://push.example.com/morel"}); code != 200 ||
		a.count(t, `SELECT count(*) FROM devices WHERE uid = $1`, bo) != 9 {
		t.Errorf("unregister: %d", code)
	}
	if _, err := a.db.Exec(`DELETE FROM devices WHERE uid = $1`, bo); err != nil {
		t.Fatal(err)
	}

	// A push service of our own, to see what arrives. It is on this machine,
	// which the real sender refuses, so the test's client stands in for it.
	type got struct {
		header http.Header
		body   []byte
	}
	arrived := make(chan got, 4)
	answer := http.StatusCreated
	service := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		status := answer
		arrived <- got{r.Header, b}
		w.WriteHeader(status)
	}))
	defer service.Close()
	real := webPushHTTP
	webPushHTTP = service.Client()
	defer func() { webPushHTTP = real }()
	// Saved as the app saves it, then pointed at the service here.
	addBrowser := func() {
		t.Helper()
		if code := subscribe("https://push.example.com/sub", keys); code != 200 {
			t.Fatalf("subscribe: %d", code)
		}
		if _, err := a.db.Exec(`UPDATE devices SET token = $1 WHERE token = 'https://push.example.com/sub'`, service.URL+"/sub"); err != nil {
			t.Fatal(err)
		}
	}
	addBrowser()
	receive := func() got {
		t.Helper()
		select {
		case g := <-arrived:
			return g
		case <-time.After(5 * time.Second):
			t.Fatal("no push arrived")
			return got{}
		}
	}

	if !a.notify(bo, amy, "request", "Friend request", "amy wants to be friends", map[string]any{"kind": "friends"}) {
		t.Fatal("bo cannot be told")
	}
	g := receive()
	claims := signedBy(t, g.header.Get("Authorization"), a.sitePublicKey())
	if claims["aud"] != service.URL {
		t.Errorf("for %v, sent to %s", claims["aud"], service.URL)
	}
	if g.header.Get("Content-Encoding") != "aes128gcm" || g.header.Get("TTL") != "259200" || g.header.Get("Urgency") != "normal" {
		t.Errorf("headers %v", g.header)
	}
	var message struct {
		Title, Body, Tag string
		Data             map[string]any
	}
	if err := json.Unmarshal(openPush(t, g.body, ua, auth), &message); err != nil {
		t.Fatal(err)
	}
	if message.Title != "Friend request" || message.Body != "amy wants to be friends" || message.Data["kind"] != "friends" || message.Tag == "" {
		t.Errorf("message %+v", message)
	}

	// An invite is urgent and short-lived; a service that says the browser is
	// gone, either way it says so, has it forgotten.
	forgotten := func() {
		t.Helper()
		for start := time.Now(); a.count(t, `SELECT count(*) FROM devices WHERE uid = $1`, bo) != 0; {
			if time.Since(start) > 5*time.Second {
				t.Fatal("a gone subscription was kept")
			}
			time.Sleep(20 * time.Millisecond)
		}
	}
	for _, gone := range []int{http.StatusGone, http.StatusNotFound} {
		answer = gone
		if gone != http.StatusGone {
			addBrowser()
		}
		a.rdb.Del(context.Background(), pushGate("invite", amy, bo))
		a.notify(bo, amy, "invite", "Come and play", "amy wants to play with you", map[string]any{"kind": "invite"})
		g = receive()
		if g.header.Get("Urgency") != "high" || g.header.Get("TTL") != "600" {
			t.Errorf("invite headers %v", g.header)
		}
		forgotten()
	}

	// Nothing buzzes in quiet hours, though an invite still goes through.
	answer = http.StatusCreated
	addBrowser()
	now := time.Now().UTC()
	offset := (1-now.Hour())*60 - now.Minute() // one in the morning for bo
	if offset < -12*60 {
		offset += 24 * 60
	}
	if code, _ := a.as(t, bo, "POST", "/api/settings", map[string]any{"quiet": true, "tz": offset}); code != 200 {
		t.Fatalf("quiet hours: %d", code)
	}
	a.rdb.Del(context.Background(), pushGate("invite", amy, bo))
	if !a.notify(bo, amy, "invite", "Come and play", "amy wants to play with you", map[string]any{"kind": "invite"}) {
		t.Error("an invite was refused at night")
	}
	select {
	case <-arrived:
		t.Error("a browser buzzed in quiet hours")
	case <-time.After(300 * time.Millisecond):
	}
}
