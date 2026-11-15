# LLD: PlantPulse

| Field | Value |
|-------|-------|
| Status | Draft — multi-device platform alignment |
| Parent HLD | [HLD-PLANTPULSE.md](./HLD-PLANTPULSE.md) |
| Origin | Fork of former `delight-account-service` → **this** `plantpulse` repo (complete) |
| Tech | Java 21, Spring Boot, PostgreSQL, Casbin, Redis, Liquibase |
| Delivery | **Phase A backend only**; Next.js Phase B |
| Package | `com.plantpulse.account` |
| Extensibility | [EXTENSIBILITY.md](./EXTENSIBILITY.md) |

---

## 1. Goals

1. Domain-agnostic IAM for multi-device monitoring  
2. Three roles with site scope  
3. Sites as location SoT for MessageService projection  
4. Trustworthy Channel APIs for MessageService  
5. Postgres (no TiDB)  
6. Defer all UI until mock ready  

Out of scope: DeviceType, SignalProfile, MQTT, Timescale (MessageService).

---

## 2. Package / module layout

```text
com.plantpulse.account
  controller/     Signup, Signin, Activation, Session, Membership, Site, Role, Channel, Authorization
  filter/         TenantFilter → ChannelAuthFilter → JwtAuthenticationFilter
  config/         SecurityConfig, ChannelAuthConfig, KafkaConfig (optional), JobRunr*, Redis/Casbin
  service/        Signup, Session, Membership, Site, Role, Authorization (Casbin), KafkaEventPublisher (no-op when off)
  model/          Account, User, Membership, Site, MembershipSite, RoleEntity, Privilege, …
  repository/     Spring Data JPA
  dto/            Request/response DTOs
  listener/       JPA entity listeners (enqueue jobs / optional Kafka)
```

### Filter chain order

1. **TenantFilter** — resolve account from Host subdomain → `TenantContext`  
2. **ChannelAuthFilter** — `/channel/**` → Channel JWT → `ROLE_CHANNEL`  
3. **JwtAuthenticationFilter** — user Bearer / `hrsession` cookie  

Security: `/channel/**` requires `ROLE_CHANNEL`; public auth endpoints permitAll; else authenticated.

---

## 3. Fork baseline → PlantPulse

| Keep | Change |
|------|--------|
| Signup, signin, activate, session, membership, Casbin, Channel JWT | Product `PLANTPULSE`; roles ACCOUNT_ADMIN / ADMIN / USER |
| Redis / Liquibase pipeline | Postgres; TiDB `AUTO_RANDOM` SQL marked `dbms: mysql` (skipped on Postgres) |
| | Sites + membership site scope + session `siteScope` |
| | Channel authorize uses real Casbin + `hasSiteAccess` |
| | Remove `/test/**` bypass |
| | Kafka **off by default** (`app.kafka.enabled=false`) — not used for MessageService |
| | Do **not** ship Vite chat SPA as product UI |

---

## 4. Roles & privileges

### Enum

`ACCOUNT_ADMIN` | `ADMIN` | `USER`  
Legacy aliases on read: `ORG_ADMIN`/`OWNER` → ACCOUNT_ADMIN; `AGENT`/`MEMBER` → USER.

### Privileges (seed + signup assignment)

| Code | Account Admin | Admin | User |
|------|:-------------:|:-----:|:----:|
| `account.settings` | Y | | |
| `member.invite` / `member.manage` | Y | limited | |
| `site.create` | Y | | |
| `site.update` / `site.view` | Y | Y* | view* |
| `device.provision` / `device.view` | Y | Y* | view* |
| `measurement.read` / `measurement.export` | Y | Y* | read* |
| `integration.manage` / `integration.view` | Y | Y* | |

\*Assigned sites only when `siteScope=SELECTED`.

**Assignment rules (`RoleServiceImpl`):**

- ACCOUNT_ADMIN → all privileges in DB  
- ADMIN → management allow-list (includes member/site/device/measurement; excludes `account.settings`, deletes)  
- USER → read allow-list (`site.view`, `device.view`, `measurement.read`, …)  

PlantPulse privileges seeded in `20260326-plantpulse-sites-roles.yaml`; `account.settings` from default privilege seed `20251201-insert-default-roles-privileges.yaml`.

### Signup / invite

- Signup creator → ACCOUNT_ADMIN + `ALL_SITES`  
- Invite ADMIN/USER → require `siteIds[]` (400 `error.site.required` if missing)  

---

## 5. Persistence (Postgres `plantpulse_accounts`)

### Core (from fork)

organizations, products, accounts, users, user_credentials, memberships, roles, privileges, role_privileges, sessions, activation_tokens, account_configs

### Sites

| Table | Purpose |
|-------|---------|
| `sites` | `id` UUID PK, `account_id`, `code` (stable), `name`, `timezone`, `status` ACTIVE\|ARCHIVED; UNIQUE(account_id, code) |
| `memberships.site_scope_mode` | ALL_SITES \| SELECTED |
| `membership_sites` | membership_id ↔ site_id; UNIQUE(membership_id, site_id) |

`sites.code` is the join key MessageService and MQTT use.

### Product seed

`PLANTPULSE` in `products`; YAML `iam/product-default-roles.yml` lists the three roles.

### Liquibase / Postgres notes

- Master: `db/changelog/db.changelog-master.yaml`  
- TiDB-only `AUTO_RANDOM` / `@@tidb_*` / MySQL `PARTITION` / prefix indexes use `dbms: mysql`  
- MySQL `UPDATE … JOIN` migrations have `dbms: postgresql` equivalents (`UPDATE … FROM`)  
- Greenfield: `createTable` + `autoIncrement` → Postgres identity/serial  
- Verified: Liquibase + app start against Podman Postgres 16  

---

## 6. Casbin

- Subject: `{userId}:{accountId}`  
- Enforce: `(subject, resource, action)` where privilege `site.view` → resource=`site`, action=`view`  
- Policies loaded per account; cached in Redis DB 1; `reloadPolicies(accountId)` after role init/change  
- Channel authorize: membership active → `hasPrivilege` → if site present, `hasSiteAccess`  

---

## 7. Auth artifacts

| Artifact | Detail |
|----------|--------|
| User JWT | HS256; secret `security.jwt.secret`; claims include userId, accountId, role |
| Cookie | `hrsession` = JWT; used if Authorization header absent |
| Session TTL | `session.ttl.hours` (default 24) |
| Channel JWT | HS256; `channel.auth.keys[v1|v2]`; claims `key_version`, `iat`, `exp`, optional `account_id`/`user_id` |
| Generate Channel JWT (dev) | `python3 create_channel_jwt.py [accountId] [userId] [v1]` |

---

## 8. Redis map

| DB | Use |
|----|-----|
| 1 | Casbin policy cache |
| 2 | App cache / rate limit (`spring.data.redis.database`) |
| 3 | JobRunr |

---

## 9. Kafka / JobRunr disposition

| Component | Phase A stance |
|-----------|----------------|
| Kafka | **Disabled by default** (`app.kafka.enabled=false`). `KafkaEventPublisher` no-ops. Enable only if legacy event consumers needed. **Not** used for MessageService. |
| JobRunr | **Separate runtime** from API. API enqueues only (`JOBRUNR_BACKGROUND_JOB_SERVER_ENABLED=false`). Worker process runs BackgroundJobServer (`./gradlew bootRunWorker` or `plantpulse-worker` container). Shared Redis DB 3. Dashboard on worker `:8000`. |

---

## 10. API surface

### People (`/accounts`, `/api/accounts`)

| Method | Path | Body / notes |
|--------|------|--------------|
| POST | `/accounts/signup` | `SignupRequest` (`companyName`, `emailAddress`, `industryType`, `firstName`, `lastName`, `productCode=PLANTPULSE`, `region`) |
| POST | `/accounts/activate?token=` | `ActivationRequest` (password set); Host = `{domain}.localhost` |
| POST | `/accounts/signin` | `SigninRequest`; sets `hrsession` |
| GET/POST | `/accounts/session` | Current session + `siteScope` |
| GET | `/accounts/roles` | List roles for account |
| GET | `/accounts/members` | List members |
| POST | `/accounts/members/invite` | `InviteMemberRequest` + `siteIds` for ADMIN/USER |
| POST | `/accounts/sites` | `CreateSiteRequest` (`code`, `name`, `timezone`) |
| GET | `/accounts/sites` | List |
| GET | `/accounts/sites/{code}` | By code or UUID |
| PATCH | `/accounts/sites/{siteId}` | `UpdateSiteRequest` |
| POST | `/accounts/sites/{siteId}/archive` | Archive |

### Session `siteScope`

```json
"siteScope": { "mode": "ALL_SITES" }
```

```json
"siteScope": { "mode": "SELECTED", "siteIds": ["…"], "siteCodes": ["PLANT-01"] }
```

### Channel (MessageService only)

| Method | Path |
|--------|------|
| POST/GET | `/channel/accounts/session` |
| POST | `/channel/accounts/authorize/check` |
| GET | `/channel/accounts/info` |
| GET | `/channel/accounts/sites` |
| GET | `/channel/accounts/sites/{code}` |
| GET | `/channel/accounts/integrations` | Snapshots for MessageService push |
| GET | `/channel/accounts/integrations/{id}` | Incl. secrets (S2S only) |

People APIs: `/accounts/integrations/**` (CRUD, secrets, **halt**, **resume**) — [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md).

**Authorize request:**

```json
{
  "userId": 1,
  "accountId": 1,
  "privilegeCode": "measurement.read",
  "siteId": null,
  "siteCode": "PLANT-01"
}
```

Algorithm: Channel JWT → membership active → Casbin privilege → if site present, `hasSiteAccess`. **No always-true skip.**

### Error codes (common)

| Code | When |
|------|------|
| `error.unauthorized` | Missing/invalid user JWT |
| `error.authorization` | Privilege or Channel auth failure |
| `error.site.required` | Invite ADMIN/USER without `siteIds` |
| `error.activation.token.invalid` | Bad activation token |

OpenAPI: `/swagger-ui.html`, `/v3/api-docs`.

---

## 11. Phase A implementation status

| Slice | Status |
|-------|--------|
| Fork into `plantpulse/` | Done |
| Package rename `com.delight` → `com.plantpulse` | Done |
| Postgres compose + driver + Liquibase | Done |
| PLANTPULSE product + three roles + privilege seed | Done |
| Sites + membership scope + session siteScope | Done |
| Channel authorize + site APIs | Done |
| Harden `/test/**` | Done |
| Kafka off by default | Done |
| Podman Compose runnable | See root README |
| Postman collection | `postman/PlantPulse-PhaseA.postman_collection.json` |

---

## 12. Phase B (UI — deferred)

Next.js `apps/web`: domain-agnostic shell (sites, members, devices, measurements). Metric labels from MessageService profile catalog. See [PROMPT-CUSTOM-UI.md](./PROMPT-CUSTOM-UI.md).

---

## 13. Test focus (Phase A)

| Case | Expect |
|------|--------|
| Signup PLANTPULSE | ACCOUNT_ADMIN + ADMIN + USER roles; creator ALL_SITES |
| Invite Admin without sites | 400 |
| Channel authorize wrong site | authorized=false |
| Channel GET site by code | MessageService can resolve |
| `/test/**` | gone / not permitAll |
| App starts without Kafka | healthy with Podman postgres+redis |

Manual: Postman collection in order. Curl examples via collection export.

---

## 14. Related

- [HLD-PLANTPULSE.md](./HLD-PLANTPULSE.md)  
- [HLD-INTEGRATIONS.md](./HLD-INTEGRATIONS.md) / [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md)  
- [EXTENSIBILITY.md](./EXTENSIBILITY.md)  
- [LLD-MESSAGE-SERVICE.md](./LLD-MESSAGE-SERVICE.md)  
- [CHAT-CONTEXT-EXPORT.md](./CHAT-CONTEXT-EXPORT.md)  
