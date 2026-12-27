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

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp
  ufw allow 443/tcp
fi
echo "Server is ready. Push to main to deploy."
