# HLD: PlantPulse

| Field | Value |
|-------|-------|
| Status | Draft — multi-device platform alignment |
| Service | **PlantPulse** (fork of `plantpulse`) |
| Product | Multi-tenant **signal & device monitoring** platform |
| Pilot vertical | STP/WTP (UV500 + TRB142) — first profile set, not product ceiling |
| Delivery now | **Phase A backend only** — UI deferred |
| Tech stack | **Java 21** (Spring Boot) + **PostgreSQL**; UI later **Next.js** |
| Owns | People IAM, sites (authz SoT), roles, membership site scope, Channel APIs, **outbound integration metadata** (halt/resume) |
| Does not own | Device registry, signal profiles, ingest, timeseries, **outbound push execution** |
| Sibling | [HLD-MESSAGE-SERVICE.md](./HLD-MESSAGE-SERVICE.md) |
| Extensibility | [EXTENSIBILITY.md](./EXTENSIBILITY.md) |
| LLD | [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md) |

## 1. Purpose

PlantPulse is the **identity, authorization, and (later) console** for monitoring **any device that emits signals**: industrial analysers, servers, DevOps/build machines, test harnesses, medical analysers, IoT gateways, and more.

MessageService owns devices, profiles, ingest, and metrics. PlantPulse does **not** specialize its data model per vertical — sites and members stay domain-agnostic.

## 2. System context

```text
Any signal source (server, harness, medical, UV500, …)
        │ MQTT / REST
        ▼
  MessageService ◄──── Channel S2S ──── PlantPulse
        ▲                                      ▲
        │ user JWT                             │ user JWT
        └────────── Next.js console ───────────┘
```

```mermaid
sequenceDiagram
  participant UI as Next.js_UI
  participant PP as PlantPulse
  participant MS as MessageService
  UI->>PP: Signin (email/password)
  PP-->>UI: JWT + hrsession cookie
  UI->>PP: /accounts/sites (Bearer/cookie)
  UI->>MS: /v1/measurements (same Bearer/cookie)
  MS->>PP: Channel session + authorize(+site)
  PP-->>MS: accountId role siteScope
  MS-->>UI: filtered metrics
```

## 3. Service boundaries

| Concern | PlantPulse | MessageService |
|---------|------------|----------------|
| Signup, session, roles, privileges | SoT | Consumes via Channel |
| Sites (code, name, authz) | SoT | Projection by `accountId` + `siteCode` |
| Members + siteScope | SoT | Enforces on `/v1` |
| DeviceType / Device / SignalProfile | No | SoT |
| Metrics / last-seen | No | SoT |
| Integration config (Custom REST, PCB/ODAMS) | SoT | Push runtime on ingest |
| Customer UI | Phase B Next.js | No |

**Rules:** separate Postgres DBs; **Channel HTTP only** between services; **no Kafka** between PlantPulse and MessageService; UI never calls `/channel/**`.

## 4. Domain model (PlantPulse)

```text
Organization ── Account ── Product (PLANTPULSE)
Account ── User (via Membership + Role)
Account ── Site
Membership ── site_scope (ALL_SITES | SELECTED) ── membership_sites
```

### Organization lifecycle

- Signup creates **Organization + Account** for product `PLANTPULSE`.
- Phase A treats one Account as the operational tenant; org multi-account is reserved for later (no org-admin console yet).
- Sites and members always hang off **Account**, not Organization.

Sites mean “monitoring location” in the abstract (plant, DC, lab, clinic, project). Vertical meaning is UX copy only.

## 5. Roles and privilege catalog

| Role | Scope | Capabilities |
|------|-------|----------------|
| **Account Admin** (`ACCOUNT_ADMIN`) | ALL_SITES | Sites CRUD, invite Admin/User, all device/measurement privileges, account settings |
| **Admin** (`ADMIN`) | SELECTED | Invite User on own sites; device provision/view; measurement read/export |
| **User** (`USER`) | SELECTED | `site.view`, `device.view`, `measurement.read` only |

### Privilege codes (shared contract with MessageService)

| Code | Account Admin | Admin | User |
|------|:-------------:|:-----:|:----:|
| `account.settings` | Y | | |
| `member.invite` / `member.manage` | Y | Y* | |
| `site.create` | Y | | |
| `site.update` / `site.view` | Y | Y* | view* |
| `device.provision` / `device.view` | Y | Y* | view* |
| `measurement.read` / `measurement.export` | Y | Y* | read* |
| `integration.manage` / `integration.view` | Y | Y* | |

\*Assigned sites only when `siteScope=SELECTED`.

Legacy fork privileges (`user.*`, `data.*`, …) may still exist in DB; PlantPulse product paths use the table above.

## 6. Auth flows

### Humans (common from UI)

1. Sign in → PlantPulse session + user JWT in `Authorization: Bearer` and/or **`hrsession` cookie**  
2. Same credential to PlantPulse `/accounts/*` (and `/api/accounts/*`) and MessageService `/v1/*`  
3. MessageService validates via Channel session + authorize (+ optional site) before queries  

**User JWT claims (typical):** `userId`, `accountId`, `role`, product/account metadata, expiry (`security.jwt.expiration`, default 24h).

### Devices

Authenticate only to MessageService (mTLS / device token). PlantPulse never holds device private keys.

### Channel JWT (S2S)

- Shared keys: `channel.auth.keys[v1|v2]` (`CHANNEL_AUTH_KEY_V1` / `V2`)  
- Claims: `key_version`, `iat`, `exp`; optional `account_id`, `user_id`  
- Algorithm: HS256  
- Browser never receives or sends Channel JWT  

## 7. Channel APIs (S2S for MessageService)

| Method | Path | Purpose |
|--------|------|---------|
| POST/GET | `/channel/accounts/session` | Validate user JWT → session context |
| POST | `/channel/accounts/authorize/check` | Privilege + optional `siteId`/`siteCode` |
| GET | `/channel/accounts/info` | Account active / info |
| GET | `/channel/accounts/sites` | List sites for account |
| GET | `/channel/accounts/sites/{code}` | Resolve site by code (or UUID) |
| GET | `/channel/accounts/integrations` | Active/halted integration snapshots for MessageService push |
| GET | `/channel/accounts/integrations/{id}` | Detail including secrets (S2S only) |

Require `ROLE_CHANNEL` via Channel JWT. **Fail closed** on missing membership, Casbin deny, or site out of scope.

Outbound integrations HLD/LLD: [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md), [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md).

## 8. API conventions

| Item | Convention |
|------|------------|
| People APIs | `/accounts/**` and alias `/api/accounts/**` |
| Channel APIs | `/channel/**` only |
| Auth | Bearer user JWT and/or `hrsession` cookie |
| Errors | JSON `ErrorResponse` (`code`, `message`); common codes: `error.authorization`, `error.unauthorized`, `error.site.required` |
| Tenant host | `{accountDomain}.localhost` (dev) via Host header |

## 9. Ops / deploy

| Component | Role |
|-----------|------|
| PostgreSQL | SoT DB `plantpulse_accounts` |
| Redis | Cache, Casbin policy cache (DB 1), app cache (DB 2), JobRunr (DB 3) |
| Kafka | **Optional / off by default** (`app.kafka.enabled=false`). Not used for MessageService coupling |
| Local run | Podman Compose: postgres + redis + app — see root README |

## 10. NFRs (Phase A targets)

| Area | Target |
|------|--------|
| Isolation | All queries scoped by `accountId`; siteScope enforced for SELECTED roles |
| Channel authorize | Fail closed; p95 goal &lt; 100ms local (excl. cold Redis) |
| Rate limits | Signup/signin/activation limited (see `rate.limit.*` properties) |
| Availability | Single-instance pilot; managed Postgres + Redis in cloud later |
| Secrets | No device private keys; Channel keys via env only |
| Cookies | `hrsession`; production should set Secure + SameSite (harden in Phase B) |
| Audit | Structured logs for authz denials and membership changes; dedicated audit store later |

## 11. Extensibility stance

PlantPulse **does not** add `Analyser` or `Server` tables. New verticals do not change PlantPulse schema. See [EXTENSIBILITY.md](./EXTENSIBILITY.md).

## 12. Non-goals

- Phase A UI  
- Kafka / event bus to MessageService  
- Device or metric storage in PlantPulse  
- Vertical-specific IAM products beyond `PLANTPULSE` seed  

## 13. Related

- [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md)  
- [HLD-MESSAGE-SERVICE.md](./HLD-MESSAGE-SERVICE.md) / [LLD-MESSAGE-SERVICE.md](./LLD-MESSAGE-SERVICE.md)  
- [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md) / [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md)  
- [PROMPT-CUSTOM-UI.md](./PROMPT-CUSTOM-UI.md)  
- [CHAT-CONTEXT-EXPORT.md](./CHAT-CONTEXT-EXPORT.md)  
