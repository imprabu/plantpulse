# HLD: Outbound integrations (PlantPulse + MessageService)

| Field | Value |
|-------|-------|
| Status | Draft |
| Purpose | Let each **account** push device measurements to **third parties** |
| First connectors | **Custom REST API**, **Pollution Control Board (CPCB OCEMS / ODAMS)** |
| Spec sources | [specs/odams/ODAMS_API_Document.pdf](./specs/odams/ODAMS_API_Document.pdf), [specs/odams/ODAMS_User_Manual.pdf](./specs/odams/ODAMS_User_Manual.pdf) |
| Metadata SoT | **PlantPulse** (`plantpulse_accounts`) |
| Push runtime | **MessageService** (on / after ingest) |
| Controls | **Halt / Resume** push without deleting config |
| LLD | [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md) |

---

## 1. Problem

Accounts need to forward live (or near-live) device data to:

1. **Their own APIs** (ERP, historian, partner webhook) — flexible JSON over HTTPS  
2. **Regulators** — first: **CPCB OCEMS** upload API (`https://cems.cpcb.gov.in/v1.0/industry/data`) per ODAMS docs  

PlantPulse already owns tenancy and sites. MessageService already owns ingest. Integrations must reuse that split: **configure in PlantPulse, execute in MessageService**.

---

## 2. Locked architecture

```text
Device → MQTT/REST → MessageService ingest (store always)
                         │
                         ├─ if matching Integration exists AND pushStatus=ACTIVE
                         │      → connector transforms + HTTPS push
                         │      → delivery ledger (success/fail/retry)
                         │
                         └─ if HALTED / none → skip push (local store unchanged)

UI / Admin
  → PlantPulse /accounts/integrations/**   (CRUD, halt, resume, secrets)
  → MessageService reads config via Channel S2S (never browser→Channel)
```

```mermaid
sequenceDiagram
  participant Dev as Device
  participant MS as MessageService
  participant PP as PlantPulse
  participant TP as ThirdParty_or_CPCB
  Dev->>MS: telemetry
  MS->>MS: persist raw+measurements
  MS->>PP: Channel GET integrations (cached)
  alt pushStatus ACTIVE
    MS->>TP: connector push
    MS->>MS: write delivery attempt
  else HALTED or missing
    MS-->>MS: skip outbound
  end
```

**Rules**

| Rule | Detail |
|------|--------|
| Metadata SoT | PlantPulse only (type, bindings, credentials, mappings, halt state) |
| Push execution | MessageService only (no outbound HTTP from PlantPulse for telemetry) |
| Ingest isolation | Failed third-party push **must not** fail or roll back accepted ingest |
| Secrets | Encrypted at rest in PlantPulse; Channel may return secrets to MessageService S2S only |
| PCB protocol | Lives in MessageService **PCB/ODAMS connector** (encrypt + signature) — not in PlantPulse, not in generic ingest core |
| No Kafka required | Channel HTTP + local cache; optional later `integration.updated.v1` |

---

## 3. Service boundaries

| Concern | PlantPulse | MessageService |
|---------|------------|----------------|
| Integration CRUD, halt/resume | SoT | Consumes snapshot |
| Site/device scope of integration | SoT (`siteCodes`, device codes) | Validates against registry |
| Credential storage | Encrypted SoT | Runtime use only (memory/cache) |
| Parameter mapping (PP param → third-party key) | Configured on integration | Applied at push |
| When to push | Policy fields on integration | Enforced at ingest / aggregator |
| Delivery attempts / retries / DLQ | No | SoT ledger |
| ODAMS RSA/AES crypto | Stores keys/token | Executes crypto |

Operator **reports** (CSV download, approve package) remain [LLD-MESSAGE-SERVICE §13](./LLD-MESSAGE-SERVICE.md#13-reporting-mechanism). **Live regulatory upload** is this Integrations path (ODAMS), not the report artifact path.

---

## 4. Connector types (v1)

### 4.1 `CUSTOM_REST`

- HTTPS `POST`/`PUT` to account-configured URL  
- Auth: none | Bearer static | API key header | Basic  
- Body: templated JSON from measurements (profile-aware)  
- Mode: `ON_EVERY_ACCEPTED` (default) or `INTERVAL`  
- TLS verify on; optional custom CA later  

### 4.2 `PCB_ODAMS` (CPCB OCEMS)

Aligned to ODAMS REST API v1.0 / doc v1.6:

| Item | Spec |
|------|------|
| Endpoint | `POST https://cems.cpcb.gov.in/v1.0/industry/data` (overridable for sandbox if CPCB provides) |
| Headers | `signature` (RSA-OAEP-SHA256 of `tokenId$*timestamp`, Base64), `X-Device-Id` |
| Body | AES-ECB, key = SHA-256(tokenId), Base64 ciphertext of JSON |
| JSON | `data[].stationId`, `device_data[].deviceId`, `params[]` (`parameter`, `value`, `unit`, `timestamp` ms, `flag`) |
| Timing | Normal: **one record per 15-minute slot** (00/15/30/45 IST); calibration: every **30s** |
| Window | No future; not older than **7 days** |

Industry registers stations/devices on [cems.cpcb.gov.in](https://cems.cpcb.gov.in); PlantPulse stores the issued **token id**, **station id**, **device (IoT) id**, and **RSA public key** (industry key). MessageService never replaces CPCB registration UX — it only pushes after the account pastes credentials.

---

## 5. Halt / resume

| Control | Effect |
|---------|--------|
| **Halt** | `pushStatus=HALTED` — MessageService **stops** outbound calls immediately (after cache refresh); ingest continues |
| **Resume** | `pushStatus=ACTIVE` — push resumes for new (and optionally backfill) data |
| **Disable / archive** | Soft-delete config; no push; retained for audit |

Halt is reversible and does **not** wipe credentials or mappings. UI shows clear “Pushing paused” state.

Who can halt/resume: privilege `integration.manage` (Account Admin; optionally Admin on assigned sites).

---

## 6. Identity & binding

An integration is scoped to an **account**, then optionally narrowed:

```text
Account
  └── Integration (type, pushStatus)
        ├── siteCodes[] (required for PCB; optional ALL for custom)
        ├── deviceCodes[] (PlantPulse/MessageService device codes)
        ├── external ids (PCB stationId / X-Device-Id; custom headers)
        └── parameterMappings[] (our parameter → their key + unit)
```

MessageService matches on ingest: `(accountId, siteCode, deviceCode)` → active integrations.

---

## 7. Reliability

- Push is **async** from ingest hot path (enqueue after ACCEPTED) so device latency stays low.  
- Retries with backoff; dead-letter after N failures; surface last error on integration status (PlantPulse mirrored summary optional).  
- PCB: buffer into **15-minute aggregates** before push (avoid error 111).  
- Custom REST: at-least-once; consumer should be idempotent (`messageId` / `observedAt` in payload).  

---

## 8. Security

- Secrets never returned on browser GET (masked); write-only update endpoints.  
- Channel S2S may return decrypted secrets to MessageService with Channel JWT only.  
- Audit: create/update/halt/resume/credential rotate.  
- PCB public key + token treated as secrets.  

---

## 9. UI (Phase B)

Settings → **Integrations**: list, create Custom REST / PCB, map sites/devices/parameters, test connection, **Halt / Resume**, delivery health.

See [PROMPT-CUSTOM-UI.md](./PROMPT-CUSTOM-UI.md).

---

## 10. Non-goals (v1)

- Building CPCB industry registration portal inside PlantPulse  
- Arbitrary Modbus writes or remote shell  
- PlantPulse performing outbound telemetry HTTP  
- Guaranteed exactly-once delivery to third parties  

---

## 11. Related

- [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md)  
- [HLD-PLANTPULSE.md](./HLD-PLANTPULSE.md) / [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md)  
- [HLD-MESSAGE-SERVICE.md](./HLD-MESSAGE-SERVICE.md) / [LLD-MESSAGE-SERVICE.md](./LLD-MESSAGE-SERVICE.md)  
- ODAMS specs under `docs/specs/odams/`  
