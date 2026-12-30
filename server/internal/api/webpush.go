package api

import (
	"bytes"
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
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strconv"
	"strings"
	"syscall"
	"time"
)

// Web push: the browser's side of the pushes in push.go. A browser that allows
// notifications hands over a subscription, which is an address at its maker's
// push service and two keys. The server posts each message there itself,
// encrypted for that browser (RFC 8291) and signed with this site's key
// (VAPID, RFC 8292). There is no third-party account to set up.

// vapidSubject tells a push service who is sending.
const vapidSubject = "https://khelnabedu.com"

// webTTL is how long a push service keeps a message for a browser that is
// closed or offline. An invite is kept only while it can still be taken up.
const webTTL = 3 * 24 * time.Hour

// siteKey is this site's web push key. It is made from the server's secret, so
// that every instance has the same one and nothing more has to be set up. A new
// secret means a new key. It also logs everyone out, which turns a browser's
// notifications off until the player turns them on again.
func (a *App) siteKey() *ecdsa.PrivateKey {
	// Almost every 32 bytes are a key; take the next where not.
	for i := 0; ; i++ {
		d, err := hkdf.Key(sha256.New, a.secret, nil, "web push key "+strconv.Itoa(i), 32)
		if err != nil {
			panic(err)
		}
		if k, err := ecdsa.ParseRawPrivateKey(elliptic.P256(), d); err == nil {
			return k
		}
	}
}

var b64url = base64.RawURLEncoding

// sitePublicKey is what a browser subscribes with.
func (a *App) sitePublicKey() string {
	b, err := a.siteKey().PublicKey.Bytes()
	if err != nil {
		panic(err)
	}
	return b64url.EncodeToString(b)
}

// webSub is one browser's subscription.
type webSub struct{ endpoint, p256dh, auth string }

// keys reads a subscription's two keys, or says they are not usable.
func (s webSub) keys() (public *ecdh.PublicKey, auth []byte, err error) {
	p, err := b64url.DecodeString(strings.TrimRight(s.p256dh, "="))
	if err != nil {
		return nil, nil, err
	}
	if public, err = ecdh.P256().NewPublicKey(p); err != nil {
		return nil, nil, err
	}
	auth, err = b64url.DecodeString(strings.TrimRight(s.auth, "="))
	if err == nil && len(auth) != 16 {
		err = errors.New("the auth secret is not 16 bytes")
	}
	return public, auth, err
}

// validEndpoint says whether this can be a push service's address: they are all
// public HTTPS hosts. What it resolves to is checked again when sending.
func validEndpoint(s string) bool {
	u, err := url.Parse(s)
	return err == nil && len(s) <= 2048 && u.Scheme == "https" && u.User == nil &&
		(u.Port() == "" || u.Port() == "443") &&
		// A name, never an address: a colon or a percent sign is part of an IPv6 one.
		strings.Contains(u.Hostname(), ".") && !strings.ContainsAny(u.Hostname(), ":%") && net.ParseIP(u.Hostname()) == nil
}

// pushSubscribe ties a browser's subscription to the logged-in player, as
// pushRegister does a phone's token. The body is what the browser's
// PushSubscription turns into as JSON.
func (a *App) pushSubscribe(w http.ResponseWriter, r *http.Request, c claims) {
	var req struct {
		Endpoint string `json:"endpoint"`
		Keys     struct {
			P256dh string `json:"p256dh"`
			Auth   string `json:"auth"`
		} `json:"keys"`
	}
	bad := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req) != nil || !validEndpoint(req.Endpoint)
	if !bad {
		_, _, err := webSub{req.Endpoint, req.Keys.P256dh, req.Keys.Auth}.keys()
		bad = err != nil
	}
	if bad {
		fail(w, 400, "That is not a push subscription")
		return
	}
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid, platform, p256dh, auth) VALUES ($1, $2, 'web', $3, $4)
		ON CONFLICT (token) DO UPDATE SET uid = $2, platform = 'web', p256dh = $3, auth = $4, updated = now()`,
		req.Endpoint, c.UID, req.Keys.P256dh, req.Keys.Auth); err != nil {
		fail(w, 500, "Could not save. Try again")
		return
	}
	a.capDevices(c.UID)
	writeJSON(w, 200, map[string]bool{"ok": true})
}

// encryptWeb seals a message for one browser as RFC 8291 lays it out: one
// aes128gcm record behind a header that carries the salt and the sender's
// one-time public key.
func encryptWeb(plain []byte, ua *ecdh.PublicKey, auth []byte, as *ecdh.PrivateKey, salt []byte) ([]byte, error) {
	const record = 4096
	asPublic := as.PublicKey().Bytes()
	header := append(append([]byte{}, salt...), 0, 0, record>>8, 0, byte(len(asPublic)))
	header = append(header, asPublic...)
	if len(header)+len(plain)+1+16 > record {
		return nil, errors.New("the message is too long for one push")
	}
	shared, err := as.ECDH(ua)
	if err != nil {
		return nil, err
	}
	info := "WebPush: info\x00" + string(ua.Bytes()) + string(asPublic)
	ikm, err := hkdf.Key(sha256.New, shared, auth, info, 32)
	if err != nil {
		return nil, err
	}
	key, err := hkdf.Key(sha256.New, ikm, salt, "Content-Encoding: aes128gcm\x00", 16)
	if err != nil {
		return nil, err
	}
	nonce, err := hkdf.Key(sha256.New, ikm, salt, "Content-Encoding: nonce\x00", 12)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	// 2 marks the end of the last record.
	return gcm.Seal(header, nonce, append(append([]byte{}, plain...), 2), nil), nil
}

// vapidHeader is the Authorization header for one push service: a token naming the
// service, good for some hours, signed with this site's key.
func (a *App) vapidHeader(endpoint *url.URL, now time.Time) (string, error) {
	origin := endpoint.Scheme + "://" + strings.TrimSuffix(endpoint.Host, ":443")
	claims, err := json.Marshal(map[string]any{"aud": origin, "exp": now.Add(12 * time.Hour).Unix(), "sub": vapidSubject})
	if err != nil {
		return "", err
	}
	token := b64url.EncodeToString([]byte(`{"typ":"JWT","alg":"ES256"}`)) + "." + b64url.EncodeToString(claims)
	hash := sha256.Sum256([]byte(token))
	r, s, err := ecdsa.Sign(rand.Reader, a.siteKey(), hash[:])
	if err != nil {
		return "", err
	}
	sig := make([]byte, 64)
	r.FillBytes(sig[:32])
	s.FillBytes(sig[32:])
	return "vapid t=" + token + "." + b64url.EncodeToString(sig) + ", k=" + a.sitePublicKey(), nil
}

// Addresses that are not on the public internet, beyond the private and local
// ones the standard library knows: shared carrier space, and ranges that hide
// another address inside them.
var notPublic = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("240.0.0.0/4"),
	netip.MustParsePrefix("64:ff9b::/96"),
	netip.MustParsePrefix("64:ff9b:1::/48"),
	netip.MustParsePrefix("2002::/16"),
}

func publicIP(ip netip.Addr) bool {
	// A zone ties an address to one network card, and no range above matches an
	// address that has one.
	zoned := ip.Zone() != ""
	ip = ip.Unmap()
	if zoned || !ip.IsGlobalUnicast() || ip.IsPrivate() {
		return false
	}
	for _, p := range notPublic {
		if p.Contains(ip) {
			return false
		}
	}
	return true
}

// publicOnly stops a connection to anything but a public address. Browsers
// name the endpoints, so without this a made-up one could have the server call
// the database or another machine inside its own network. It sees the address
// actually being dialled, so a name that changes what it points to is caught.
func publicOnly(_, address string, _ syscall.RawConn) error {
	ap, err := netip.ParseAddrPort(address)
	if err != nil || !publicIP(ap.Addr()) {
		return fmt.Errorf("%s is not a public address", address)
	}
	return nil
}

// webPushHTTP reaches push services: public addresses only, no proxy, and no
// following a redirect somewhere else.
var webPushHTTP = &http.Client{
	Timeout: 10 * time.Second,
	Transport: &http.Transport{
		DialContext:         (&net.Dialer{Timeout: 5 * time.Second, Control: publicOnly}).DialContext,
		ForceAttemptHTTP2:   true, // off by default with a dialer of our own
		TLSHandshakeTimeout: 5 * time.Second,
		IdleConnTimeout:     time.Minute,
	},
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

// postWeb sends one message to one browser and returns what its push service
// answered.
func (a *App) postWeb(s webSub, message []byte, ttl time.Duration, urgency string) (int, error) {
	endpoint, err := url.Parse(s.endpoint)
	if err != nil {
		return 0, err
	}
	ua, auth, err := s.keys()
	if err != nil {
		return 0, err
	}
	as, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		return 0, err
	}
	salt := make([]byte, 16)
	rand.Read(salt)
	body, err := encryptWeb(message, ua, auth, as, salt)
	if err != nil {
		return 0, err
	}
	req, err := http.NewRequest(http.MethodPost, s.endpoint, bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	authorization, err := a.vapidHeader(endpoint, time.Now())
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", authorization)
	req.Header.Set("Content-Encoding", "aes128gcm")
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("TTL", strconv.Itoa(int(ttl/time.Second)))
	req.Header.Set("Urgency", urgency)
	res, err := webPushHTTP.Do(req)
	if err != nil {
		// The address is left out of what gets logged.
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err
		}
		return 0, fmt.Errorf("%s: %w", endpoint.Host, err)
	}
	res.Body.Close()
	return res.StatusCode, nil
}

// sendWeb sends a message to a player's browsers, and forgets a subscription
// that its push service says is gone.
func (a *App) sendWeb(subs []webSub, message []byte, ttl time.Duration, urgency string) {
	for _, s := range subs {
		switch code, err := a.postWeb(s, message, ttl, urgency); {
		case err != nil:
			log.Printf("web push: %v", err)
		case code == http.StatusNotFound || code == http.StatusGone:
			a.db.Exec(`DELETE FROM devices WHERE token = $1`, s.endpoint)
		case code >= 300:
			u, _ := url.Parse(s.endpoint)
			log.Printf("web push: %s answered %d", u.Host, code)
		}
	}
}
