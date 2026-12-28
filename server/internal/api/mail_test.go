package api

import (
	"bufio"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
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
	} {
		if validEmail(email) != want {
			t.Errorf("validEmail(%q) = %v", email, !want)
		}
	}
}
