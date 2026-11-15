# PlantPulse platform docs

Fresh architecture docs (prior delivery plans discarded).

| Document | Location |
|----------|----------|
| PlantPulse HLD | [HLD-PLANTPULSE.md](./HLD-PLANTPULSE.md) |
| PlantPulse LLD | [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md) |
| MessageService HLD | [HLD-MESSAGE-SERVICE.md](./HLD-MESSAGE-SERVICE.md) |
| MessageService LLD | [LLD-MESSAGE-SERVICE.md](./LLD-MESSAGE-SERVICE.md) |

## Tech stack (both services)

**Java** (Spring Boot) and **PostgreSQL**. MessageService uses Timescale on Postgres for measurements.  
**PlantPulse UI:** **Next.js** (TypeScript, App Router) — **deferred** until UI mock is ready. Current PlantPulse work is **backend only**.

## Services

1. **PlantPulse** — fork of former `delight-account-service`: IAM (+ Next.js UI later). Roles: **Account Admin**, **Admin**, **User**. **Phase A = APIs/DB only.**
2. **MessageService** — MQTT (REST fallback) ingest, store by account/device, `/v1` APIs for the future UI.

**Integration:** Next.js uses the **same user JWT/cookie** for PlantPulse `/accounts/*` and MessageService `/v1/*` (direct). MessageService → PlantPulse **Channel** (S2S) for session/authorize/sites before queries. **No Kafka.** MessageService has **no** Channel APIs for the UI.
