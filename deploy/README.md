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

## Optional settings: email, Google, Facebook

The backend reads these from a second secret, `khelnabedu-optional`. Leave out
what you do not use. Run on the server, then restart the backend:

```bash
k3s kubectl -n khelnabedu create secret generic khelnabedu-optional \
  --from-literal=SMTP_HOST=... --from-literal=SMTP_PORT=587 \
  --from-literal=SMTP_FROM=... --from-literal=SMTP_USER=... --from-literal=SMTP_PASS=... \
  --from-literal=GOOGLE_CLIENT_IDS=<web id>,<android id>,<ios id> \
  --from-literal=FACEBOOK_APP_ID=... --from-literal=FACEBOOK_APP_SECRET=...
k3s kubectl -n khelnabedu rollout restart deployment/server
```

Push notifications go through Expo's push service with no server setting;
add `PUSH_URL=off` to the same secret to send none.

Without `SMTP_HOST` the backend writes sign-up codes to its log instead of
emailing them, so set it before real people sign up.

The web app's sign-in buttons need the public ids at build time. Add them as
repository **variables** (not secrets): `GOOGLE_CLIENT_ID_WEB`,
`FACEBOOK_APP_ID`. The phone apps read `EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID`,
`EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS` and `EXPO_PUBLIC_FACEBOOK_APP_ID` when they
are built.

## Useful commands on the server

```bash
k3s kubectl -n khelnabedu get pods
k3s kubectl -n khelnabedu logs deployment/server --tail=100
k3s kubectl -n khelnabedu scale deployment/server --replicas=3
```

## Limits of this setup

- Plain HTTP on port 80. Browsers only allow the microphone on HTTPS, so voice
  will not work on the web until a domain and a certificate are added.
- One server: Postgres and Redis each run as a single pod with no backups set up.
