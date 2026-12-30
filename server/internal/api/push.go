package api

import (
	"bytes"
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"gameroom/server/internal/realtime"
)

// Push notifications. A phone registers its Expo push token after the player
// allows notifications; the server sends through Expo's push service, which
// relays to Apple and Google. A browser registers a subscription and is sent to
// directly: see webpush.go. Pushes are only about people the player knows:
// a friend request, a request accepted, a friend inviting them to play. Each
// player chooses which of these reach them: see settings.go.
//
//	PUSH_URL  where pushes to phones are posted (default: Expo's push
//	          service). Set to "off" to send nothing, to phones or browsers.

const expoPushURL = "https://exp.host/--/api/v2/push/send"

var pushHTTP = &http.Client{Timeout: 10 * time.Second}

func pushURL() string { return env("PUSH_URL", expoPushURL) }

func validPushToken(t string) bool {
	return len(t) <= 200 && (strings.HasPrefix(t, "ExponentPushToken[") || strings.HasPrefix(t, "ExpoPushToken[")) && strings.HasSuffix(t, "]")
}

// pushRegister ties a device's push token to the logged-in player. A token
// belongs to one player at a time: logging in as someone else moves it.
func (a *App) pushRegister(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var req struct {
		Token    string `json:"token"`
		Platform string `json:"platform"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req) != nil || !validPushToken(req.Token) {
		fail(w, 400, "That is not a push token")
		return
	}
	if req.Platform != "ios" && req.Platform != "android" {
		req.Platform = ""
	}
	if _, err := a.db.Exec(`INSERT INTO devices (token, uid, platform) VALUES ($1, $2, $3)
		ON CONFLICT (token) DO UPDATE SET uid = $2, platform = $3, updated = now()`, req.Token, c.UID, req.Platform); err != nil {
		fail(w, 500, "Could not save. Try again")
		return
	}
	a.capDevices(c.UID)
	writeJSON(w, 200, map[string]bool{"ok": true})
}

// capDevices keeps a player's ten latest phones and browsers, so that one
// account cannot make a single push into thousands of requests.
func (a *App) capDevices(uid int64) {
	a.db.Exec(`DELETE FROM devices WHERE uid = $1 AND token NOT IN
		(SELECT token FROM devices WHERE uid = $1 ORDER BY updated DESC, token LIMIT 10)`, uid)
}

// pushUnregister forgets a device, on log out or when the player turns
// notifications off.
func (a *App) pushUnregister(w http.ResponseWriter, r *http.Request) {
	c, ok := a.auth(r)
	if !ok {
		fail(w, 401, "Please log in again")
		return
	}
	var req struct {
		Token string `json:"token"`
	}
	// A browser's token is its endpoint, which can be long.
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req) != nil {
		fail(w, 400, "That is not a push token")
		return
	}
	a.db.Exec(`DELETE FROM devices WHERE token = $1 AND uid = $2`, req.Token, c.UID)
	writeJSON(w, 200, map[string]bool{"ok": true})
}

type pushMsg struct {
	To    string         `json:"to"`
	Title string         `json:"title"`
	Body  string         `json:"body"`
	Data  map[string]any `json:"data,omitempty"`
	Sound string         `json:"sound,omitempty"`
	TTL   int            `json:"ttl,omitempty"` // seconds; dropped if not delivered in them
	// Android holds a normal-priority push back while the phone sleeps.
	Priority string `json:"priority,omitempty"`
	// Android only: without it a push lands in a channel called Miscellaneous.
	ChannelID string `json:"channelId,omitempty"`
}

// The channel the app makes when notifications are turned on (push.native.ts).
// Android shows nothing sent to a channel that does not exist.
const phoneChannel = "default"

// pushGate is the key that stops one person buzzing another again too soon.
func pushGate(kind string, from, to int64) string {
	return "gr:push:" + kind + ":" + strconv.FormatInt(from, 10) + ":" + strconv.FormatInt(to, 10)
}

// inviteOpened lets a friend's next invite buzz again soon, once the player has
// opened the app to the last one. Not at once, so that invite after invite
// cannot follow them out of the app.
func (a *App) inviteOpened(to, from int64) {
	a.rdb.ExpireLT(context.Background(), pushGate("invite", from, to), 2*time.Minute)
}

// notify sends one push to every device of a player and reports whether the
// player can be told this way. kind and from limit repeats: the same person
// can cause the same kind of push to someone once in ten minutes, and a ring
// once in four. The answer to a ring has no limit here.
func (a *App) notify(to, from int64, kind, title, body string, data map[string]any) bool {
	if pushURL() == "off" {
		return false
	}
	wanted, quiet := a.wantsPush(to, kind, time.Now())
	if !wanted {
		return false
	}
	rows, err := a.db.Query(`SELECT token, platform, p256dh, auth FROM devices WHERE uid = $1`, to)
	if err != nil {
		return false
	}
	// What arrives after it has lapsed only misleads.
	asking := kind == "invite" || kind == "ring" || kind == "answer"
	life, priority := 0, ""
	if asking {
		life, priority = int(realtime.InviteTTL/time.Second), "high"
	}
	var msgs []pushMsg
	var browsers []webSub
	for rows.Next() {
		var t, platform, p256dh, auth string
		switch {
		case rows.Scan(&t, &platform, &p256dh, &auth) != nil:
		case platform == "web":
			browsers = append(browsers, webSub{t, p256dh, auth})
		default:
			msgs = append(msgs, pushMsg{To: t, Title: title, Body: body, Data: data, Sound: "default", TTL: life, Priority: priority, ChannelID: phoneChannel})
		}
	}
	rows.Close()
	if len(msgs) == 0 && len(browsers) == 0 {
		return false
	}
	if quiet {
		// Nothing buzzes at night. An invite still goes through, to wait in the
		// app: refusing it would tell the friend what time it is there.
		return asking
	}
	// A ring has a limit of its own (realtime.RingGap), a little longer than
	// this. Each answer uses up one ring, so rings bound answers too, and a ring
	// can be answered long after it was made: two answers may come close together.
	gap := 10 * time.Minute
	if kind == "ring" {
		gap = realtime.RingGap - time.Minute
	}
	if kind != "answer" {
		if ok, _ := a.rdb.SetNX(context.Background(), pushGate(kind, from, to), 1, gap).Result(); !ok {
			return true // reachable, but they were told a moment ago
		}
	}
	if len(msgs) > 0 {
		go a.sendPush(msgs)
	}
	if len(browsers) > 0 {
		// The tag makes a newer push of a kind from a person replace the last,
		// and an answer replace their invite.
		tag := kind
		if kind == "answer" {
			tag = "invite"
		}
		message, _ := json.Marshal(map[string]any{"title": title, "body": body, "data": data, "tag": tag + "-" + strconv.FormatInt(from, 10)})
		ttl, urgency := webTTL, "normal"
		if life > 0 {
			ttl = time.Duration(life) * time.Second
		}
		if priority == "high" {
			urgency = "high"
		}
		go a.sendWeb(browsers, message, ttl, urgency)
	}
	return true
}

func (a *App) sendPush(msgs []pushMsg) {
	b, _ := json.Marshal(msgs)
	res, err := pushHTTP.Post(pushURL(), "application/json", bytes.NewReader(b))
	if err != nil {
		log.Printf("push: %v", err)
		return
	}
	defer res.Body.Close()
	var out struct {
		Data []struct {
			Status  string `json:"status"`
			Details struct {
				Error string `json:"error"`
			} `json:"details"`
		} `json:"data"`
	}
	if json.NewDecoder(res.Body).Decode(&out) != nil {
		return
	}
	// A token the phone no longer uses is dropped so it is not tried again.
	for i, d := range out.Data {
		if i < len(msgs) && d.Status == "error" && d.Details.Error == "DeviceNotRegistered" {
			a.db.Exec(`DELETE FROM devices WHERE token = $1`, msgs[i].To)
		}
	}
}

func (a *App) username(id int64) string {
	var n string
	a.db.QueryRow(`SELECT username FROM users WHERE id = $1`, id).Scan(&n)
	return n
}
