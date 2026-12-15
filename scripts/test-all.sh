#!/usr/bin/env bash
# Run PlantPulse Phase 0+ regression suites (backend, ingest, frontend, Postman).
# Integration tests use the local Postgres/Redis from envVariables_docker_local
# (or Testcontainers where a test class opts in). Documented baseline: host Postgres
# + Redis; see scripts/setup-local-postgres.sh.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
INGEST_ROOT="${INGEST_ROOT:-$(cd "$ROOT/../plantpulse-telemetry-ingest" 2>/dev/null && pwd || true)}"
FRONTEND="$ROOT/frontend"
POSTMAN_COLLECTION="$ROOT/postman/PlantPulse-PhaseA.postman_collection.json"
POSTMAN_ENV="$ROOT/postman/PlantPulse-Local.postman_environment.json"

RESET_RATE_LIMIT="${RESET_RATE_LIMIT:-1}"
RUN_POSTMAN="${RUN_POSTMAN:-1}"
RUN_PLAYWRIGHT="${RUN_PLAYWRIGHT:-1}"
RUN_INGEST="${RUN_INGEST:-1}"

log() { printf '\n==> %s\n' "$*"; }

reset_signin_rate_limit() {
  if [[ "$RESET_RATE_LIMIT" != "1" ]]; then
    return 0
  fi
  log "Resetting sign-in rate limit (Redis FLUSHDB)"
  if command -v redis-cli >/dev/null 2>&1; then
    redis-cli FLUSHDB >/dev/null 2>&1 || true
  elif command -v podman >/dev/null 2>&1; then
    local cid
    cid="$(podman ps -q --filter ancestor=redis 2>/dev/null | head -1 || true)"
    if [[ -n "$cid" ]]; then
      podman exec "$cid" redis-cli FLUSHDB >/dev/null 2>&1 || true
    fi
  fi
}

log "PlantPulse backend ./gradlew test"
(
  cd "$ROOT"
  ./gradlew test -x npmInstall -x npmBuild --no-daemon
)

if [[ "$RUN_INGEST" == "1" ]]; then
  if [[ -z "${INGEST_ROOT}" || ! -d "$INGEST_ROOT" ]]; then
    echo "INGEST_ROOT not found (set INGEST_ROOT or place plantpulse-telemetry-ingest next to plantpulse)." >&2
    exit 1
  fi
  log "telemetry-ingest ./gradlew test ($INGEST_ROOT)"
  (
    cd "$INGEST_ROOT"
    ./gradlew test --no-daemon
  )
fi

log "Frontend Vitest"
(
  cd "$FRONTEND"
  npm test -- --run
)

if [[ "$RUN_PLAYWRIGHT" == "1" ]]; then
  reset_signin_rate_limit
  log "Frontend Playwright"
  (
    cd "$FRONTEND"
    npx playwright test
  )
fi

if [[ "$RUN_POSTMAN" == "1" ]]; then
  reset_signin_rate_limit
  log "Postman (newman)"
  if ! curl -sf "http://127.0.0.1:3000/actuator/health" >/dev/null 2>&1; then
    echo "API not reachable on :3000 — start bootRun before Postman, or set RUN_POSTMAN=0." >&2
    exit 1
  fi
  npx --yes newman run "$POSTMAN_COLLECTION" \
    -e "$POSTMAN_ENV" \
    --folder "00 Demo seed (skip signup)" \
    --folder "01 Health" \
    --folder "04 Signin" \
    --folder "05 Session" \
    --folder "06 Roles" \
    --folder "07 Sites" \
    --folder "08 Members" \
    --folder "09 Channel (S2S)" \
    --folder "10 Hardening checks" \
    --folder "11 Devices" \
    --folder "12 Channel devices" \
    --folder "13 Integrations" \
    --folder "14 Channel integrations" \
    --folder "15 Gap contracts (G3 / G4 / UC-DEV)" \
    --folder "16 Settings IAM" \
    --folder "17 Bulk jobs (generic)"
fi

log "All requested suites finished OK"
