#!/usr/bin/env bash
# Gives the app its mail key, so sign-up and password-reset codes are sent by
# email through Mailgun's web API. Asks for the sending key without showing it;
# it goes to the server over SSH into the secret khelnabedu-optional, and
# nowhere else. Run it again to change the key.
#   bash deploy/set-mail.sh root@<server> [mailgun-domain] [sender]
set -euo pipefail

server=${1:?usage: bash deploy/set-mail.sh root@<server> [mailgun-domain] [sender]}
domain=${2:-mg.khelnabedu.com}
sender=${3:-KhelNaBedu <no-reply@$domain>}

read -rs -p "Mailgun sending key for $domain: " apikey
echo
[ -n "$apikey" ] || { echo "No key entered, nothing changed."; exit 1; }

sshkey="$HOME/.ssh/server_8c"
[ -f "$sshkey" ] || sshkey=

# Values are sent as base64, so no character can break the JSON, and over
# stdin, so none of them shows in a process list.
b64() { printf '%s' "$1" | base64 | tr -d '\n'; }
patch=$(printf '{"data":{"MAILGUN_API_KEY":"%s","MAILGUN_DOMAIN":"%s","MAIL_FROM":"%s"}}' \
  "$(b64 "$apikey")" "$(b64 "$domain")" "$(b64 "$sender")")

printf '%s' "$patch" | ssh ${sshkey:+-i "$sshkey"} "$server" '
  set -e
  cat | k3s kubectl -n khelnabedu patch secret khelnabedu-optional --type merge --patch-file /dev/stdin >/dev/null
  k3s kubectl -n khelnabedu rollout restart deployment/server
  k3s kubectl -n khelnabedu rollout status deployment/server --timeout=180s'
echo "Done. Sign up on the site with your email: the code should arrive within a minute."
