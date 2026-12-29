# Deploying KhelNaBedu

One Ubuntu server runs everything on Kubernetes (k3s): the web app, two copies
of the backend, Postgres and Redis. Traefik, which ships with k3s, serves port 80
and sends `/api` and `/ws` to the backend and everything else to the web app.

Every push to `main` runs `.github/workflows/deploy.yml`: tests, builds both
images, copies them to the server over SSH and rolls them out.

## One-time setup

1. **Server.** Copy `deploy/bootstrap.sh`, `deploy/firewall.sh` and
   `deploy/traefik-config.yaml` to the server and run `bootstrap.sh` as root. It
   installs k3s, generates the database password and token-signing key as
   the Kubernetes secret `khelnabedu`, and turns on the [firewall](#firewall).
2. **Deploy key.** Make a key used only for deploys and put its public half in
   the server's `~/.ssh/authorized_keys`:

   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/khelnabedu-deploy -N "" -C khelnabedu-deploy
   ssh-copy-id -i ~/.ssh/khelnabedu-deploy.pub root@<server>
   ```
3. **GitHub secrets** (repository Settings > Secrets and variables > Actions):

   | Secret | Value |
   |---|---|
   | `SSH_HOST` | the server's address |
   | `SSH_USER` | `root` |
   | `SSH_PRIVATE_KEY` | contents of `~/.ssh/khelnabedu-deploy` |
   | `SSH_KNOWN_HOSTS` | output of `ssh-keyscan <server>` |

4. Push to `main`, or run the Deploy workflow by hand.

## Settings to add: email, Google

The backend reads these from the secret `khelnabedu-optional`, which
`bootstrap.sh` creates with the voice relay's settings already in it. Add only
the keys you have; run on the server, then restart the backend:

```bash
k3s kubectl -n khelnabedu patch secret khelnabedu-optional --type merge -p '{"stringData":{
  "SMTP_HOST":"smtp.example.com", "SMTP_PORT":"587",
  "SMTP_FROM":"KhelNaBedu <hello@example.com>",
  "SMTP_USER":"...", "SMTP_PASS":"...",
  "GOOGLE_CLIENT_IDS":"<web client id>,<ios client id>"
}}'
k3s kubectl -n khelnabedu rollout restart deployment/server
```

For email through Mailgun there is a script, run from your own computer:
`bash deploy/set-mail.sh root@<server>`. It asks for a Mailgun sending key
(Domain settings > Sending keys) without showing it, sets the three mail keys
and restarts the backend.

| Key | What it turns on |
|---|---|
| `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, `MAIL_FROM` | Sign-up and password-reset codes by email through Mailgun's web API. `MAIL_FROM` is optional. For Mailgun's EU region also set `MAILGUN_API_BASE` to `https://api.eu.mailgun.net`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASS` | The same codes over SMTP, for another provider; used when there is no `MAILGUN_API_KEY`. With neither, the codes only go to the backend's log. |
| `GOOGLE_CLIENT_IDS` | Continue with Google (comma-separated list of every client id you use) |
| `APPLE_CLIENT_IDS` | Continue with Apple (the iOS bundle id, `com.khelnabedu.app`) |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | Deleting an account also withdraws its Sign in with Apple access (`APPLE_PRIVATE_KEY` is the text of the .p8 key) |
| `DELETED_KEEP_DAYS` | Days a deleted account's username, email, join date, Google or Apple sign-in id and the reports about it are kept (default 180, `0` keeps nothing). India's IT Rules 2021, rule 3(1)(h), ask intermediaries to keep registration details for 180 days, so take legal advice before setting it lower |
| `TURN_URL`, `TURN_SECRET` | [Voice relay](#voice-relay); already set by `bootstrap.sh` |
| `PUSH_URL` | Set to `off` to send no push notifications, to phones or browsers |

Web notifications need nothing set up. The server makes their key from
`JWT_SECRET` and posts to each browser's own push service over HTTPS. A new
`JWT_SECRET` means a new key. It also logs everyone out, which turns a
browser's notifications off until the player turns them on again.

Android app notifications go through Expo and Google, and need two files from
one Firebase project (package `com.khelnabedu.app`): `app/google-services.json`,
which is part of the app, and a service account key, which is secret: upload it
to the Expo project as the FCM V1 key and never add it to git.

The account deletion page that the store listings link to is `https://khelnabedu.com/delete-account`.

For Google sign-in on the web, the OAuth web client also needs
`https://khelnabedu.com` (no trailing slash) under **Authorised redirect URIs**.

The web app's Google button also needs the web client id when it is built. Add
it on GitHub as a repository **variable** (Settings > Secrets and variables >
Actions > Variables) named `GOOGLE_CLIENT_ID_WEB`, then run the Deploy
workflow again.

The phone apps read `EXPO_PUBLIC_API_URL` (set it to `https://khelnabedu.com`)
when they are built. Android also reads `EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB`, and
iOS `EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS`.

Facebook sign-in is switched off: its button was removed from the app. The
backend still accepts it if `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET` are set.

## Ads

Ads are switched off. To switch them on, set `ADS_ENABLED` to `"1"` in
`k8s/server.yaml`, commit and push. It is set there, so a key of the same name
in `khelnabedu-optional` does nothing. Phone apps built from this change on pick
it up at their next start or reconnect, with no new build; older builds ignore
the switch and keep showing ads. Build your AdMob IDs in first (see
`docs/GOOGLE_SETUP.md`), or the phones show Google's test ads. The website shows
no ads until an ad network is added to it, whatever the switch says.

## Voice relay

Phones that cannot reach each other directly send their audio through coturn
(`k8s/turn.yaml`). It has no fixed password. `/api/config` gives a signed-in
player with a confirmed email their own login, which lasts six hours and is
made with `TURN_SECRET`; coturn checks it with the same secret. Anyone else
gets only the STUN server. coturn's limit of 12 relayed connections
(`--user-quota`) is counted per player.

**A server set up before this** has no `TURN_SECRET` yet, and the relay does not
start without one. Run this on it before you deploy (the secret is not printed):

```bash
k3s kubectl -n khelnabedu patch secret khelnabedu-optional --type merge -p "{\"stringData\":{\"TURN_SECRET\":\"$(openssl rand -hex 32)\"}}"
```

`TURN_USER` and `TURN_PASS` are no longer read. If you deployed first, or to
change the secret later, run the same command and then restart both:

```bash
k3s kubectl -n khelnabedu rollout restart deployment/server deployment/turn
```

## Firewall

From the internet the server answers on SSH (22), the website (80 and 443) and
the voice relay (3478, and UDP 49160-49200 for the audio). Everything else is
closed, Kubernetes' own ports (6443, 10250, 8472) included. `firewall.sh` sets
this up with `ufw`; to change a server that is already running:

```bash
ssh root@<your host> 'sh -s' < deploy/firewall.sh
```

`ufw status` lists what is open and `ufw disable` turns it off. Two rules live
outside that list, in `/etc/ufw/after.init`: one closes Kubernetes' node ports,
which `ufw` does not see, and one drops port 8472 even from the server itself.
A second server in the cluster would need to be let through both.

## Useful commands on the server

```bash
k3s kubectl -n khelnabedu get pods
k3s kubectl -n khelnabedu logs deployment/server --tail=100
k3s kubectl -n khelnabedu scale deployment/server --replicas=3
```

## Who comes back

`deploy/pairs.sql` counts, week by week, the pairs who played together again
within a week of first playing. A week shows up two weeks after it starts, once
all its pairs have had their seven days. From a checkout of this repository:

```bash
ssh root@<your host> 'k3s kubectl -n khelnabedu exec -i statefulset/postgres -- psql -U gameroom -d gameroom' < deploy/pairs.sql
```

The record behind it (which two accounts finished games together on which day,
how many, and whether they were friends then) is kept 180 days and goes with
either account. A privacy policy has to mention it.

## Limits of this setup

- Voice in the browser needs HTTPS. `k8s/domain.yaml` puts khelnabedu.com (and
  `www`) on a Let's Encrypt certificate that Traefik renews by itself, and sends
  plain HTTP there. The older `sslip.io` name keeps working through
  `traefik-config.yaml` and the second ingress in `k8s/ingress.yaml`.
- One server: Postgres and Redis each run as a single pod with no backups set up.
