#!/usr/bin/env bash
# Start PlantPulse as two local JVMs: API (3000) + JobRunr worker (8081 / dashboard 8000).
# Requires host Postgres (scripts/setup-local-postgres.sh) + Redis (podman-compose up -d redis).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
mkdir -p logs

echo "Starting API (bootRun) → logs/bootrun-api.log"
./gradlew bootRun -Penv=dl --no-daemon > logs/bootrun-api.log 2>&1 &
echo $! > logs/bootrun-api.pid

echo "Starting JobRunr worker (bootRunWorker) → logs/bootrun-worker.log"
./gradlew bootRunWorker -Penv=dl --no-daemon > logs/bootrun-worker.log 2>&1 &
echo $! > logs/bootrun-worker.pid

echo "Waiting for health..."
for i in $(seq 1 60); do
  api_ok=0
  worker_ok=0
  curl -sf http://127.0.0.1:3000/actuator/health >/dev/null 2>&1 && api_ok=1
  curl -sf http://127.0.0.1:8081/actuator/health >/dev/null 2>&1 && worker_ok=1
  if [[ "$api_ok" == "1" && "$worker_ok" == "1" ]]; then
    echo "API:    http://127.0.0.1:3000  (JobRunr BGS off)"
    echo "Worker: http://127.0.0.1:8081  (JobRunr BGS on)"
    echo "Dashboard: http://127.0.0.1:8000"
    echo "Stop: kill \$(cat logs/bootrun-api.pid) \$(cat logs/bootrun-worker.pid)"
    exit 0
  fi
  sleep 3
done

echo "Timed out. Check logs/bootrun-api.log and logs/bootrun-worker.log" >&2
exit 1
