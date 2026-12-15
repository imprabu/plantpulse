#!/usr/bin/env bash
# Create PlantPulse role + database on host Postgres (no Docker/Podman Postgres).
set -euo pipefail

DB_NAME="${DB_NAME:-plantpulse_accounts}"
DB_USER="${DB_USER:-plantpulse}"
DB_PASSWORD="${DB_PASSWORD:-plantpulse}"
PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-5432}"

echo "Using Postgres at ${PGHOST}:${PGPORT}"

if ! command -v psql >/dev/null 2>&1; then
  echo "psql not found. Install PostgreSQL client tools." >&2
  exit 1
fi

if ! pg_isready -h "$PGHOST" -p "$PGPORT" >/dev/null 2>&1; then
  echo "Postgres is not accepting connections on ${PGHOST}:${PGPORT}." >&2
  echo "Start it first, e.g.: brew services start postgresql@15" >&2
  exit 1
fi

# Prefer connecting as current OS user (Homebrew default), then postgres
ADMIN_URLS=(
  "postgresql://${PGHOST}:${PGPORT}/postgres"
  "postgresql://postgres@${PGHOST}:${PGPORT}/postgres"
)

admin_ok=""
for url in "${ADMIN_URLS[@]}"; do
  if psql "$url" -v ON_ERROR_STOP=1 -c 'SELECT 1' >/dev/null 2>&1; then
    admin_ok="$url"
    break
  fi
done

if [[ -z "$admin_ok" ]]; then
  echo "Could not connect as local superuser. Set PGUSER/PGPASSWORD and retry." >&2
  exit 1
fi

psql "$admin_ok" -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${DB_USER}') THEN
    CREATE ROLE ${DB_USER} LOGIN PASSWORD '${DB_PASSWORD}' CREATEDB;
    RAISE NOTICE 'Created role ${DB_USER}';
  ELSE
    ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASSWORD}';
    RAISE NOTICE 'Updated password for role ${DB_USER}';
  END IF;
END
\$\$;

SELECT 'CREATE DATABASE ${DB_NAME} OWNER ${DB_USER}'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${DB_NAME}')\gexec

GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};
SQL

# Schema privileges for Liquibase on Postgres 15+
PGPASSWORD="$DB_PASSWORD" psql -h "$PGHOST" -p "$PGPORT" -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 <<SQL
GRANT ALL ON SCHEMA public TO ${DB_USER};
ALTER SCHEMA public OWNER TO ${DB_USER};
SQL

echo "Ready: jdbc:postgresql://${PGHOST}:${PGPORT}/${DB_NAME} (user ${DB_USER})"
echo "App defaults already point here via envVariables_docker_local / application.properties."
