# KhelNaBedu

Game rooms with accounts, live voice and chat, and fourteen games, eleven of them
playable with no network.

- `server/` Go backend
- `app/` React Native (Expo) client for Android, iOS and web

## Run it locally

Needs Go, Node, Postgres and Redis.

```bash
createdb gameroom
cd server && JWT_SECRET=$(openssl rand -hex 32) DEV_PURCHASES=1 go run ./cmd/server
cd app && npx expo start --web
```

Voice and Google ads use native modules, so on a phone they need a development
build (`npx expo run:android`), not Expo Go. In the browser, voice works. Ads
are off unless the server is run with `ADS_ENABLED=1`, and on the development
server they are labelled placeholders.

### The web app is installable

`app/public/` holds what makes it one: `manifest.json`, the icons, the page
template and `sw.js`. In Chrome and Edge an `Install app` button shows on the
sign-in and Home screens once the browser offers to install (after a click and
about 30 seconds on the first visit). On an iPhone there is no button: use
Share, then Add to Home Screen. `sw.js` is registered only in production
builds; it fetches the page fresh when online, so a release shows on the next
load, and keeps the app opening when there is no network. To take it out again,
ship a `sw.js` that clears its caches and unregisters itself: deleting the file
leaves it running in browsers that already have it.

### Android

Needs Android Studio (its bundled Java 21 and the SDK). With an emulator or phone connected:

```bash
cd app
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" npx expo run:android
adb reverse tcp:8080 tcp:8080   # lets the device reach the local server
```

The first build takes about 8 minutes and creates `app/android/`.

## How it scales

Server instances hold only sockets. Everything else is shared:

- **Postgres** has accounts, win counts and the ad-free flag.
- **Redis** has every table (members, chat, full game state), saved with
  optimistic locking so two instances cannot overwrite each other.
- **Redis pub/sub** carries messages to whichever instances hold a table's
  players, so players at one table can be on different instances.

Run any number of instances behind a load balancer that supports WebSockets.
Sticky sessions are not needed. Point the health check at `GET /healthz`.

- **Scale down:** on SIGTERM an instance fails its health check, tells its
  players to reconnect and exits. Seats are held for 20 seconds, so games carry on.
- **Crash:** other instances notice the missing heartbeat within about 10
  seconds, mark those players away, and free their seats after the grace period.
- **Timers** (quiz clocks, Tambola draws) are driven by whichever instance has a
  player at the table; the lock decides which one wins.

## Play online

Besides private tables (joined by code), players can be matched with strangers.
`Find a game` or a game's `Play online` button seats the player at an online
table of that game that is waiting, or opens a new one. Online tables have no
host: the game starts by itself 5 seconds after enough players arrive, and a
rematch starts 10 seconds after each game. Waiting tables are kept in one Redis
set per game (`gr:mm:<game>`), so matching works across instances.

If a player is still short of opponents after 6 seconds, computer players take
the empty seats (`server/internal/realtime/bots.go`). They are labelled BOT in the app, play
at Medium (see below), leave when the last person leaves, and games against
them do not count on the leaderboard. None sits down to the three conversation
games: their tables wait for a person, and after the same 6 seconds the app
offers a lone player a game of Quick Ludo instead.

## Play with computer

Every game except the three conversation games has "Play with computer". It
opens a solo table (`Solo` in `server/internal/realtime/room.go`): a bot sits down immediately,
nobody else can join, and it is never listed or matched. Results against bots
are not counted.

Computer players are Easy, Medium or Hard, asked in a sheet of its own when
the game is started, the last choice first among them (Snakes & Ladders and
Rock Paper Scissors are luck, so they have no levels).
They live in `app/src/rules/bots.ts` and see only what a person at the table
could; in Quiz Rush and Word Scramble, which are simulated, the level is how
soon and how often rightly they answer. A Hard move must take under 150 ms in
the server's interpreter, and a test in `server/internal/games` checks it.
Computer players that fill empty seats at an online table are Medium.

## Play offline

The same eleven games can be played with no network, against the computer or by
passing one phone round, for any number of players the game seats (Tambola: up
to four tickets on one phone). Quiz Rush and Word Scramble are taken in turns
on one phone. A game's sheet on the Games tab, the "No connection" bar (at a
table, when no game is in play) and the "No connection" screen lead
there. Nothing is sent to the server, so offline games add no XP and do not
count on the leaderboard. Signing in the first time still needs a connection.

## Sounds and motion

Every move behaves like the real thing (dice tumble, discs drop, tokens hop,
ropes stretch) and is heard. The sounds are made from recipes in
`app/src/fx/recipes.ts`: the web makes them as it goes; for the phones
`npm run sounds` (in `app/`) renders them into `app/assets/sounds`, and
`npm test` fails while those are out of date. Android plays them through
`app/modules/game-sounds` (SoundPool: over whatever music is on, at the media
volume), iOS through `expo-audio`. `app/src/fx/cues.ts` says which change in a
game makes which sound. The speaker button at the top of a game turns sounds off.
A phone app built before this has no sounds until it is built again.

## One set of rules

Each game is written once, in `app/src/rules/`. The app runs it for offline
play; the server runs the same code to check every move at its tables, through
a JavaScript interpreter written in Go
([goja](https://github.com/dop251/goja)). `npm run rules` (in `app/`) packages
it as `server/internal/games/rules.gen.js`, which is committed, so the server
builds without Node. Run it after changing a rule: `npm test` fails until you
do, and so does `go test -count=1 ./...` (without `-count=1`, Go may repeat an
old pass, as the rules live outside its module).

## Friends

Tap a player at a table to send a friend request; it becomes a friendship when
they accept (`server/internal/api/friends.go`, table `friends`). The Friends tab shows who
is online and lets you join a friend's table. Online status is a short-lived
Redis key per connected player (`gr:on:<user>`), refreshed every 5 seconds.

From the Friends tab you can add someone by username, join a friend's table or
remove them. Each friend has one button to get them: `Invite` when they are
online (it opens a private table and they get a popup), `Ring` when they are
away, at a table too, never both. A ring is a push that asks them to come and
play; it opens no table. It goes to friends with notifications on, once in five
minutes, and waits an hour for them.

## Email verification

Sign-up needs an email. The server emails a 6-digit code (10 minutes, 5
tries, resend after 30 seconds, at most 6 sign-up and 6 reset codes to one
inbox a day) and the account cannot open a table until it is confirmed. To send
real email set `MAILGUN_API_KEY` (a Mailgun sending key)
and `MAILGUN_DOMAIN`, or, for another provider, `SMTP_HOST`, `SMTP_PORT` (587),
`SMTP_USER`, `SMTP_PASS` and `SMTP_FROM`. With neither the code is only
written to the server log, which is for development and must not ship.
Accounts created before this feature count as verified.

## Sign-in with Google, Apple and Facebook

The start screen has "Continue with" buttons on both tabs. The app gets a
token from the provider and posts it to `POST /api/oauth`; the server checks
it with the provider and makes the account the first time. Each provider is
off until its ids are set, and its button then says it is not set up yet.

| Provider | Server | App |
|---|---|---|
| Google | `GOOGLE_CLIENT_IDS` (comma-separated: the web client id, and the iOS one) | `EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB` (web and Android), `_IOS`. Android shows Google's own account sheet (`app/modules/google-sign-in`); Google Cloud also needs an Android client with the package name and the SHA-1 of each signing key |
| Apple | `APPLE_CLIENT_IDS` (the iOS bundle id, `com.khelnabedu.app`) | iOS only; needs the Sign in with Apple capability and a signing team |
| Facebook | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | `EXPO_PUBLIC_FACEBOOK_APP_ID`; add `fb<app id>` as a URL scheme in `app.json` |

A Google or Apple sign-in whose verified email already has a confirmed
account opens that account. Facebook emails are not trusted for this.

## Passwords

"Forgot password?" on the Log in tab emails a 6-digit code (same limits as
sign-up) and takes the code with a new password. The answer is the same
whether or not the account exists. "Change password" is in the Me tab.
Accounts made before email was collected have no email and cannot reset.

## Favourites and game invites

Mark a friend as a favourite from their menu on the Friends tab. Favourites
get a star and are listed first. A game's sheet on the Games tab has `Invite a
friend`, which opens a second sheet of the friends who are online and free: tap
`Invite` to open a table on that game for the two. An invite that finds a
friend's app just gone to the background is pushed to their phone or browser
too, if they turned notifications on, and waits ten minutes for them.

## Ads

Ads are switched off for now. The server's `ADS_ENABLED` (set in
`deploy/k8s/server.yaml`; `1` switches them on) reaches the apps in
`/api/config`, so switching them on needs a deploy. Phone apps built from this
change on follow it without a new build; older builds ignore it and keep showing
ads, so replace any that are installed. While ads are off there are no banners,
full-screen ads or "Remove ads" offers, and the phone apps do not start Google's
ad SDK. The website has no ad network yet, so it shows ads only on the
development server, as placeholders, whatever the live server says.

When on: a banner outside games, a short full-screen ad after a game, and a long
full-screen ad after every third game (`LONG_AD_EVERY` in `Room.tsx`). On web
the long ad is a placeholder with a 30-second countdown before Skip works. On
phones it is an AdMob rewarded interstitial (`EXPO_PUBLIC_ADMOB_LONG_ANDROID`,
`EXPO_PUBLIC_ADMOB_LONG_IOS`): Google decides its length and when it can be
closed, and its policy does not allow covering an ad with our own timer.
Accounts that paid to remove ads see none of these.

### iOS

`cd app/ios && LANG=en_US.UTF-8 pod install`, then `npx expo run:ios`. An `ios`
folder made before a change to `app.json` keeps the old settings: run
`npx expo prebuild -p ios` again first.
Without the UTF-8 locale CocoaPods fails on this machine.

## Blocking and reports

A player's card at the table has "Block or report" (`server/internal/api/blocks.go`,
tables `blocks` and `reports`). A blocked pair is never seated or matched
together and cannot send friend requests; blocking also ends a friendship.
Reports are only stored: there is no moderator screen yet, so someone has to
read the `reports` table, and `deleted_accounts.reports` for accounts that have
since been deleted.

## Deleting accounts

Players delete their own account under Me, on the confirm-email screen or at
`/delete-account`. There is no command for deleting one on someone's behalf.
Do not delete the `users` row by hand: that keeps no 180-day record and takes
the reports about the account with it.

## Server layout

```
server/
  cmd/server/         entry point: reads the environment, connects, serves
  internal/api/       HTTP routes, accounts, friends, rewards, push, database schema
  internal/realtime/  tables, live connections, presence, computer players
  internal/games/     runs the app's game rules (see "One set of rules"), no network or database
  scripts/            end-to-end test
```

`api` uses `realtime`, and `realtime` uses `games`; nothing points the other way.

## Tests

```bash
(cd app && npm test)
cd server && go test -count=1 ./...
go build -o /tmp/gameroom ./cmd/server && node scripts/e2e.mjs /tmp/gameroom
```

The first tests the game rules, and that the server has a current copy of them. The last command starts three instances and checks cross-instance play,
scale-down and a crash. It uses Redis database 9.

## Not done yet

- **Payments.** The paywall and `POST /api/purchase` exist, but there is no
  Google Play / App Store billing and no receipt verification. The server only
  grants ad-free when started with `DEV_PURCHASES=1`.
- **Ad ids.** `app.json` and the app use Google's test ids. Set your AdMob app
  ids in `app.json` and the `EXPO_PUBLIC_ADMOB_*` unit ids before release.
- **TURN.** Voice is peer to peer. Without a TURN relay (`TURN_URL` and
  `TURN_SECRET`) many mobile-network users will not connect.
- **Moderation.** No reporting, blocking or age gate.
- **Rate limiting** on login and chat.

## Adding a game

1. Rules: add it in `app/src/rules/` (a `Rules` object, and an entry in `CATALOG`
   and `RULES` in `index.ts`). Keep what players must not see under `secret`.
2. Board: add a component in `app/src/games/` and register it in `index.tsx`.
3. `npm run rules` in `app/`, and restart the server. The server needs no change.
