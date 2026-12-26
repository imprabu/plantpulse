# PlantPulse

| Field | Value |
|-------|-------|
| Status | Canonical — aligned with current Phase A implementation |
| Repo | `plantpulse` (Java account / registry service) |
| Package | `com.plantpulse.account` |
| Stack | Java 21, Spring Boot, PostgreSQL, Redis, Casbin, Liquibase, JobRunr |
| DB | `plantpulse_accounts` |
| Product code | `PLANTPULSE` |
| Sibling | **plantpulse-telemetry-ingest** — metrics only (not this repo) |

Local run: `make setup` (macOS/Linux) or `make.bat setup` (Windows). Details: root [README.md](../README.md).
API contract: [postman/PlantPulse-PhaseA.postman_collection.json](../postman/PlantPulse-PhaseA.postman_collection.json).  
Tests: [scripts/TEST-BASELINE.md](../scripts/TEST-BASELINE.md).  
Console measurement APIs (PlantPulse parent + ingest `/v1` + `Long` ids + `hrsession` cookie + CORS): [specs/telemetry-ingest-ui-api-requirements.md](./specs/telemetry-ingest-ui-api-requirements.md).

---

## 1. Purpose and boundaries

PlantPulse is the **identity, tenancy, group/device registry, IO mapping, bundle catalog, outbound integration metadata, and Channel S2S** service for multi-device monitoring.

| Concern | PlantPulse | plantpulse-telemetry-ingest |
|---------|------------|------------------------------|
| Signup, session, roles, privileges, `bundle_type` | SoT | Channel authorize / bundle read; ingest `accounts` row created synchronously on signup |
| Groups + membership group scope | SoT | Read via Channel (no local master) |
| Devices + `device_type` | SoT | Read via Channel |
| IO → `internal_key` → `ingest_column` | SoT | Apply at decode |
| Metrics / timeseries | No | SoT |
| Integration config (CUSTOM_REST / PCB_ODAMS), halt/resume | SoT | Push runtime after ingest |
| Console UI | Vite `frontend/` against live APIs | Measurement queries `/v1` (when connected) |

**Rules:** each service owns its DB; cross-service state via **Channel HTTP** only; browser never calls `/channel/**` or ingest `/internal/**`; **no Kafka** between services (`app.kafka.enabled=false` by default). Signup provisions the ingest tenant with a synchronous PlantPulse → ingest HTTP call.

```text
Console (Vite frontend/)
  ├── user JWT / hrsession → PlantPulse /accounts/**   (IAM, groups, devices, IO, integrations)
  └── user JWT / hrsession → telemetry-ingest /v1/**   (metrics only)
                                  │
                                  └── Channel JWT S2S → PlantPulse /channel/**

PlantPulse signup / startup backfill
  └── S2S Bearer → telemetry-ingest POST /internal/accounts   (Long accountId)
```

Hierarchy SoT:

```text
Organization → Account (bundle_type) → Group → Device (+ optional parent) → device_io_mappings
                                      Membership + Role + group_scope (ALL_GROUPS | SELECTED)
```

UX labels (“Site”, “Facility”, …) come from **bundle YAML**, not schema. Tables and people APIs use **`groups`**.

---

## 2. Domain model

### 2.1 Core IAM

`organizations`, `products`, `accounts` (`bundle_type`, `bundle_version`), `users`, `user_credentials`, `memberships` (`group_scope_mode`), `membership_groups`, `roles`, `privileges`, `role_privileges`, `sessions`, `activation_tokens`, `account_configs`

### 2.2 Groups and devices

| Table | Notes |
|-------|--------|
| `groups` | Was `sites`. UK `(account_id, code, status)`. Lifecycle `status` ACTIVE/ARCHIVED; `operational_status` ACTIVE/INACTIVE |
| `group_purges` | Tombstones after hard purge (JobRunr) |
| `industry_group_kinds` / `account_group_kinds` | Kind catalogs |
| `devices` | Under `group_id`. UK `(group_id, device_code, status)`. `archived_at`, `archived_with_group` |
| `device_type_io_templates` | Defaults per `device_type` |
| `device_io_mappings` | Per device: metric → `internal_key` → `ingest_column` (FK `device_id`) |
| `custom_field_defs` / `custom_field_values` | Extensible fields on entities |
| `bulk_jobs` | Async/sync bulk runs (`GROUP`, `DEVICE`, …) |

### 2.3 Integrations (metadata only)

| Table | Notes |
|-------|--------|
| `integrations` | Type `CUSTOM_REST` \| `PCB_ODAMS`; `push_status` ACTIVE/HALTED; lifecycle; `push_mode`; `config` jsonb |
| `integration_bindings` | `group_code` + optional `device_code` |
| `integration_param_maps` | `internal_key` → third-party parameter |
| `integration_secrets` | AES-GCM ciphertext; Channel may return secrets to ingest S2S only |

PlantPulse does **not** push telemetry. Ingest runs connectors and owns any delivery ledger.

### 2.4 Removed / unused

Legacy Delight module tables (`modules`, `field_definitions`, `module_data`, `unique_field_values`) are dropped by Liquibase `20260419-drop-unused-module-tables`.

```mermaid
erDiagram
  organizations ||--o{ accounts : has
  products ||--o{ accounts : product
  accounts ||--o{ memberships : has
  accounts ||--o{ groups : has
  accounts ||--o{ roles : has
  users ||--o{ memberships : member
  roles ||--o{ memberships : role
  memberships ||--o{ membership_groups : SELECTED
  groups ||--o{ membership_groups : group
  groups ||--o{ devices : has
  devices ||--o{ device_io_mappings : maps
  accounts ||--o{ integrations : has
  integrations ||--o{ integration_bindings : binds
```

---

## 3. Roles and privileges

| Role | Group scope | Capabilities |
|------|-------------|--------------|
| `ACCOUNT_ADMIN` | `ALL_GROUPS` | Full account: groups, members, devices, integrations, settings |
| `ADMIN` | `SELECTED` | Manage assigned groups; invite USER; devices; measurements read/export |
| `USER` | `SELECTED` | View groups/devices; `measurement.read` |

Privilege **codes** still use the `site.*` prefix (Casbin resource `site`); APIs and tables use **groups**:

| Code | ACCOUNT_ADMIN | ADMIN | USER |
|------|:-------------:|:-----:|:----:|
| `account.settings` | Y | | |
| `member.invite` / `member.manage` | Y | limited | |
| `site.create` | Y | | |
| `site.update` / `site.view` | Y | Y* | view* |
| `site.status` / `site.archive` | Y | Y* | |
| `device.provision` / `device.view` | Y | Y* | view* |
| `measurement.read` / `measurement.export` | Y | Y* | read* |
| `integration.manage` / `integration.view` | Y | Y* | |

\*Assigned groups only when scope is `SELECTED`.

Signup creator → `ACCOUNT_ADMIN` + `ALL_GROUPS`. Invite ADMIN/USER requires `groupIds` (400 if missing).

Session exposes `groupScope`: `{ "mode": "ALL_GROUPS" }` or `{ "mode": "SELECTED", "groupIds": [...], "groupCodes": [...] }`.

---

## 4. Auth

| Artifact | Detail |
|----------|--------|
| User JWT | HS256; `security.jwt.secret`; claims include userId, accountId, role |
| Cookie | `hrsession` = JWT when Authorization header absent |
| Tenant | Host subdomain → account (`{domain}.localhost` in dev) via `TenantFilter` |
| Channel JWT | HS256; `channel.auth.keys[v1\|v2]`; browser never sees it |
| Filter order | TenantFilter → ChannelAuthFilter (`/channel/**` → `ROLE_CHANNEL`) → JwtAuthenticationFilter |

Channel authorize: membership active → Casbin privilege → if `groupId`/`groupCode` present, `hasGroupAccess`. Fail closed.

Dev Channel JWT: `python3 create_channel_jwt.py [accountId] [userId] [v1]`.

---

## 5. Bundles (verticals)

Classpath YAML under `src/main/resources/bundles/`:

| File | Role |
|------|------|
| `_meta.yml` | Dictionary / validation schema |
| `_base.yml` | Shared defaults + neutral Group/Device terms |
| `plant-monitoring.yml` | Pilot STP/WTP (`PLANT_MONITORING`) — UX may say “Site” |
| `fleet.yml` | `FLEET` |
| `cold-chain.yml` | Third vertical via YAML only (`COLD_CHAIN`) |

- Signup requires `bundleType` (enabled bundle `code`).
- `GET /accounts/bundles`, `/accounts/bundles/{code}` (public); `GET /accounts/bundle` (tenant); `GET /channel/accounts/{accountId}/bundle` (S2S).
- `BundleRegistry` merges `_base` + vertical; `BundleValidator` checks refs; capabilities in `CapabilityRegistry`.

New vertical = new YAML when capability/metric refs already exist — no PlantPulse schema fork.

---

## 6. Group and device lifecycle

### Groups

| Action | Behaviour |
|--------|-----------|
| Operational status | `POST .../groups/{id}/status` `{status: ACTIVE\|INACTIVE}` — devices untouched; archived group → error |
| Archive | Group → ARCHIVED; ACTIVE devices under it → ARCHIVED with `archived_with_group=true` |
| Restore | Group → ACTIVE; only devices with `archived_with_group=true` restored |
| Purge | JobRunr `group-purge` on **worker** JVM; retention `plantpulse.archive.retention-days` (30); deletes mappings, custom fields, devices, membership_groups, integration_bindings by code, group; writes `group_purges` |
| List | Default ACTIVE; `?status=ARCHIVED\|ALL`; paged `GET /accounts/groups/page` |

### Devices

| Action | Behaviour |
|--------|-----------|
| Create | `POST /accounts/groups/{groupId}/devices`; rejects ARCHIVED group; UK `(group_id, device_code, status)` |
| Archive | Device alone; `archived_with_group=false` |
| Restore | If parent group ARCHIVED, restores group first (cascade); response may include `parentGroupRestored`, `affectedDeviceCount` |
| Console | Flat create/edit (no wizard); paged `GET /accounts/devices/page`; bulk `entityType=DEVICE` |

### Bulk actions

One `bulk_jobs` table, `POST /accounts/bulk-jobs`, JobRunr `bulk_action` on worker. ≤ `plantpulse.bulk.sync-threshold` (5) ids → sync 200; else async 202 + poll `GET /accounts/bulk-jobs/{id}`.

Shipped handlers: `GROUP` (`STATUS`, `ARCHIVE`, `MODIFY`), `DEVICE` (`ARCHIVE`, `MODIFY`). Add a `BulkActionHandler` bean + frontend `BulkActionConfig[]` — no new endpoints.

---

## 7. Integrations

Configure in PlantPulse; execute in telemetry-ingest after accepted ingest. Failed push must not roll back ingest. PCB/ODAMS crypto stays in the ingest connector, not PlantPulse.

People APIs: CRUD, secrets, halt, resume, archive under `/accounts/integrations/**`.  
Channel: `GET /channel/accounts/integrations` (+ by id, secrets for S2S).

Bindings use `group_code` (and optional `device_code`). Param maps source = measurement `internal_key` from device IO maps.

External PCB references (not product design): [specs/odams/](./specs/odams/) (ODAMS API + user manual PDFs).

---

## 8. API surface (Phase A)

People paths also aliased under `/api/accounts/**`. Channel paths under `/channel/**` (same controllers often dual-mapped where noted).

### Auth / IAM

| Method | Path |
|--------|------|
| POST | `/accounts/signup` (`bundleType` required). After the PlantPulse account is saved, PlantPulse synchronously `POST`s ingest `/internal/accounts` with the `Long` `accountId`. Signup fails if ingest does not accept the account. |
| POST | `/accounts/activate?token=` |
| POST | `/accounts/signin` |
| GET/POST | `/accounts/session` |
| GET/PATCH | `/accounts/members`; POST invite |
| GET/POST/PATCH/DELETE | `/accounts/roles/**`; PUT privileges; GET `/accounts/privileges` |
| GET | `/accounts/bundles`, `/accounts/bundles/{code}`, `/accounts/bundle` |

### Groups / devices / bulk / custom fields

| Method | Path |
|--------|------|
| POST/GET/PATCH | `/accounts/groups`, `/accounts/groups/page`, `/accounts/groups/{idOrCode}` |
| POST | `/accounts/groups/{id}/status`, `/archive`, `/restore` |
| GET | `/accounts/groups/purges` (Channel also) |
| POST | `/accounts/groups/{groupId}/devices` |
| GET/PATCH | `/accounts/devices`, `/accounts/devices/page`, `/accounts/devices/{idOrCode}` |
| POST | `/accounts/devices/{id}/archive`, `/restore` |
| GET/PUT | `/accounts/devices/{id}/io-mappings`; GET `device-types/{type}/io-templates` |
| POST/GET | `/accounts/bulk-jobs`, `/accounts/bulk-jobs/{id}` |
| | Custom field defs/values under accounts APIs |

### Integrations

| Method | Path |
|--------|------|
| GET/POST/PATCH | `/accounts/integrations`, `/{id}` |
| PUT | `/accounts/integrations/{id}/secrets` |
| POST | `/{id}/halt`, `/resume`, `/archive` |

### Channel (S2S)

| Method | Path |
|--------|------|
| POST/GET | `/channel/accounts/session` |
| POST | `/channel/accounts/authorize/check` (`groupId` / `groupCode` optional) |
| GET | `/channel/accounts/info`, groups, devices, io-mappings, templates, integrations, bundle |

### Telemetry ingest provisioning (S2S)

| Method | Path |
|--------|------|
| POST | ingest `/internal/accounts` — PlantPulse only. Body `accountId` (`Long`), `domain`, `status`, `plan`, `bundleType`. Auth `Authorization: Bearer ${PLANTPULSE_INGEST_S2S_TOKEN}`. Idempotent upsert. Local default base URL `MESSAGE_SERVICE_URL=http://127.0.0.1:3001`. |

OpenAPI: `/swagger-ui.html`, `/v3/api-docs`.

Common errors: `error.unauthorized`, `error.authorization`, `error.site.*` (privilege/resource naming), `error.bulk.*`, `error.activation.token.invalid`.

---

## 9. Runtime ops

| Component | Role |
|-----------|------|
| API `bootRun` | :3000 — enqueues JobRunr only (`JOBRUNR_BACKGROUND_JOB_SERVER_ENABLED=false`) |
| Worker `bootRunWorker` | :8081, dashboard :8000 — BackgroundJobServer; group purge + bulk |
| Redis DB 1 | Casbin policy cache |
| Redis DB 2 | App cache / rate limit |
| Redis DB 3 | JobRunr |
| Kafka | Off by default |

App cache covers identity/config/product/Casbin-related data via versioned keys; groups/devices are not Redis-cached as entity graphs.

Demo seed: domain `acmeplant`, `owner@acmeplant.test` / `P@ssw0rd123` (Liquibase `20260329-seed-demo-account`).

---

## 10. Extensibility

Stable core: Account → Group → Device → IO maps; three roles; Channel; bundles.

Extend by:

1. New **bundle YAML** (terms, deviceTypes, metrics, features).  
2. New **device_type** + IO templates (and ingest **signal profile** in telemetry-ingest).  
3. New **BulkActionHandler** + console bulk config.  
4. New **integration type** (PlantPulse metadata + ingest connector).

Non-goals: shared DB across services; arbitrary remote Modbus writes; per-vertical product forks.

Pilot profile: UV500 + TRB142 under plant-monitoring; MQTT topic shape uses tenant/site(group)/gateway ids on the ingest side.

---

## 11. Implementation status

| Area | Status |
|------|--------|
| Postgres + Liquibase (no TiDB) | Done |
| PLANTPULSE roles / privileges / Casbin | Done |
| Groups rename, archive/purge, operational status, page API | Done |
| Devices + IO maps + archive/restore cascade + page + DEVICE bulk | Done |
| Bundles + Channel bundle | Done |
| Integrations metadata + halt/resume + Channel | Done |
| Bulk framework (GROUP + DEVICE) | Done |
| Kafka off; `/test/**` hardened | Done |
| Vite console `frontend/` | Present — uses live PlantPulse APIs; measurements need ingest |
| plantpulse-telemetry-ingest | Sibling repo / separate delivery |

---

## 12. Phase B (later)

Full product console polish and production cookie hardening; measurement explorer wired to ingest `/v1` with the same user JWT. PCB push ledger and connectors live in ingest, not PlantPulse.

API requirements for that measurement explorer — PlantPulse parent calls, ingest `/v1` query contracts, Postgres `Long` ids, `hrsession` cookie passing, and CORS when the console origin differs from either API — are in [specs/telemetry-ingest-ui-api-requirements.md](./specs/telemetry-ingest-ui-api-requirements.md).
