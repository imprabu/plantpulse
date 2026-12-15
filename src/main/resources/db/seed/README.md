# PlantPulse demo seed

| File | Purpose |
|------|---------|
| [plantpulse-demo-account.sql](./plantpulse-demo-account.sql) | One `acmeplant` account + related rows |
| Liquibase | [../changelog/20260329-seed-demo-account.yaml](../changelog/20260329-seed-demo-account.yaml) (runs on app start) |

## Credentials (matches Postman Local env)

| Field | Value |
|-------|-------|
| Domain / Host | `acmeplant` → `acmeplant.localhost:3000` |
| Owner email | `owner@acmeplant.test` |
| Admin email | `admin@acmeplant.test` |
| Password | `P@ssw0rd123` |
| Site | `PLANT-01` (numeric `id` from DB identity) |
| Devices | `TRB142-01` (GATEWAY), `UV500-01` (HORIBA_STP) — numeric ids |
| Integrations | Partner REST + CPCB ODAMS — numeric ids |

Site/device/integration primary keys are **bigint identity** (auto-generated). Capture them from API list responses or DB after seed — do not hardcode UUIDs.

Owner membership: `ACCOUNT_ADMIN` / `ALL_SITES`.  
Admin membership: `ADMIN` / `SELECTED` → `PLANT-01`.

## Local DB reset (after UUID→bigint schema change)

```bash
PGPASSWORD=plantpulse psql -h 127.0.0.1 -U plantpulse -d postgres -c \
  "DROP DATABASE IF EXISTS plantpulse_accounts WITH (FORCE); CREATE DATABASE plantpulse_accounts OWNER plantpulse;"
# then bootRun — Liquibase + this seed re-apply
```

## What is seeded

organizations, accounts, account_configs, users, user_credentials, roles, role_privileges, memberships, membership_sites, sites, devices, device_io_mappings, integrations, integration_bindings, integration_param_maps, integration_secrets, activation_tokens, sessions (inactive placeholder), modules, field_definitions, module_data, unique_field_values.

Uses existing `products` (`PLANTPULSE`) and `device_type_io_templates` (HORIBA seed).

## Manual apply (without restart)

```bash
PGPASSWORD=plantpulse psql -h 127.0.0.1 -U plantpulse -d plantpulse_accounts \
  -f src/main/resources/db/seed/plantpulse-demo-account.sql
```

Idempotent: skips if `accounts.domain = 'acmeplant'` already exists.
