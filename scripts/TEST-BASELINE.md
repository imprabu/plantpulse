# Phase 0 test baseline

Recorded for the generic-bundles / Site→Group work. Re-run with `scripts/test-all.sh`.

## Site→Group rename migration (Phase 2)

Forward-only Liquibase changeset: `src/main/resources/db/changelog/20260415-generic-group-rename.yaml`.

- Renames tables/columns in place (`sites`→`groups`, `site_id`→`group_id`, custom fields → `custom_field_defs`/`custom_field_values` with `entity_type`, etc.).
- Updates privilege codes `site.*`→`group.*`, membership scope `ALL_SITES`→`ALL_GROUPS`, bulk `SITE`→`GROUP`.
- Historical changelogs and the demo seed SQL keep the old vocabulary; the rename runs after them on fresh DBs.
- Casbin policies are rebuilt from privileges (Redis cache); no durable `casbin_rule` table.
- After migrate, API paths are `/accounts/groups`, `/accounts/group-kinds`, `/accounts/custom-fields?entityType=DEVICE`.
- Local: drop/recreate `plantpulse_accounts` or let Liquibase apply the new changeset, then `./gradlew test -x npmInstall -x npmBuild`.

## Integration test database

PlantPulse `./gradlew test` uses the **host Postgres + Redis** configured in `envVariables_docker_local` (see `scripts/setup-local-postgres.sh`). Individual tests may still use mocks; there is no `/tmp/pp-test.gradle` include filter — the full suite runs.

## Backend

- PlantPulse: `./gradlew test` — BUILD SUCCESSFUL (full suite).
- telemetry-ingest: `./gradlew test` — BUILD SUCCESSFUL.

## Frontend

- Vitest: 6 files, 31 tests passed.
- `tsc --noEmit`: **0 errors** (baseline clean; no TS2379/TS4111 debt at Phase 0 close). Rename must not introduce new `tsc` errors.

## Playwright skips (keep until wired)

| Spec | Skip condition | Why kept |
|------|----------------|----------|
| `e2e/members/members.spec.ts` | `!E2E_AUTH_READY` | Needs members API wire in e2e |
| `e2e/integrations/integrations.spec.ts` | `!E2E_AUTH_READY` | Needs integrations wire in e2e |
| `e2e/integrations/integrations.spec.ts` (ledger) | `!INGEST_URL` | Delivery ledger needs telemetry-ingest `/v1` |
| `e2e/sites/sites-g4-g6.spec.ts` | `!E2E_AUTH_READY` | Needs G3 + seed session |
| `e2e/sites/sites-bulk.spec.ts` | worker not up | Background bulk jobs need JobRunr (`bootRunWorker`) |

## Devices console (Groups parity)

- Required when `E2E_AUTH_READY`: `e2e/devices/devices-page.spec.ts`, `devices-edit.spec.ts`, `devices-archive.spec.ts`, `devices-bulk.spec.ts`, `e2e/devices/devices-uc.spec.ts`
- Smoke subset: `npx playwright test e2e/smoke` includes `e2e/smoke/devices.spec.ts` (flat Add + row after submit)
- Backend: `DeviceServiceImplTest`, `DeviceBulkHandlerTest`, `DeviceApiContractTest` (`GET /devices/page`, restore cascade)
- Vitest: `frontend/src/test/devices.test.tsx` (form + bulk payloads)
- Postman folder `11 Devices`: page + archive/restore; folder `17 Bulk jobs`: `entityType=DEVICE` ARCHIVE
- Unique key: `(group_id, device_code, status)` — recreate after archive allowed
- Device restore under archived group restores the group first; UI confirms cascade with bundle group term

## Postman

- Collection: `postman/PlantPulse-PhaseA.postman_collection.json`
- Environment: `postman/PlantPulse-Local.postman_environment.json`
- Runner: newman (see `scripts/test-all.sh`)
- Baseline (Phase 0 close): **76 requests executed, 81 assertions, 0 failed**
- Site archive/status lifecycle uses ephemeral `createdSiteId` only — never archives seed `PLANT-01`.
- Devices: prefer ephemeral `createdDeviceCode` / `deviceId`; page + archive/restore assertions in folder `11 Devices`.

## Channel device-by-code note

Account-scoped device code lookup prefers **ACTIVE**, then lowest id, because uniqueness is per `(group_id, device_code, status)` and the same code may exist across lifecycle statuses / groups.
