#!/usr/bin/env bash
# PlantPulse local setup (macOS / Linux). Invoked by Makefile.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Defaults (override via env or make VAR=...)
ACCOUNT_DOMAIN="${ACCOUNT_DOMAIN:-localplant}"
ACCOUNT_EMAIL="${ACCOUNT_EMAIL:-owner@localplant.test}"
ACCOUNT_PASSWORD="${ACCOUNT_PASSWORD:-P@ssw0rd123}"
ACCOUNT_COMPANY="${ACCOUNT_COMPANY:-Local Plant}"
ACCOUNT_FIRST="${ACCOUNT_FIRST:-Local}"
ACCOUNT_LAST="${ACCOUNT_LAST:-Owner}"
BUNDLE_TYPE="${BUNDLE_TYPE:-PLANT_MONITORING}"
REGION="${REGION:-ap-south-1}"
API_PORT="${API_PORT:-3000}"
WORKER_PORT="${WORKER_PORT:-8081}"
BASE_URL="${BASE_URL:-http://127.0.0.1:${API_PORT}}"
HOST_ALIAS="${ACCOUNT_DOMAIN}.localhost"

log()  { printf '==> %s\n' "$*"; }
warn() { printf 'WARN: %s\n' "$*" >&2; }
die()  { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "Missing required command: $1"
}

cmd_check() {
  log "Checking prerequisites"
  need_cmd java
  need_cmd curl
  need_cmd psql
  need_cmd pg_isready
  if ! java -version 2>&1 | head -1 | grep -Eq 'version \"(21|2[2-9])'; then
    warn "Java 21+ recommended (toolchain uses 21). Found: $(java -version 2>&1 | head -1)"
  fi
  if command -v podman >/dev/null 2>&1 || command -v docker >/dev/null 2>&1; then
    :
  else
    die "Need podman or docker to run Redis"
  fi
  if [[ ! -x ./gradlew ]]; then
    die "./gradlew missing or not executable"
  fi
  log "OK"
}

cmd_env() {
  log "Ensuring envVariables_docker_local"
  if [[ ! -f envVariables_docker_local ]]; then
    [[ -f envVariables_docker_local.example ]] || die "Missing envVariables_docker_local.example"
    cp envVariables_docker_local.example envVariables_docker_local
    log "Created envVariables_docker_local from example"
  else
    log "envVariables_docker_local already present"
  fi
  mkdir -p logs frontend/build
  [[ -f frontend/build/index.html ]] || printf '<html></html>\n' > frontend/build/index.html
}

cmd_postgres() {
  log "Postgres role + database"
  chmod +x scripts/setup-local-postgres.sh
  ./scripts/setup-local-postgres.sh
}

redis_up() {
  if command -v podman-compose >/dev/null 2>&1; then
    podman-compose up -d redis
  elif command -v podman >/dev/null 2>&1 && podman compose version >/dev/null 2>&1; then
    podman compose up -d redis
  elif command -v docker >/dev/null 2>&1; then
    docker compose up -d redis
  else
    die "Cannot start Redis (no podman-compose / podman compose / docker compose)"
  fi
}

cmd_redis() {
  log "Starting Redis"
  redis_up
  for i in $(seq 1 30); do
    if command -v redis-cli >/dev/null 2>&1; then
      redis-cli -h 127.0.0.1 -p 6379 ping 2>/dev/null | grep -qi PONG && { log "Redis up"; return 0; }
    fi
    nc -z 127.0.0.1 6379 2>/dev/null && { log "Redis port open"; return 0; }
    sleep 1
  done
  die "Redis did not become ready on 127.0.0.1:6379"
}

cmd_hosts() {
  local line="127.0.0.1 ${HOST_ALIAS}"
  local hosts_file="/etc/hosts"
  log "Hosts entry: ${line}"
  if grep -Eq "[[:space:]]${HOST_ALIAS}([[:space:]]|$)" "$hosts_file" 2>/dev/null; then
    log "Already present in ${hosts_file}"
    return 0
  fi
  if [[ "$(uname -s)" == "Darwin" ]] || [[ "$(id -u)" -ne 0 ]]; then
    if command -v sudo >/dev/null 2>&1; then
      printf '%s\n' "$line" | sudo tee -a "$hosts_file" >/dev/null
    else
      die "Cannot write ${hosts_file}; add manually: ${line}"
    fi
  else
    printf '%s\n' "$line" >> "$hosts_file"
  fi
  log "Added ${HOST_ALIAS} → 127.0.0.1"
}

api_healthy() {
  curl -sf "${BASE_URL}/actuator/health" >/dev/null 2>&1
}

worker_healthy() {
  curl -sf "http://127.0.0.1:${WORKER_PORT}/actuator/health" >/dev/null 2>&1
}

cmd_start() {
  cmd_env
  if api_healthy; then
    log "API already healthy on :${API_PORT}"
  else
    log "Starting API (bootRun) → logs/bootrun-api.log"
    ./gradlew bootRun -Penv=dl -x npmInstall -x npmBuild --no-daemon \
      > logs/bootrun-api.log 2>&1 &
    echo $! > logs/bootrun-api.pid
  fi
  if worker_healthy; then
    log "Worker already healthy on :${WORKER_PORT}"
  else
    log "Starting worker (bootRunWorker) → logs/bootrun-worker.log"
    ./gradlew bootRunWorker -Penv=dl --no-daemon \
      > logs/bootrun-worker.log 2>&1 &
    echo $! > logs/bootrun-worker.pid
  fi
  log "Waiting for API health..."
  for i in $(seq 1 90); do
    if api_healthy; then
      log "API ready: ${BASE_URL}"
      worker_healthy && log "Worker ready: http://127.0.0.1:${WORKER_PORT}" || warn "Worker not healthy yet (optional for signup)"
      return 0
    fi
    sleep 2
  done
  die "API failed to become healthy. See logs/bootrun-api.log"
}

cmd_stop() {
  log "Stopping local JVMs"
  if [[ -f logs/bootrun-api.pid ]]; then
    kill "$(cat logs/bootrun-api.pid)" 2>/dev/null || true
    rm -f logs/bootrun-api.pid
  fi
  if [[ -f logs/bootrun-worker.pid ]]; then
    kill "$(cat logs/bootrun-worker.pid)" 2>/dev/null || true
    rm -f logs/bootrun-worker.pid
  fi
  # Also free ports if leftover gradle children hold them
  if command -v lsof >/dev/null 2>&1; then
    lsof -tiTCP:"${API_PORT}" -sTCP:LISTEN 2>/dev/null | xargs kill -9 2>/dev/null || true
    lsof -tiTCP:"${WORKER_PORT}" -sTCP:LISTEN 2>/dev/null | xargs kill -9 2>/dev/null || true
  fi
  log "Stopped"
}

signin_ok() {
  curl -sf -o /dev/null -w "%{http_code}" \
    -H "Host: ${HOST_ALIAS}:${API_PORT}" \
    -H "Content-Type: application/json" \
    -d "{\"emailAddress\":\"${ACCOUNT_EMAIL}\",\"password\":\"${ACCOUNT_PASSWORD}\"}" \
    "${BASE_URL}/accounts/signin" | grep -qE '200'
}

cmd_signup() {
  api_healthy || die "API not up; run: make start"
  if signin_ok; then
    log "Account already active: ${ACCOUNT_EMAIL} @ ${HOST_ALIAS}"
    print_creds
    return 0
  fi

  log "Signing up ${ACCOUNT_EMAIL} (domain=${ACCOUNT_DOMAIN})"
  local signup_body signup_resp domain
  signup_body=$(cat <<EOF
{
  "companyName": "${ACCOUNT_COMPANY}",
  "emailAddress": "${ACCOUNT_EMAIL}",
  "industryType": "WaterUtilities",
  "firstName": "${ACCOUNT_FIRST}",
  "lastName": "${ACCOUNT_LAST}",
  "productCode": "PLANTPULSE",
  "region": "${REGION}",
  "bundleType": "${BUNDLE_TYPE}"
}
EOF
)
  signup_resp=$(curl -sf -H "Content-Type: application/json" \
    -d "$signup_body" "${BASE_URL}/accounts/signup") || die "Signup failed (PlantPulse API and telemetry ingest on MESSAGE_SERVICE_URL/:3001 must both be up)"
  domain=$(printf '%s' "$signup_resp" | sed -n 's/.*"domain"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)
  [[ -n "$domain" ]] || die "Signup response missing domain: ${signup_resp}"
  ACCOUNT_DOMAIN="$domain"
  HOST_ALIAS="${ACCOUNT_DOMAIN}.localhost"
  log "Domain=${ACCOUNT_DOMAIN}"

  cmd_hosts

  log "Fetching activation token from Postgres"
  local token
  token=$(PGPASSWORD="${DB_PASSWORD:-plantpulse}" psql -h 127.0.0.1 -U "${DB_USER:-plantpulse}" \
    -d "${DB_NAME:-plantpulse_accounts}" -tAc \
    "SELECT token FROM activation_tokens WHERE email = '${ACCOUNT_EMAIL}' AND used = false ORDER BY created_at DESC LIMIT 1;")
  [[ -n "$token" ]] || die "No unused activation token for ${ACCOUNT_EMAIL}"

  log "Activating account"
  local activate_body
  activate_body=$(cat <<EOF
{
  "emailAddress": "${ACCOUNT_EMAIL}",
  "firstName": "${ACCOUNT_FIRST}",
  "lastName": "${ACCOUNT_LAST}",
  "phoneNumber": "+1-555-0100",
  "password": "${ACCOUNT_PASSWORD}",
  "retypePassword": "${ACCOUNT_PASSWORD}"
}
EOF
)
  curl -sf -H "Host: ${HOST_ALIAS}:${API_PORT}" \
    -H "Content-Type: application/json" \
    -d "$activate_body" \
    "${BASE_URL}/accounts/activate?token=${token}" >/dev/null \
    || die "Activation failed"

  signin_ok || die "Signin failed after activate"
  print_creds
}

print_creds() {
  cat <<EOF

────────────────────────────────────────
PlantPulse local is ready

  API:      ${BASE_URL}
  Console:  http://${HOST_ALIAS}:${API_PORT}  (or Vite :5173 with Host ${HOST_ALIAS})
  Swagger:  ${BASE_URL}/swagger-ui.html
  Health:   ${BASE_URL}/actuator/health
  Worker:   http://127.0.0.1:${WORKER_PORT}
  JobRunr:  http://127.0.0.1:8000

  Host:     ${HOST_ALIAS}  → 127.0.0.1  (in /etc/hosts)
  Email:    ${ACCOUNT_EMAIL}
  Password: ${ACCOUNT_PASSWORD}
  Domain:   ${ACCOUNT_DOMAIN}

  Demo seed (if Liquibase applied): owner@acmeplant.test / P@ssw0rd123
────────────────────────────────────────
EOF
}

cmd_frontend() {
  need_cmd npm
  log "Installing frontend deps + starting Vite"
  (cd frontend && npm install --no-fund --no-audit)
  (cd frontend && npm run dev -- --host 127.0.0.1 --port 5173)
}

cmd_status() {
  api_healthy && echo "API: up" || echo "API: down"
  worker_healthy && echo "Worker: up" || echo "Worker: down"
  nc -z 127.0.0.1 6379 2>/dev/null && echo "Redis: up" || echo "Redis: down"
  pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1 && echo "Postgres: up" || echo "Postgres: down"
}

cmd_setup() {
  cmd_check
  cmd_env
  cmd_postgres
  cmd_redis
  cmd_hosts
  cmd_start
  cmd_signup
}

usage() {
  cat <<EOF
Usage: scripts/local-setup.sh <command>

  setup      Full local setup (check → env → postgres → redis → hosts → start → signup)
  check      Prerequisite checks
  env        Copy env example if missing
  postgres   Create DB role + database
  redis      Start Redis via compose
  hosts      Add 127.0.0.1 \${ACCOUNT_DOMAIN}.localhost to /etc/hosts
  start      Start API + worker
  stop       Stop API + worker
  signup     Signup + activate local account (idempotent)
  frontend   npm install + vite dev
  status     Port health

Env overrides: ACCOUNT_DOMAIN ACCOUNT_EMAIL ACCOUNT_PASSWORD ACCOUNT_COMPANY
EOF
}

main() {
  local cmd="${1:-}"
  [[ -n "$cmd" ]] || { usage; exit 1; }
  shift || true
  case "$cmd" in
    setup) cmd_setup "$@" ;;
    check|deps) cmd_check "$@" ;;
    env) cmd_env "$@" ;;
    postgres) cmd_postgres "$@" ;;
    redis) cmd_redis "$@" ;;
    hosts) cmd_hosts "$@" ;;
    start) cmd_start "$@" ;;
    stop) cmd_stop "$@" ;;
    signup) cmd_signup "$@" ;;
    frontend) cmd_frontend "$@" ;;
    status) cmd_status "$@" ;;
    help|-h|--help) usage ;;
    *) die "Unknown command: $cmd" ;;
  esac
}

main "$@"
