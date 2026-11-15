# Chat context export — PlantPulse / MessageService

| Field | Value |
|-------|-------|
| Source chat | [FQTT data storage POC](6d41606b-8489-414b-b654-d7c7f1b88212) |
| Transcript | [../chat-export/conversation-FQTT-PlantPulse-6d41606b.jsonl](../chat-export/conversation-FQTT-PlantPulse-6d41606b.jsonl) |
| Exported | 2026-09-26 (refreshed 2026-10-13) |
| Cursor rules | `.cursor/rules/plantpulse-*.mdc` (loaded from this export) |
| Purpose | Continue work in `plantpulse/` workspace |

## Product direction

PlantPulse is a **general signal/device monitoring platform** (servers, DevOps machines, harnesses, medical analysers, industrial devices, …). STP/WTP UV500+TRB142 is the **pilot**, not a hard product limit. Extension model: MessageService `DeviceType` + `SignalProfile` + metric catalog — see [EXTENSIBILITY.md](./EXTENSIBILITY.md).

## Locked architecture

```text
Next.js UI (Phase B — deferred)
  ├── same user JWT/cookie → PlantPulse /accounts/*   (IAM, sites, members)
  └── same user JWT/cookie → MessageService /v1/*     (filters, metrics, device registry)
                                  │
                                  └── Channel JWT S2S → PlantPulse /channel/*
                                        session, authorize, sites, account info
```

- **PlantPulse** = this repo (fork of former `delight-account-service`): IAM + (later) Next.js UI. Package `com.plantpulse.account`. DB: Postgres `plantpulse_accounts`.
- **MessageService** = evolve `delight-telemetry-poc`: MQTT (+ REST fallback), Timescale metrics, device registry. DB: Postgres+Timescale.
- **No Kafka** between PlantPulse and MessageService (`app.kafka.enabled=false` by default).
- MessageService `/v1` = **user APIs** (not Channel). Channel lives **only** on PlantPulse; browser never calls `/channel/**`.
- PlantPulse does **not** store measurements → UI calls MessageService filter APIs **directly**.

## Data ownership

| PlantPulse (SoT) | MessageService |
|------------------|----------------|
| Account, user, roles, privileges, site **authz**, membership / siteScope | Site **projection** (by `accountId` + `siteCode`), **devices** (typed), credentials, profile bindings |
| | **Metrics** (raw + measurements hypertables) |

Site→device mapping is in MessageService. Site identity referred by PlantPulse `sites.code` via Channel GET + local cache/projection.

## Roles (PlantPulse)

| Code | Scope | Notes |
|------|-------|-------|
| `ACCOUNT_ADMIN` | ALL_SITES | Signup creator |
| `ADMIN` | SELECTED sites | Can provision devices on assigned sites |
| `USER` | SELECTED sites | Read measurements |

## Tech stack

- Backend both services: **Java 21 (Spring Boot) + PostgreSQL**
- MessageService measurements: **Timescale** on Postgres
- UI (later): **Next.js** (TypeScript, App Router) — not the Vite chat SPA
- Local PlantPulse: **Podman Compose** (postgres + redis); host app via `bootRun` + `bootRunWorker`

## Phase A status

| Item | Status |
|------|--------|
| Fork into `/Users/prabupadmanathan/Documents/GitHub/plantpulse` | Done |
| Postgres (replace TiDB) | Done |
| Product `PLANTPULSE` + roles | Done |
| Sites + siteScope + Channel authorize/sites | Done |
| Package rename `com.delight` → `com.plantpulse` | Done |
| Remove `/test/**` | Done |
| Kafka off by default | Done |
| No UI screens | Intentional |

## Phase B (later)

Next.js `apps/web` from UI mock; same auth to both APIs.

## Sibling codebases

| Path | Role |
|------|------|
| `/Users/prabupadmanathan/Documents/GitHub/plantpulse` | **This workspace** — PlantPulse service + docs |
| `/Users/prabupadmanathan/Documents/GitHub/delight-account-service` | Upstream fork source (historical) |
| `/Users/prabupadmanathan/Documents/GitHub/delight-telemetry-poc` | MessageService POC |

## Hierarchy (runtime)

```text
Account → Site → Device (+ optional child Device)
```

Pilot map: Site = plant · Device = TRB142 (`GATEWAY`) · Child = UV500 (`ANALYSER`) · Profile = `uv500-v1`.

MQTT topic (canonical):

```text
v1/tenants/{accountId}/sites/{siteCode}/devices/{deviceCode}/telemetry
```

Pilot alias: `.../gateways/{gatewayCode}/telemetry` → same ingest pipeline.
