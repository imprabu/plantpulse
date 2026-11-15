# LLD: MessageService

| Field | Value |
|-------|-------|
| Status | Draft — multi-device platform alignment |
| Parent HLD | [HLD-MESSAGE-SERVICE.md](./HLD-MESSAGE-SERVICE.md) |
| Origin | Evolve `delight-telemetry-poc` → MessageService |
| Tech | Java 21, Spring Boot, PostgreSQL, Timescale, MQTT, Flyway, PKI |
| Sibling | [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md) |
| Extensibility | [EXTENSIBILITY.md](./EXTENSIBILITY.md) |

---

## 1. Goals

1. **Generic device registry** (not gateway/analyser-only forever)  
2. **SignalProfile**-driven decode/normalize  
3. MQTT + REST ingest against account/site/device  
4. `/v1` user APIs for PlantPulse UI (direct; not Channel)  
5. Channel S2S for session/authorize/sites before human queries  
6. Pilot: ship `uv500-v1` + TRB142/UV500 as first types  
7. **Reporting** — ad-hoc + scheduled measurement reports (operator artifacts)  
8. **Integrations push** — after ACCEPTED ingest, push to Custom REST / PCB ODAMS when PlantPulse integration is ACTIVE (Halt skips push)  

Does not own: PlantPulse IAM/UI, Kafka to PlantPulse, **integration metadata SoT** (PlantPulse). ODAMS crypto runs in MS connector using PlantPulse-stored secrets.

---

## 2. From POC → platform model

### Keep from POC

Ingest pipeline, Timescale hypertables, mTLS cert issue, IAM session filter pattern, UV500 decoder as **first profile implementation**.

### Align to extensibility

| POC concept | Platform concept |
|-------------|------------------|
| `gateways` / `analysers` tables | Unified `devices` (+ `device_type`, optional `parent_device_id`) |
| `gateway_analyser_maps` | `device_profile_bindings` (device_id, profile_version, profile_json, status) |
| `Uv500Decoder` only | `SignalDecoder` registry keyed by `profileVersion` |
| Topic `.../gateways/...` | Canonical `.../devices/...`; gateway path = pilot alias |
| Hardcoded COD list in UI | Metric catalog from bound profile |

Migration path: introduce `devices` view/table; map existing gateway/analyser rows; keep UV500 pilot green while generalizing.

---

## 3. Packages

```text
com.plantpulse.message
  web/          RegistryController, MeasurementQueryController, IngestController, ReportController
  registry/     DeviceRegistryService, SiteProjectionService
  ingest/       TelemetryIngestService, TelemetryTopic, TimeseriesStore
  profile/      SignalProfileRegistry, Uv500Decoder (pilot), HostMetricsDecoder (later)
  report/       ReportDefinitionService, ReportRunService, ReportScheduler, ReportRenderer
                CsvReportRenderer, JsonReportRenderer, PdfReportRenderer (pilot: CSV+JSON first)
  mqtt/         TelemetryMqttSubscriber, PemSsl
  iam/          PlantPulseClient, PlantPulseSession
  security/     UserSessionFilter, DeviceAuthFilter
  domain/       SiteProjection, Device, DeviceCredential, DeviceProfileBinding,
                ReportDefinition, ReportRun, ReportArtifact
  pki/          ClientCertificateService
  config/
```

---

## 4. Domain model

```text
SiteProjection (account_id, site_code)     ◄── Channel GET from PlantPulse
Device
  id, site_id, device_code, device_type, model, serial, status
  parent_device_id?                        # e.g. UV500 under TRB142
DeviceCredential (device_id, fingerprint, cn, validity, status)
DeviceProfileBinding (device_id, profile_version, profile_json, status)
```

### DeviceType (enum / catalog)

`GATEWAY` | `SERVER` | `HARNESS` | `MEDICAL_ANALYSER` | `ANALYSER` | `CUSTOM`

Pilot: TRB142 = `GATEWAY`, UV500 = `ANALYSER` (child of gateway).

### SignalProfile

Versioned JSON on classpath or DB, e.g. `uv500-v1-profile.json`:

- `version`, transport hints, parameter list (`name`, `unit`, `index`)  
- Decoder implementation registered for that version  

Examples later: `host-metrics-v1`, `harness-run-v1`, `medical-analyser-v1`.

---

## 5. Database (Postgres + Timescale)

**DB:** `message_telemetry` — never shared with PlantPulse.

### Target registry

| Table | Notes |
|-------|-------|
| `sites` | Projection; UNIQUE(account_id, code) |
| `devices` | Typed devices; UNIQUE(site_id, device_code); optional parent_device_id |
| `device_credentials` | Fingerprints / CN / status |
| `device_profile_bindings` | Active profile per device; profile JSON snapshot |

### Timeseries (evolve POC hypertables)

| Table | Notes |
|-------|-------|
| `ingest_dedup` | (tenant_id, message_id) |
| `telemetry_raw` | time, tenant_id, site_id, device_id, message_id, profile_version, payload |
| `measurements` | time, tenant_id, site_id, device_id, parameter, value, unit, quality, message_id, profile_version |
| `ingest_events` | outcome/reason audit |
| continuous aggregates | 1min / 1hour |

Index: `(tenant_id, site_id, device_id, parameter, time DESC)`.

**Pilot compatibility:** until migrated, POC `gateways`/`analysers` may remain with a mapping layer; LLD target is `devices`.

---

## 6. Device authentication

### MQTT / mTLS

1. Issue cert per device (CN = device_code)  
2. Store fingerprint; device ACTIVE  
3. Each message: credential valid + topic account/site/device match registry  

### REST fallback

`POST /v1/ingest/telemetry` with client cert or `Authorization: Device <token>` → same ingest service.

Never store private keys after one-time issue; never send keys to PlantPulse.

---

## 7. Ingest pipeline

```text
MQTT | REST
  → Authn device
  → Parse topic (devices path; gateway alias OK)
  → Registry match + account active (Channel)
  → Dedupe (tenant_id, message_id)
  → Load DeviceProfileBinding → SignalDecoder[profileVersion]
  → Write telemetry_raw + measurements
  → ingest_events ACCEPTED | REJECTED | QUARANTINED
  → if ACCEPTED: IntegrationDispatchService (async; see [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md))
```

### Topic (canonical)

```text
v1/tenants/{accountId}/sites/{siteCode}/devices/{deviceCode}/telemetry
```

### Payload (profile-agnostic envelope)

`messageId`, `observedAt`, `sequence`, `profileVersion`, optional connectivity, `measurements` (object or array per profile).

### Pilot decoder

`Uv500Decoder` + `uv500-v1` (Modbus RO semantics on device side; cloud is read-only consumer).

---

## 8. Human `/v1` APIs (UI direct)

Common auth: Bearer user JWT or session cookie → PlantPulse Channel session → attach accountId, siteScope → authorize privilege + site → SQL constrained by account + allowed sites.

| Area | Examples | Privilege |
|------|----------|-----------|
| Sites projection ensure | GET/POST `/v1/sites` | via Channel site existence |
| Devices | CRUD `/v1/sites/{id}/devices`, bind profile, credentials, revoke | `device.provision` / `device.view` |
| Measurements | `/v1/measurements`, `/latest`, `/rollup` | `measurement.read` |
| Status | `/v1/status/last-seen` | `measurement.read` |
| Reports | `/v1/reports/**` (definitions, runs, download) | `measurement.export` |
| Ingest (device) | `/v1/ingest/telemetry` | device auth only |

Metric filter UI uses **parameters from profile catalog** for the selected device, not a hardcoded STP list. Report columns also come from the bound profile catalog (plus rollup period).

---

## 9. PlantPulse coupling

| Direction | Contract |
|-----------|----------|
| UI → MessageService | `/v1` + same user JWT/cookie |
| MessageService → PlantPulse | Channel: session, authorize/check, info, sites |
| Kafka | **Not used** |

Local `sites` = cache/projection from Channel GET.

---

## 10. Implementation slices

1. Rename POC → MessageService; `plantpulse.*` client config  
2. Introduce `devices` model (migrate/alias gateways+analysers)  
3. `SignalProfileRegistry` + keep Uv500 as first decoder  
4. Canonical devices topic + gateway alias  
5. REST ingest fallback  
6. Channel authorize + siteScope on all human `/v1`  
7. OpenAPI for console (profile-aware measurement filters)  
8. **Reporting MVP:** definitions + ad-hoc run + CSV/JSON artifact + download  
9. **Reporting schedule:** cron schedules + worker  
10. **Integrations:** see [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md) slices I3–I5  
11. Later: `host-metrics-v1` / harness profiles; PDF renderer  

---

## 11. Test focus

| Case | Expect |
|------|--------|
| Unknown cert | REJECTED |
| Wrong account/site/device in topic | reject |
| Duplicate messageId | idempotent |
| UV500 pilot decode | measurements rows |
| Unknown profileVersion | QUARANTINED / reject per policy |
| User siteScope | cannot read other site |
| REST ingest | same shape as MQTT |
| Report run without `measurement.export` | 403 |
| Report site outside siteScope | rejected / empty constrained |
| Ad-hoc CSV run | artifact COMPLETED + downloadable |
| Duplicate schedule tick | single run (idempotent) |

---

## 12. Related

- [HLD-MESSAGE-SERVICE.md](./HLD-MESSAGE-SERVICE.md)  
- [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md) / [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md)  
- [EXTENSIBILITY.md](./EXTENSIBILITY.md)  
- [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md)  

---

## 13. Reporting mechanism

### 13.1 Goals

1. Let operators **export** and **schedule** measurement reports for sites in their `siteScope`.  
2. Keep report columns **profile-aware** (from SignalProfile metric catalog), not hardcoded COD lists.  
3. Produce **immutable artifacts** (CSV/JSON first; PDF later) with audit of who ran/approved.  
4. Keep regulatory **live upload** on the **Integrations** path ([LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md) / ODAMS), not inside report downloads.  
5. Optional: export artifacts for human audit; do not replace ODAMS live push.

### 13.2 Scope boundaries

| Reports (this section) | Integrations (live push) |
|------------------------|--------------------------|
| Ad-hoc / scheduled CSV·JSON·PDF for operators | CUSTOM_REST + PCB_ODAMS on/after ingest |
| Privilege `measurement.export` | Privilege `integration.manage` (config in PlantPulse) |
| Human download + approve workflows | Halt/Resume; 15-min ODAMS aggregation |
| No CPCB wire crypto required | ODAMS RSA/AES in MessageService connector |

```text
UI (privilege measurement.export)
  → MessageService /v1/reports/**
       → query Timescale measurements (account + siteScope)
       → render artifact → object store / DB blob
```

### 13.3 Domain model

```text
ReportDefinition
  id UUID
  account_id
  name, description
  site_codes[] | ALL_IN_SCOPE          # constrained at run time by caller siteScope
  device_codes[] | ALL_AT_SITES        # optional filter
  profile_versions[]                   # e.g. ["uv500-v1"]; empty = all bound
  parameters[]                         # empty = all catalog params for selected profiles
  window: ROLLING (e.g. last 24h) | CALENDAR (daily/weekly/monthly) | FIXED (explicit from/to)
  granularity: RAW | 1min | 1hour      # prefer continuous aggregates when not RAW
  format: CSV | JSON | PDF             # MVP: CSV, JSON
  timezone                             # for calendar windows / filenames
  schedule_cron?                       # null = ad-hoc only
  schedule_enabled bool
  created_by_user_id, created_at, updated_at
  status: ACTIVE | ARCHIVED

ReportRun
  id UUID
  definition_id (nullable for one-shot ad-hoc)
  account_id
  requested_by_user_id
  trigger: ADHOC | SCHEDULED | REPLAY
  window_from, window_to (resolved absolute UTC)
  site_codes_resolved[], device_ids_resolved[]
  format, profile_versions[], parameters[]
  status: QUEUED | RUNNING | COMPLETED | FAILED | CANCELLED
  row_count, error_message?
  created_at, started_at, completed_at

ReportArtifact
  id UUID
  run_id UNIQUE
  content_type, byte_size, checksum_sha256
  storage_uri                          # s3://… or file://… local
  filename                             # e.g. acme_PLANT-01_uv500-v1_2026-10-13.csv
  created_at
```

Artifacts are **immutable**. Re-run creates a new `ReportRun` + artifact; never overwrite.

### 13.4 Persistence (same DB `message_telemetry`)

| Table | Notes |
|-------|-------|
| `report_definitions` | Account-scoped; JSONB for filters / schedule |
| `report_runs` | Lifecycle + resolved window; INDEX (account_id, created_at DESC) |
| `report_artifacts` | 1:1 with completed run; store URI + checksum |

Optional: `report_run_events` append-only audit (QUEUED→…→PCB_READY).

Object bytes: local disk (dev) or S3-compatible bucket (staging/prod). DB stores metadata only for large files.

### 13.5 Authz

Every `/v1/reports/**` call:

1. User JWT/cookie → PlantPulse Channel session  
2. Privilege **`measurement.export`** (Account Admin / Admin on assigned sites; User has read-only — **no export** per PlantPulse privilege matrix unless product later grants it)  
3. Resolve effective sites = intersection(definition sites, caller `siteScope`)  
4. If intersection empty → `403` / `error.authorization`  

Approve / mark PCB-ready: same privilege + optional stricter privilege later (`report.approve` if seeded); for MVP reuse `measurement.export` for Account Admin / Admin only.

### 13.6 APIs

| Method | Path | Notes |
|--------|------|-------|
| GET | `/v1/reports/definitions` | List ACTIVE for account |
| POST | `/v1/reports/definitions` | Create (Admin+) |
| GET | `/v1/reports/definitions/{id}` | |
| PATCH | `/v1/reports/definitions/{id}` | Update schedule/filters |
| POST | `/v1/reports/definitions/{id}/archive` | Soft archive |
| POST | `/v1/reports/runs` | Ad-hoc: inline filters **or** `definitionId` + optional window override |
| GET | `/v1/reports/runs` | Filter by status, site, from/to |
| GET | `/v1/reports/runs/{id}` | Status + metadata |
| GET | `/v1/reports/runs/{id}/artifact` | Download (stream); requires COMPLETED+ |
| POST | `/v1/reports/runs/{id}/cancel` | QUEUED/RUNNING only |

Live CPCB upload is **not** these endpoints — configure `PCB_ODAMS` integration in PlantPulse ([LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md)).

**Ad-hoc create body (example):**

```json
{
  "siteCodes": ["PLANT-01"],
  "deviceCodes": ["TRB142-01"],
  "profileVersions": ["uv500-v1"],
  "parameters": ["COD", "BOD", "pH"],
  "windowFrom": "2026-10-13T00:00:00Z",
  "windowTo": "2026-10-14T00:00:00Z",
  "granularity": "1hour",
  "format": "CSV",
  "pcbHandoff": false
}
```

### 13.7 Generation pipeline

```text
POST /v1/reports/runs
  → authorize measurement.export + siteScope
  → insert ReportRun QUEUED
  → enqueue ReportGenerationWorker (JobRunr / queue — separate from PlantPulse JobRunr Redis DB)
       → RUNNING
       → resolve devices from registry
       → query measurements / continuous aggregate
            WHERE account_id AND site_id IN scope
              AND time ∈ [from, to)
              AND parameter IN (…)
       → ReportRenderer[format] → bytes + checksum
       → store artifact → COMPLETED (or FAILED)
```

**Scheduled path:** `ReportScheduler` (cron tick) loads `schedule_enabled` definitions, computes calendar window in definition timezone, enqueues run with `trigger=SCHEDULED`. Deduplicate with unique key `(definition_id, window_from, window_to)`.

**Renderer rules:**

- CSV header from profile catalog labels + units  
- One row per (time, site_code, device_code, parameter) or wide pivot by parameter — configurable; MVP = long format  
- Include `profile_version`, `quality` flags when present  
- Empty result set → COMPLETED with `row_count=0` (still downloadable empty file)  

### 13.8 Regulatory live push

Use **Integrations** (`PCB_ODAMS`), not report approve flows. See [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md).

### 13.9 Runtime notes

- Prefer continuous aggregates for `1min` / `1hour` granularity (cost + speed).  
- Cap max window (e.g. 93 days) and max rows; reject oversized ad-hoc with `400`.  
- Worker process can share MessageService jar with a `REPORT_WORKER` role (same pattern as PlantPulse API/worker split).  
- Retention: artifact lifecycle policy (e.g. 90 days) independent of raw telemetry retention.

### 13.10 Pilot acceptance

| Slice | Done when |
|-------|-----------|
| R1 Ad-hoc CSV | Admin exports last 24h UV500 params for one site; download works |
| R2 Definition + schedule | Daily cron creates run; idempotent |
| R3 Authz | USER without export cannot create runs; SELECTED Admin cannot export other sites |
