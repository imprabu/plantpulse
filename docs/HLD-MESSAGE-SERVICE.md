# HLD: MessageService

| Field | Value |
|-------|-------|
| Status | Draft — aligned to multi-device platform |
| Service | **MessageService** (evolve `delight-telemetry-poc`) |
| Product role | Universal **signal ingest + device registry + metrics** |
| Pilot | `uv500-v1` + TRB142/UV500 devices |
| Tech stack | **Java 21** (Spring Boot) + **PostgreSQL** + **Timescale** |
| Integration | UI → `/v1` user auth; MS → PlantPulse **Channel S2S**; **no Kafka** |
| Owns | Devices, SignalProfiles, ingest, timeseries, `/v1` query/registry APIs, **operator reporting**, **outbound push runtime** (Custom REST + PCB/ODAMS connectors, delivery ledger) |
| Does not own | Human IAM, login UI, site authz SoT, **integration metadata SoT** (PlantPulse) |
| Sibling | [HLD-PLANTPULSE.md](./HLD-PLANTPULSE.md) |
| Extensibility | [EXTENSIBILITY.md](./EXTENSIBILITY.md) |

## 1. Purpose

MessageService accepts signals from **any registered device**, authenticates it, decodes via a bound **SignalProfile**, stores raw + normalized metrics under **account + site + device**, and serves the PlantPulse console over `/v1`.

## 2. Context

```text
Servers · harnesses · medical · gateways · UV500 · …
              │
              │ MQTT (preferred) / HTTPS REST
              ▼
       MessageService
       (registry + profiles + Timescale)
              │ Channel JWT
              ▼
         PlantPulse IAM
```

UI calls `/v1` with the **same user JWT/cookie** as PlantPulse. `/v1` is **not** Channel.

## 3. Responsibilities

1. Profile-based ingest (MQTT + REST)  
2. Typed device registry + optional parent/child links + credentials metadata  
3. Device authn (mTLS / device token) on every message  
4. Human authz via PlantPulse Channel before `/v1` queries  
5. Measurement/filter/last-seen APIs for the console  
6. **Reporting** — ad-hoc export + scheduled report runs (operator artifacts)  
7. **Integrations push** — after ingest ACCEPTED, if PlantPulse integration is ACTIVE, push via Custom REST or PCB/ODAMS connector (respect Halt)  

## 4. Extensibility (locked)

| Extension | Examples |
|-----------|----------|
| DeviceType | GATEWAY, SERVER, HARNESS, MEDICAL_ANALYSER, CUSTOM |
| SignalProfile | `uv500-v1`, `host-metrics-v1`, `harness-run-v1`, … |
| MetricCatalog | Inside profile JSON (name, unit, index/label) |

New vertical = new profile + devices. **No new microservice per domain.**

Generic hierarchy:

```text
Account → Site → Device → optional child Device
```

Pilot map: TRB142 (GATEWAY) → UV500 (child) + profile `uv500-v1`.

## 5. Shared identity with PlantPulse

| Key | SoT | Use |
|-----|-----|-----|
| accountId | PlantPulse | Partition |
| siteCode | PlantPulse sites.code | Topic + projection |
| deviceCode | MessageService | Topic + registry |
| roles / siteScope | PlantPulse | Channel |

## 6. Ingest

**MQTT:** `v1/tenants/{accountId}/sites/{siteCode}/devices/{deviceCode}/telemetry`  
(Pilot alias: `.../gateways/{gatewayCode}/telemetry` → same pipeline.)

**REST:** `POST /v1/ingest/telemetry` with device credential.

Payload always includes `profileVersion` for decode selection.

## 7. Storage

Separate DB `message_telemetry`: site projection, devices, credentials, profile bindings, hypertables (raw, measurements, ingest_events).

## 8. Reporting vs live PCB push

| Path | Purpose | Doc |
|------|---------|-----|
| **Reports** | Human export / scheduled CSV-JSON artifacts | [LLD-MESSAGE-SERVICE §13](./LLD-MESSAGE-SERVICE.md#13-reporting-mechanism) |
| **Integrations** | Live (or 15-min aggregated) push to Custom REST / CPCB OCEMS | [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md), [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md) |

ODAMS crypto and 15-minute slotting run **inside MessageService’s PCB connector**, driven by PlantPulse-stored credentials. Failed push never rolls back ingest.

## 9. Non-goals

- PlantPulse UI hosting  
- Role definitions  
- Shared DB with PlantPulse  
- Arbitrary remote writes / shell from cloud  
- CPCB industry registration portal  

## 10. Related

- [LLD-MESSAGE-SERVICE.md](./LLD-MESSAGE-SERVICE.md)  
- [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md) / [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md)  
- [EXTENSIBILITY.md](./EXTENSIBILITY.md)  
- PlantPulse [HLD](./HLD-PLANTPULSE.md) / [LLD](./LLD-PLANTPULSE.md)  
