#!/usr/bin/env bash
# Start PlantPulse stack with Podman Compose (redis + app). Postgres is host-local.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
mkdir -p logs

if ! command -v podman >/dev/null 2>&1; then
  echo "podman not found" >&2
  exit 1
fi

# Prefer python podman-compose (more reliable on macOS than `podman compose` plugin)
if command -v podman-compose >/dev/null 2>&1; then
  COMPOSE=(podman-compose)
elif podman compose version >/dev/null 2>&1; then
  COMPOSE=(podman compose)
else
  echo "Need 'podman-compose' or 'podman compose'." >&2
  exit 1
fi

# Ensure VM is up (macOS)
if ! podman info >/dev/null 2>&1; then
  echo "Starting podman machine..."
  podman machine start || true
  sleep 3
fi

echo "[1/2] Building and starting PlantPulse stack..."
"${COMPOSE[@]}" up -d --build

echo "[2/2] Waiting for health..."
for i in $(seq 1 90); do
  if curl -sf http://127.0.0.1:3000/actuator/health >/dev/null 2>&1; then
    echo "PlantPulse is up: http://127.0.0.1:3000"
    echo "Swagger: http://127.0.0.1:3000/swagger-ui.html"
    echo "Logs: ${COMPOSE[*]} logs -f plantpulse"
    exit 0
  fi
  sleep 3
done

echo "Timed out waiting for health. Check: ${COMPOSE[*]} logs plantpulse" >&2
exit 1
