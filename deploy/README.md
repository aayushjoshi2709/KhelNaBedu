# Deploying KhelNaBedu

One Ubuntu server runs everything on Kubernetes (k3s): the web app, two copies
of the backend, Postgres and Redis. Traefik, which ships with k3s, serves port 80
and sends `/api` and `/ws` to the backend and everything else to the web app.

Every push to `main` runs `.github/workflows/deploy.yml`: tests, builds both
images, copies them to the server over SSH and rolls them out.

## One-time setup

1. **Server.** Copy `deploy/bootstrap.sh` to the server and run it as root. It
   installs k3s and generates the database password and token-signing key as
   the Kubernetes secret `khelnabedu`.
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
`bootstrap.sh` creates with the voice relay's login already in it. Add only
the keys you have; run on the server, then restart the backend:

```bash
k3s kubectl -n khelnabedu patch secret khelnabedu-optional --type merge -p '{"stringData":{
  "SMTP_HOST":"smtp.example.com", "SMTP_PORT":"587",
  "SMTP_FROM":"KhelNaBedu <hello@example.com>",
  "SMTP_USER":"...", "SMTP_PASS":"...",
  "GOOGLE_CLIENT_IDS":"<web client id>,<android client id>,<ios client id>"
}}'
k3s kubectl -n khelnabedu rollout restart deployment/server
```

| Key | What it turns on |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASS` | Sign-up and password-reset codes by email. Without `SMTP_HOST` the codes only go to the backend's log. |
| `GOOGLE_CLIENT_IDS` | Continue with Google (comma-separated list of every client id you use) |
| `APPLE_CLIENT_IDS` | Continue with Apple |
| `TURN_URL`, `TURN_USER`, `TURN_PASS` | Voice relay; already set by `bootstrap.sh` |
| `PUSH_URL` | Set to `off` to send no push notifications |

The web app's Google button also needs the web client id when it is built. Add
it on GitHub as a repository **variable** (Settings > Secrets and variables >
Actions > Variables) named `GOOGLE_CLIENT_ID_WEB`, then run the Deploy
workflow again.

The phone apps read `EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID` and
`EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS` when they are built.

Facebook sign-in is switched off: its button was removed from the app. The
backend still accepts it if `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET` are set.

## Useful commands on the server

```bash
k3s kubectl -n khelnabedu get pods
k3s kubectl -n khelnabedu logs deployment/server --tail=100
k3s kubectl -n khelnabedu scale deployment/server --replicas=3
```

## Limits of this setup

- Voice in the browser needs HTTPS. `traefik-config.yaml` and the second
  ingress in `k8s/ingress.yaml` ask Let's Encrypt for a certificate for the
  host name written there; change it to your own domain when you have one.
- One server: Postgres and Redis each run as a single pod with no backups set up.
