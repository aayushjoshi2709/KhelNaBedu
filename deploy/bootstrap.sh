#!/usr/bin/env bash
# One-time setup of the Ubuntu server. Run as root:
#   bash bootstrap.sh
# Installs k3s (single-node Kubernetes with Traefik on ports 80/443), creates
# the namespace and generates the database password and token-signing key as
# a Kubernetes secret. Safe to run again: existing secrets are kept.
set -euo pipefail

if ! command -v k3s >/dev/null; then
  curl -sfL https://get.k3s.io | sh -
fi
until k3s kubectl get nodes 2>/dev/null | grep -q ' Ready'; do sleep 2; done

# HTTPS certificates: see traefik-config.yaml (must sit next to this script).
if [ -f "$(dirname "$0")/traefik-config.yaml" ]; then
  cp "$(dirname "$0")/traefik-config.yaml" /var/lib/rancher/k3s/server/manifests/traefik-config.yaml
fi

k3s kubectl create namespace khelnabedu --dry-run=client -o yaml | k3s kubectl apply -f -

if ! k3s kubectl -n khelnabedu get secret khelnabedu >/dev/null 2>&1; then
  pg=$(openssl rand -hex 24)
  k3s kubectl -n khelnabedu create secret generic khelnabedu \
    --from-literal=POSTGRES_PASSWORD="$pg" \
    --from-literal=DATABASE_URL="postgres://gameroom:$pg@postgres:5432/gameroom?sslmode=disable" \
    --from-literal=JWT_SECRET="$(openssl rand -hex 32)"
  echo "Created secret khelnabedu"
else
  echo "Secret khelnabedu already exists, left as is"
fi

# Voice relay: its address, and the secret the backend makes players' logins
# with and coturn checks them with (see k8s/turn.yaml). It is never printed.
if ! k3s kubectl -n khelnabedu get secret khelnabedu-optional >/dev/null 2>&1; then
  ip=$(hostname -I | awk '{print $1}')
  turn=$(openssl rand -hex 32)
  k3s kubectl -n khelnabedu create secret generic khelnabedu-optional \
    --from-literal=TURN_URL="turn:$ip:3478" \
    --from-literal=TURN_SECRET="$turn"
  echo "Created secret khelnabedu-optional"
elif [ -z "$(k3s kubectl -n khelnabedu get secret khelnabedu-optional -o jsonpath='{.data.TURN_SECRET}')" ]; then
  # A server set up when the relay had one fixed login.
  turn=$(openssl rand -hex 32)
  k3s kubectl -n khelnabedu patch secret khelnabedu-optional --type merge -p "{\"stringData\":{\"TURN_SECRET\":\"$turn\"}}"
  echo "Added TURN_SECRET to secret khelnabedu-optional"
fi

# The firewall: from outside, only SSH, the website and the voice relay.
if [ -f "$(dirname "$0")/firewall.sh" ]; then
  sh "$(dirname "$0")/firewall.sh"
else
  echo "firewall.sh is not next to this script, so the firewall was not set up"
fi
echo "Server is ready. Push to main to deploy."
