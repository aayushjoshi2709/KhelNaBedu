package api

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/mail"
	"net/smtp"
	"net/url"
	"os"
	"strings"
	"time"
)

// Outgoing email: the sign-up and password-reset codes.

var mailHTTP = &http.Client{Timeout: 10 * time.Second}

// A code email lands in someone's inbox and costs money, and anyone can ask for
// one, so each inbox gets only so many a day. That also bounds how often a code
// can be guessed: every new code brings fresh guesses (codeMaxTry), and without
// this one could be had every half minute for as long as someone kept asking.
// Sign-up and reset codes are counted apart, so that signing up with someone's
// address cannot use up what they need to reset a password.
const (
	mailPerDay = 6
	keyMailDay = "gr:mail:%s:%s" // kind, inbox
	mailSignUp = "signup"
	mailReset  = "reset"
)

var errMailLimit = errors.New("this inbox has had its codes for today")

// mailbox is the inbox an address ends up in. A +tag reaches the same one;
// Gmail also ignores dots, and Proton dots, hyphens and underscores.
func mailbox(email string) string {
	email = strings.ToLower(strings.TrimSpace(email))
	local, domain, ok := strings.Cut(email, "@")
	if !ok {
		return email
	}
	local, _, _ = strings.Cut(local, "+")
	switch domain {
	case "gmail.com", "googlemail.com":
		local, domain = strings.ReplaceAll(local, ".", ""), "gmail.com"
	case "proton.me", "protonmail.com", "protonmail.ch", "pm.me":
		local, domain = strings.NewReplacer(".", "", "-", "", "_", "").Replace(local), "proton.me"
	}
	return local + "@" + domain
}

func mailKey(kind, email string) string {
	sum := sha256.Sum256([]byte(mailbox(email))) // no addresses in Redis keys
	return fmt.Sprintf(keyMailDay, kind, hex.EncodeToString(sum[:]))
}

// countMail takes one of the day's code emails for this inbox. It is asked
// before a code is made, so that a refusal leaves the last one sent working.
func (a *App) countMail(ctx context.Context, kind, email string) error {
	n, err := a.countTry(ctx, mailKey(kind, email), 24*time.Hour)
	if err != nil {
		return err
	}
	if n > mailPerDay {
		return errMailLimit
	}
	return nil
}

// sendNewCode emails a new code and only then stores it, with fresh tries. If
// the mail does not go, the day's count gets it back and the code sent before
// still works.
func (a *App) sendNewCode(ctx context.Context, kind, email, codeKey, tryKey, what string) error {
	if err := a.countMail(ctx, kind, email); err != nil {
		return err
	}
	ctx = context.WithoutCancel(ctx) // finish even if the one asking hangs up
	code := newCode()
	if err := mailCode(email, code, what); err != nil {
		if e := a.rdb.Decr(ctx, mailKey(kind, email)).Err(); e != nil {
			log.Printf("give back a code email: %v", e)
		}
		return err
	}
	pipe := a.rdb.TxPipeline()
	pipe.Set(ctx, codeKey, code, codeTTL)
	pipe.Del(ctx, tryKey)
	_, err := pipe.Exec(ctx)
	return err
}

// mailCode emails a code, through Mailgun's web API when MAILGUN_API_KEY is
// set, else over SMTP when SMTP_HOST is. With neither it writes the code to
// the server log, which is only good for development.
func mailCode(email, code, what string) error {
	subject := "Your code: " + code
	text := "Your " + what + " code is " + code + ".\r\nIt works for 10 minutes. If you did not ask for it, ignore this email.\r\n"
	switch {
	case os.Getenv("MAILGUN_API_KEY") != "":
		return sendMailgun(email, subject, text)
	case os.Getenv("SMTP_HOST") != "":
		return sendSMTP(email, subject, text)
	}
	log.Printf("DEV ONLY, no mail service set: %s code for %s is %s", what, email, code)
	return nil
}

// sendMailgun posts one plain-text message to Mailgun with the domain's
// sending key. MAILGUN_API_BASE is only needed for Mailgun's EU region.
func sendMailgun(to, subject, text string) error {
	domain := os.Getenv("MAILGUN_DOMAIN")
	if domain == "" {
		return errors.New("MAILGUN_API_KEY is set but MAILGUN_DOMAIN is not")
	}
	form := url.Values{
		"from":       {env("MAIL_FROM", "KhelNaBedu <no-reply@"+domain+">")},
		"to":         {to},
		"subject":    {subject},
		"text":       {text},
		"o:tracking": {"no"},
	}
	req, err := http.NewRequest(http.MethodPost,
		env("MAILGUN_API_BASE", "https://api.mailgun.net")+"/v3/"+url.PathEscape(domain)+"/messages",
		strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.SetBasicAuth("api", os.Getenv("MAILGUN_API_KEY"))
	res, err := mailHTTP.Do(req)
	if err != nil {
		return fmt.Errorf("mailgun: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode/100 != 2 {
		why, _ := io.ReadAll(io.LimitReader(res.Body, 300))
		return fmt.Errorf("mailgun: %s: %s", res.Status, bytes.TrimSpace(why))
	}
	return nil
}

// sendSMTP sends the same message over SMTP, for any other mail provider.
func sendSMTP(to, subject, text string) error {
	host := os.Getenv("SMTP_HOST")
	// SMTP_FROM may be "Name <address>": the From header carries both, the SMTP
	// envelope only the address.
	sender, err := mail.ParseAddress(os.Getenv("SMTP_FROM"))
	if err != nil {
		return fmt.Errorf("SMTP_FROM is not an email address: %w", err)
	}
	msg := "From: " + sender.String() + "\r\nTo: " + to + "\r\nSubject: " + subject +
		"\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n" + text
	var auth smtp.Auth
	if u := os.Getenv("SMTP_USER"); u != "" {
		auth = smtp.PlainAuth("", u, os.Getenv("SMTP_PASS"), host)
	}
	return smtp.SendMail(host+":"+env("SMTP_PORT", "587"), auth, sender.Address, []string{to}, []byte(msg))
}
