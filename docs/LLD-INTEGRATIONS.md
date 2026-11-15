# LLD: Outbound integrations

| Field | Value |
|-------|-------|
| Status | Draft |
| Parent HLD | [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md) |
| PlantPulse | Metadata SoT, people APIs, Channel read APIs, halt/resume |
| MessageService | Ingest hook, connectors, delivery ledger, PCB crypto |
| Specs | [ODAMS API](./specs/odams/ODAMS_API_Document.pdf), [ODAMS User Manual](./specs/odams/ODAMS_User_Manual.pdf) |

---

## 1. Goals

1. Persist per-account **integration metadata** in PlantPulse.  
2. On MessageService **telemetry accept**, resolve integrations and **push** when `pushStatus=ACTIVE`.  
3. Ship two connectors first: **`CUSTOM_REST`**, **`PCB_ODAMS`**.  
4. Support **Halt** and **Resume** without deleting configuration.  
5. Keep ingest durable if outbound fails.

---

## 2. Package / module layout

### PlantPulse (`com.plantpulse.account`)

```text
controller/     IntegrationController          # /accounts/integrations/**
controller/     ChannelIntegrationController   # /channel/accounts/integrations/**
model/          Integration, IntegrationSecret, IntegrationBinding, IntegrationParamMap
service/        IntegrationService, IntegrationSecretCrypto
dto/            CreateIntegrationRequest, IntegrationResponse, HaltResume…
```

### MessageService (`com.plantpulse.message`)

```text
integration/
  IntegrationCacheService          # Channel fetch + TTL cache
  IntegrationDispatchService       # after ingest ACCEPTED
  IntegrationQueueWorker           # async push + retry
  connector/
    IntegrationConnector           # interface
    CustomRestConnector
    PcbOdamsConnector              # RSA signature + AES body per ODAMS
  OdamsAggregateBuffer             # 15-min IST slots for PCB
domain/  IntegrationDeliveryAttempt
```

---

## 3. PlantPulse domain model

```text
Integration
  id UUID PK
  account_id
  name
  type: CUSTOM_REST | PCB_ODAMS
  push_status: ACTIVE | HALTED          # Halt/Resume toggles this
  lifecycle: ACTIVE | ARCHIVED
  push_mode: ON_EVERY_ACCEPTED | INTERVAL | PCB_15MIN
  interval_seconds?                     # when INTERVAL
  config JSONB                          # type-specific non-secret fields
  created_by_user_id, created_at, updated_at
  halted_at?, halted_by_user_id?
  resumed_at?, resumed_by_user_id?
  last_push_status_summary?             # optional mirror from MS (async)

IntegrationBinding
  integration_id
  site_code                             # PlantPulse sites.code
  device_code?                          # null = all devices at site
  UNIQUE(integration_id, site_code, device_code)

IntegrationParamMap
  integration_id
  source_parameter                      # e.g. COD from uv500-v1 catalog
  source_profile_version?               # optional pin
  target_parameter                      # e.g. "cod" for ODAMS
  target_unit                           # e.g. "mg/L"
  flag_default: U                       # ODAMS flag default
  enabled bool

IntegrationSecret
  integration_id
  key_name                              # e.g. bearer_token, odams_token_id, odams_rsa_public_pem
  ciphertext                            # AES-GCM with app master key
  key_version
  updated_at
```

### Type-specific `config` (non-secret)

**CUSTOM_REST**

```json
{
  "url": "https://partner.example/hooks/telemetry",
  "method": "POST",
  "authType": "BEARER" | "API_KEY" | "BASIC" | "NONE",
  "apiKeyHeader": "X-Api-Key",
  "headers": { "X-Source": "plantpulse" },
  "bodyTemplate": "MEASUREMENTS_JSON_V1",
  "timeoutMs": 5000,
  "retryMax": 5
}
```

**PCB_ODAMS**

```json
{
  "endpoint": "https://cems.cpcb.gov.in/v1.0/industry/data",
  "stationId": "<from CPCB email>",
  "iotDeviceId": "<X-Device-Id / device id>",
  "timezone": "Asia/Kolkata",
  "latitude": 28.61,
  "longitude": 77.23,
  "includeDiagParams": false
}
```

Secrets for PCB: `odams_token_id`, `odams_rsa_public_pem` (Industry Key / public key from CPCB Key Generation).  
Secrets for Custom REST: `bearer_token` / `api_key` / `basic_password` as needed.

### Privileges

| Code | ACCOUNT_ADMIN | ADMIN | USER |
|------|:-------------:|:-----:|:----:|
| `integration.manage` | Y | Y* (assigned sites) | |
| `integration.view` | Y | Y* | |

\*Optional Phase-B tighten: only Account Admin manages PCB credentials.

Seed via Liquibase + assign on PLANTPULSE role init (same pattern as `measurement.export`).

---

## 4. PlantPulse APIs

### People (`/accounts/integrations`)

| Method | Path | Notes |
|--------|------|-------|
| GET | `/accounts/integrations` | List (secrets masked) |
| POST | `/accounts/integrations` | Create CUSTOM_REST or PCB_ODAMS |
| GET | `/accounts/integrations/{id}` | Detail; secrets masked (`****`) |
| PATCH | `/accounts/integrations/{id}` | Update name/config/mappings/bindings |
| PUT | `/accounts/integrations/{id}/secrets` | Rotate secrets (write-only) |
| POST | `/accounts/integrations/{id}/halt` | `push_status=HALTED` |
| POST | `/accounts/integrations/{id}/resume` | `push_status=ACTIVE` |
| POST | `/accounts/integrations/{id}/archive` | lifecycle ARCHIVED |
| POST | `/accounts/integrations/{id}/test` | Optional: ask MS to dry-run (Phase 2) |

**Halt body (optional):** `{ "reason": "Maintenance window" }` — stored in audit log.

Auth: user JWT + `integration.manage`. Bindings must reference sites in caller `siteScope`.

### Channel (S2S for MessageService)

| Method | Path | Notes |
|--------|------|-------|
| GET | `/channel/accounts/integrations` | Query: `accountId` required; optional `siteCode`, `deviceCode`, `pushStatus=ACTIVE` |
| GET | `/channel/accounts/integrations/{id}` | Full config **including decrypted secrets** |

Response omits ARCHIVED. HALTED rows returned when MS asks without `pushStatus` filter (for cache coherence); dispatch skips HALTED.

Require Channel JWT + account active.

---

## 5. MessageService ingest hook

```text
TelemetryIngestService.accept(...)
  → dedupe, decode, write raw+measurements, ingest_events ACCEPTED
  → IntegrationDispatchService.onAccepted(envelope)   # non-blocking enqueue
       → resolve integrations from cache (accountId, siteCode, deviceCode)
       → for each where push_status==ACTIVE && lifecycle==ACTIVE:
            CUSTOM_REST + ON_EVERY_ACCEPTED → enqueue push job
            CUSTOM_REST + INTERVAL → buffer / tick
            PCB_ODAMS → OdamsAggregateBuffer.add(sample)
```

**Never** throw from dispatch back into ingest transaction after ACCEPTED.

### Cache

- Key: `integrations:{accountId}`  
- TTL: 30–60s (halt takes effect within one TTL; halt API may also bump `config_version` for early refresh)  
- On Channel failure: keep last-known; do **not** invent ACTIVE; if never loaded, skip push and metric `integration_cache_miss`

---

## 6. Connectors

### 6.1 Interface

```text
IntegrationConnector
  type(): IntegrationType
  push(ctx: PushContext): PushResult
```

`PushContext`: accountId, siteCode, deviceCode, measurements[], observedAt, messageId, integration snapshot (config+secrets), correlationId.

### 6.2 Custom REST

1. Build JSON body (`MEASUREMENTS_JSON_V1`):

```json
{
  "accountId": 1,
  "siteCode": "PLANT-01",
  "deviceCode": "TRB142-01",
  "messageId": "…",
  "observedAt": "2026-10-14T12:00:00Z",
  "profileVersion": "uv500-v1",
  "measurements": [
    { "parameter": "COD", "targetParameter": "cod", "value": 42.1, "unit": "mg/L" }
  ]
}
```

2. Apply auth headers from secrets.  
3. HTTP call; map 2xx → SUCCESS; 429/5xx → RETRYABLE; 4xx → FAILED (no retry unless configured).  

### 6.3 PCB ODAMS (`PcbOdamsConnector`)

Implements [ODAMS API Document](./specs/odams/ODAMS_API_Document.pdf) v1.6:

**A. Aggregate (before push)** — `OdamsAggregateBuffer`

- Bucket key: `(integrationId, stationId, iotDeviceId, slotStartIst)`  
- Slot = floor to 15 minutes in `Asia/Kolkata`  
- Accumulate parameter values → mean (or last) per mapped parameter for the slot  
- On slot close (or worker tick shortly after `:00/:15/:30/:45`): build plaintext JSON and call connector  
- Calibration mode (`flag=C` or `Z`): allow 30s cadence per ODAMS note  

**B. Plaintext JSON**

```json
{
  "data": [
    {
      "stationId": "<config.stationId>",
      "device_data": [
        {
          "deviceId": "<config.iotDeviceId>",
          "params": [
            {
              "parameter": "cod",
              "value": 120.5,
              "unit": "mg/L",
              "timestamp": 1726838400000,
              "flag": "U"
            }
          ]
        }
      ],
      "latitude": 28.61,
      "longitude": 77.23
    }
  ]
}
```

- `parameter` / `unit` from `IntegrationParamMap` (must be ODAMS annexure keys).  
- `timestamp`: epoch **ms**, IST-aligned slot start (ODAMS validation).  
- `flag`: from sample quality or map default (`U` normal).  

**C. Headers**

1. `message = tokenId + "$*" + now("yyyy-MM-dd HH:mm:ss.SSS")`  
2. RSA encrypt with industry **public key**, OAEP SHA-256  
3. Base64 → header `signature`  
4. Header `X-Device-Id` = `iotDeviceId`  

**D. Body**

1. AES key = SHA-256(tokenId) (256-bit)  
2. AES/ECB encrypt JSON (PKCS7 pad to 16)  
3. Base64 → raw HTTP body  

**E. Response handling**

| CPCB status | Meaning | Action |
|-------------|---------|--------|
| 1 | success | SUCCESS |
| 111 | not 15-min aligned | adjust slot logic; mark FAILED/retry next slot |
| 117 / 118 | age/future | FAILED (drop) |
| 109 / 113–116 / 122 | crypto/registration | FAILED; surface on integration health |
| 102 / 119–121 | mapping/station | FAILED; fix config |
| 5xx / timeout | | RETRYABLE |

---

## 7. Delivery ledger (MessageService DB `message_telemetry`)

| Table | Notes |
|-------|-------|
| `integration_delivery_attempts` | id, account_id, integration_id, trigger_ref (messageId or slot key), status QUEUED\|RUNNING\|SUCCESS\|FAILED\|RETRYING\|DEAD, attempt, http_status, remote_code, error, request_checksum, created_at, next_retry_at |
| `integration_odams_slots` | buffer state for open 15-min slots (or Redis) |

Immutable attempt rows for audit. Optional Channel callback later to update PlantPulse `last_push_status_summary`.

---

## 8. Halt / resume sequence

```text
Admin → POST /accounts/integrations/{id}/halt
  → PlantPulse: push_status=HALTED, audit, bump config_version
  → MessageService cache expires / refetch
  → Dispatch sees HALTED → no enqueue; open ODAMS slots freeze (do not push); optional flush policy = discard or hold until resume+backfill

Admin → POST /accounts/integrations/{id}/resume
  → push_status=ACTIVE
  → new accepted telemetry eligible again
  → backfill: v1 = no automatic CPCB backfill (7-day rule + complexity); custom REST optional replay API later
```

While HALTED, UI still shows integration and allows editing mappings; push icons show paused.

---

## 9. Mapping rules (pilot UV500 → ODAMS)

Example seed mapping for `uv500-v1`:

| Source parameter | ODAMS key | Unit key |
|------------------|-----------|----------|
| COD | `cod` | `mg/L` |
| BOD | `bod` | `mg/L` |
| TSS | `tss` | `mg/L` |
| pH | `ph` | `pH` |

Unmapped parameters are omitted from outbound payload (not an error).

---

## 10. Implementation slices

| # | Slice | Owner |
|---|-------|-------|
| I1 | Liquibase tables + `integration.manage` privilege + Account APIs (CRUD, halt/resume, secrets) | PlantPulse |
| I2 | Channel GET integrations (+ secrets) | PlantPulse |
| I3 | MS cache + dispatch enqueue after ACCEPTED | MessageService |
| I4 | CustomRestConnector + delivery ledger | MessageService |
| I5 | OdamsAggregateBuffer + PcbOdamsConnector (crypto) | MessageService |
| I6 | UI Integrations page (Phase B) | Next.js |
| I7 | Health summary mirror + test-push | Both |

---

## 11. Test focus

| Case | Expect |
|------|--------|
| No integration | ingest OK; zero outbound |
| ACTIVE custom REST | HTTP called with mapped JSON |
| HALTED | ingest OK; no HTTP |
| Resume | subsequent messages push again |
| PCB slot | one POST per 15-min IST slot with encrypted body + signature |
| PCB bad token | FAILED attempt; ingest still ACCEPTED |
| Site out of binding | connector not invoked |
| Secret not in browser GET | masked |
| Channel without JWT | 401 |

---

## 12. Related

- [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md)  
- [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md)  
- [LLD-MESSAGE-SERVICE.md](./LLD-MESSAGE-SERVICE.md)  
- [PROMPT-CUSTOM-UI.md](./PROMPT-CUSTOM-UI.md)  
