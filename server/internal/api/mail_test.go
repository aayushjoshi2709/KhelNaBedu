package api

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"
)

// fakeSMTP accepts one message and reports every line the client sent.
func fakeSMTP(t *testing.T) (port string, sent <-chan []string) {
	t.Helper()
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { l.Close() })
	out := make(chan []string, 1)
	go func() {
		c, err := l.Accept()
		if err != nil {
			return
		}
		defer c.Close()
		var lines []string
		defer func() { out <- lines }()
		say := func(s string) { c.Write([]byte(s + "\r\n")) }
		say("220 test")
		data := false
		for r := bufio.NewScanner(c); r.Scan(); {
			line := r.Text()
			lines = append(lines, line)
			switch {
			case data:
				if line == "." {
					data = false
					say("250 ok")
				}
			case line == "DATA":
				data = true
				say("354 go on")
			case line == "QUIT":
				say("221 bye")
				return
			default:
				say("250 ok")
			}
		}
	}()
	_, port, err = net.SplitHostPort(l.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	return port, out
}

// The sender may be written with a name, as deploy/README.md shows it. Mail
// servers refuse a name in the envelope, so only the address goes there.
func TestMailCodeSender(t *testing.T) {
	for _, from := range []string{"KhelNaBedu <hello@mg.example.com>", "hello@mg.example.com"} {
		port, sent := fakeSMTP(t)
		t.Setenv("MAILGUN_API_KEY", "")
		t.Setenv("SMTP_HOST", "127.0.0.1")
		t.Setenv("SMTP_PORT", port)
		t.Setenv("SMTP_FROM", from)
		t.Setenv("SMTP_USER", "")
		if err := mailCode("player@example.com", "123456", "confirmation"); err != nil {
			t.Fatalf("%q: %v", from, err)
		}
		got := strings.Join(<-sent, "\n")
		if !strings.Contains(got, "\nMAIL FROM:<hello@mg.example.com>\n") {
			t.Errorf("%q: envelope sender wrong:\n%s", from, got)
		}
		want := "\nFrom: <hello@mg.example.com>\n"
		if strings.HasPrefix(from, "KhelNaBedu") {
			want = "\nFrom: \"KhelNaBedu\" <hello@mg.example.com>\n"
		}
		if !strings.Contains(got, want) || !strings.Contains(got, "Your confirmation code is 123456.") {
			t.Errorf("%q: message wrong:\n%s", from, got)
		}
	}

	t.Setenv("SMTP_FROM", "not an address")
	if err := mailCode("player@example.com", "123456", "confirmation"); err == nil {
		t.Error("a sender that is no address was accepted")
	}
}

// With a sending key the code goes to Mailgun's web API, and SMTP is not used.
func TestMailCodeMailgun(t *testing.T) {
	var path, user, key string
	var form url.Values
	mg := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path = r.Method + " " + r.URL.Path
		user, key, _ = r.BasicAuth()
		r.ParseForm()
		form = r.PostForm
		if key != "test-key" {
			http.Error(w, `{"message":"Invalid private key"}`, http.StatusUnauthorized)
		}
	}))
	defer mg.Close()
	t.Setenv("MAILGUN_API_BASE", mg.URL)
	t.Setenv("MAILGUN_API_KEY", "test-key")
	t.Setenv("MAILGUN_DOMAIN", "mg.example.com")
	t.Setenv("MAIL_FROM", "")
	t.Setenv("SMTP_HOST", "smtp.invalid")

	if err := mailCode("player@example.com", "123456", "password reset"); err != nil {
		t.Fatal(err)
	}
	if path != "POST /v3/mg.example.com/messages" || user != "api" || key != "test-key" {
		t.Errorf("request wrong: %s as %s", path, user)
	}
	for field, want := range map[string]string{
		"from":       "KhelNaBedu <no-reply@mg.example.com>",
		"to":         "player@example.com",
		"subject":    "Your code: 123456",
		"o:tracking": "no",
	} {
		if form.Get(field) != want {
			t.Errorf("%s = %q, want %q", field, form.Get(field), want)
		}
	}
	if !strings.Contains(form.Get("text"), "Your password reset code is 123456.") {
		t.Errorf("text wrong: %q", form.Get("text"))
	}

	// A refusal is reported with Mailgun's reason, and never with the key.
	t.Setenv("MAILGUN_API_KEY", "wrong-key")
	err := mailCode("player@example.com", "123456", "confirmation")
	if err == nil || !strings.Contains(err.Error(), "401") || !strings.Contains(err.Error(), "Invalid private key") || strings.Contains(err.Error(), "wrong-key") {
		t.Errorf("refusal reported as %v", err)
	}

	t.Setenv("MAILGUN_DOMAIN", "")
	if err := mailCode("player@example.com", "123456", "confirmation"); err == nil {
		t.Error("sent without a domain")
	}
}

// Mail services read a comma as "and another address".
func TestValidEmailIsOneAddress(t *testing.T) {
	for email, want := range map[string]bool{
		"player@example.com":        true,
		"first.last+tag@example.in": true,
		"x,victim@example.com":      false,
		"x;victim@example.com":      false,
		"<victim@example.com>":      false,
		"player@example.com,":       false,
		"two@addresses@example.com": false,
		"victim@example.com(1)":     false,
		"(a)victim@example.com":     false,
		`"victim"@example.com`:      false,
		`vic\tim@example.com`:       false,
		"a@[example.com]":           false,
		"group:victim@example.com":  false,
		"o'brien@example.com":       true,
		"प्रिया@example.in":         true,
		"a@b.co.in":                 true,
		"victim@gmail.com.":         false, // the same inbox, spelled again
	} {
		if validEmail(email) != want {
			t.Errorf("validEmail(%q) = %v", email, !want)
		}
	}
}

func TestMailbox(t *testing.T) {
	for email, want := range map[string]string{
		"Player@Example.com":      "player@example.com",
		"player+one@example.com":  "player@example.com",
		"p.l.a.y.e.r+x@gmail.com": "player@gmail.com",
		"player@googlemail.com":   "player@gmail.com",
		"first.last@example.com":  "first.last@example.com",
		" spaced@example.com ":    "spaced@example.com",
		"V.i_c-tim@proton.me":     "victim@proton.me",
		"victim+1@protonmail.com": "victim@proton.me",
		"vic-tim@pm.me":           "victim@proton.me",
		"vic-tim@example.com":     "vic-tim@example.com",
	} {
		if got := mailbox(email); got != want {
			t.Errorf("mailbox(%q) = %q, want %q", email, got, want)
		}
	}
}

// Every new code brings fresh guesses, so an inbox gets only so many a day, and
// a refused request leaves the last code sent working.
func TestCodesAreCappedPerInbox(t *testing.T) {
	a := testApp(t)
	t.Setenv("MAILGUN_API_KEY", "")
	t.Setenv("SMTP_HOST", "")
	ctx := t.Context()
	name := fmt.Sprintf("cap%d", time.Now().UnixNano())
	var id int64
	if err := a.db.QueryRow(`INSERT INTO users (username, pass, email) VALUES ('capped', 'x', $1) RETURNING id`, name+"@example.com").Scan(&id); err != nil {
		t.Fatal(err)
	}
	ask := func(email string) error {
		a.rdb.Del(ctx, fmt.Sprintf(keyResetGate, id)) // past the 30 second wait
		return a.sendReset(ctx, id, email)
	}
	for i := range mailPerDay {
		// A +tag is the same inbox.
		if err := ask(fmt.Sprintf("%s+%d@example.com", name, i)); err != nil {
			t.Fatalf("code %d: %v", i+1, err)
		}
	}
	last := a.rdb.Get(ctx, fmt.Sprintf(keyReset, id)).Val()
	if err := ask(name + "@example.com"); err != errMailLimit {
		t.Fatalf("code %d: %v, want the limit", mailPerDay+1, err)
	}
	if now := a.rdb.Get(ctx, fmt.Sprintf(keyReset, id)).Val(); now != last || last == "" {
		t.Errorf("the refused request changed the code: %q to %q", last, now)
	}
}

// A send that fails must not use up the day's codes, or leave a code that
// nobody was sent in place of the one they have.
func TestFailedSendCostsNothing(t *testing.T) {
	a := testApp(t)
	up := true
	mg := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !up {
			w.WriteHeader(500)
		}
	}))
	defer mg.Close()
	t.Setenv("MAILGUN_API_BASE", mg.URL)
	t.Setenv("MAILGUN_API_KEY", "test-key")
	t.Setenv("MAILGUN_DOMAIN", "mg.example.com")
	ctx := t.Context()
	email := fmt.Sprintf("down%d@example.com", time.Now().UnixNano())
	const id = 4242
	ask := func() error {
		a.rdb.Del(ctx, fmt.Sprintf(keyResetGate, id))
		return a.sendReset(ctx, id, email)
	}
	a.rdb.Del(ctx, fmt.Sprintf(keyReset, id))
	if err := ask(); err != nil {
		t.Fatal(err)
	}
	sent := a.rdb.Get(ctx, fmt.Sprintf(keyReset, id)).Val()
	up = false
	for range 2 * mailPerDay {
		if err := ask(); err == nil || err == errMailLimit {
			t.Fatalf("with the mail service down: %v", err)
		}
	}
	if now := a.rdb.Get(ctx, fmt.Sprintf(keyReset, id)).Val(); sent == "" || now != sent {
		t.Errorf("a failed send changed the code: %q to %q", sent, now)
	}
	up = true
	for i := range mailPerDay - 1 { // one was sent before the failures
		if err := ask(); err != nil {
			t.Fatalf("code %d once the service is back: %v", i+2, err)
		}
	}
	if err := ask(); err != errMailLimit {
		t.Errorf("after %d sent: %v, want the limit", mailPerDay, err)
	}
}

// Signing up with someone's address over and over must not stop them
// resetting a password.
func TestSignUpsDoNotUseUpResets(t *testing.T) {
	a := testApp(t)
	t.Setenv("MAILGUN_API_KEY", "")
	t.Setenv("SMTP_HOST", "")
	ctx := t.Context()
	email := fmt.Sprintf("busy%d@example.com", time.Now().UnixNano())
	for range mailPerDay {
		if err := a.countMail(ctx, mailSignUp, email); err != nil {
			t.Fatal(err)
		}
	}
	if err := a.countMail(ctx, mailSignUp, email); err != errMailLimit {
		t.Fatalf("sign-up codes past the day's count: %v", err)
	}
	if err := a.sendReset(ctx, 4243, email); err != nil {
		t.Errorf("reset after the sign-up codes ran out: %v", err)
	}
	a.rdb.Del(ctx, fmt.Sprintf(keyResetGate, 4243))
}

// Sign-up says whether a code is on its way, so the app does not claim one is.
func TestSignUpSaysWhenNoCodeWent(t *testing.T) {
	a := testApp(t)
	mg := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(500)
	}))
	defer mg.Close()
	t.Setenv("MAILGUN_API_BASE", mg.URL)
	t.Setenv("MAILGUN_API_KEY", "test-key")
	t.Setenv("MAILGUN_DOMAIN", "mg.example.com")
	name := fmt.Sprintf("s%d", time.Now().UnixNano()%1e12)
	w := httptest.NewRecorder()
	a.register(w, httptest.NewRequest("POST", "/api/register",
		strings.NewReader(`{"username":"`+name+`","password":"secret1","email":"`+name+`@example.com"}`)))
	var out struct {
		CodeSent *bool `json:"codeSent"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil || w.Code != 200 {
		t.Fatalf("sign-up: %d %v", w.Code, err)
	}
	if out.CodeSent == nil || *out.CodeSent {
		t.Errorf("no email went, but codeSent is %v", out.CodeSent)
	}
}

// Asking for a reset code is answered without waiting for the mail: how long
// the answer took would tell whether an address goes with a username.
func TestForgotDoesNotWaitForTheMail(t *testing.T) {
	a := deletionApp(t)
	a.testAccount(t, "amy", "secret1") // email amy@example.com
	release := make(chan struct{})
	let := sync.OnceFunc(func() { close(release) })
	sent := make(chan string, 4)
	mg := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		<-release
		r.ParseForm()
		sent <- r.PostForm.Get("to")
	}))
	defer mg.Close()
	defer let() // or closing the server would wait for ever after a failure
	t.Setenv("MAILGUN_API_BASE", mg.URL)
	t.Setenv("MAILGUN_API_KEY", "test-key")
	t.Setenv("MAILGUN_DOMAIN", "mg.example.com")
	mailKeys := []string{mailKey(mailReset, "amy@example.com")}
	a.rdb.Del(t.Context(), mailKeys...) // counted by address, so it outlives a run

	answered := make(chan int, 1)
	go func() {
		code, _ := a.as(t, 0, "POST", "/api/password/forgot", map[string]string{"login": "amy"})
		answered <- code
	}()
	select {
	case code := <-answered:
		if code != 200 {
			t.Fatalf("forgot: %d", code)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the answer waited for the mail")
	}
	let()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	a.WaitForMail(ctx)
	select {
	case to := <-sent:
		if to != "amy@example.com" {
			t.Errorf("mailed %q", to)
		}
	default:
		t.Fatal("no code went")
	}
}
