# PlantPulse Phase B — Use Case Technical Specs

Source plan + Jira project `KAN` (plantpulse-dev) on https://plantpulse.atlassian.net

| UC | Jira | Title |
|---|---|---|
| UC0 | [KAN-4](https://plantpulse.atlassian.net/browse/KAN-4) | FE foundation: API clients, session, auth guards |
| UC1 | [KAN-5](https://plantpulse.atlassian.net/browse/KAN-5) | Signup |
| UC2 | [KAN-6](https://plantpulse.atlassian.net/browse/KAN-6) | Activate |
| UC3 | [KAN-7](https://plantpulse.atlassian.net/browse/KAN-7) | Signin / session / logout |
| UC4 | [KAN-8](https://plantpulse.atlassian.net/browse/KAN-8) | Console shell + RBAC |
| UC5 | [KAN-9](https://plantpulse.atlassian.net/browse/KAN-9) | Sites |
| UC6 | [KAN-10](https://plantpulse.atlassian.net/browse/KAN-10) | Members |
| UC7 | [KAN-11](https://plantpulse.atlassian.net/browse/KAN-11) | Dashboard |
| UC8 | [KAN-12](https://plantpulse.atlassian.net/browse/KAN-12) | Devices |
| UC9 | [KAN-13](https://plantpulse.atlassian.net/browse/KAN-13) | Measurements |
| UC10 | [KAN-14](https://plantpulse.atlassian.net/browse/KAN-14) | Reports |
| UC11 | [KAN-15](https://plantpulse.atlassian.net/browse/KAN-15) | Integrations |
| UC12 | [KAN-16](https://plantpulse.atlassian.net/browse/KAN-16) | Settings |

**Stack decision:** Keep TanStack Start UI under `frontend/` (do not rewrite to Next.js). Prefer `/accounts/**` (cookie + Bearer). Browser never calls `/channel/**`.

---

## Architecture

```
frontend (TanStack)
  ├── plantpulseClient → PlantPulse :8080 /accounts/*
  └── messageServiceClient → MessageService /v1/*
         └── (S2S) Channel JWT → PlantPulse /channel/**
```

PlantPulse IAM is Phase A live. MessageService `/v1` is contract/mock. Integrations APIs are documented but **not implemented** in PlantPulse Java yet.

---

## UC0 — FE foundation

**Jira:** KAN-4

### Goal
Shared clients, session, guards for all UCs.

### Frontend
| File | Responsibility |
|---|---|
| `frontend/src/lib/api/types.ts` | DTOs + error envelope |
| `frontend/src/lib/api/http.ts` | `credentials: 'include'`, Bearer, map `error.validation` + `details` |
| `frontend/src/lib/api/plantpulseClient.ts` | `/accounts/**` |
| `frontend/src/lib/api/messageServiceClient.ts` | `/v1/*` + `MockMessageServiceClient` |
| `frontend/src/lib/session.tsx` | Real session bootstrap (remove prod demo role switcher) |
| Env | `VITE_PLANTPULSE_URL`, `VITE_MESSAGE_SERVICE_URL` |

Auth: keep `jwtToken` from signin in memory (`SessionResponse.token` not set by BE today). Tenant: signup on `localhost`; activate/signin on `{accountDomain}.localhost`.

### Backend (PlantPulse)
- CORS + cookie for UI origin; prod `Secure`+`SameSite`
- Recommended: populate `SessionResponse.token`
- Privilege naming alignment (`member.*` in session vs `user.*` in member controllers)
- Postman: archive, member PATCH/DELETE, logout, `/accounts/info`

### Acceptance
Clients exist; authenticated session loads; unauthenticated console redirects; validation errors on forms.

---

## UC1 — Signup

**Jira:** KAN-5 · Route: `frontend/src/routes/signup.tsx`

### Current mock
Fake domain + fabricated activation link.

### Frontend
`POST /accounts/signup` with `companyName`, `emailAddress`, `firstName`, `lastName`, `industryType`, `region`, `productCode: "PLANTPULSE"`. On 200 `{ message, domain }` → handoff to `{domain}.localhost/activate`.

### Backend
None (live). Optional: local token retrieval without email.

### Acceptance
Real domain returned; no mock random domain.

---

## UC2 — Activate

**Jira:** KAN-6 · Route: `frontend/src/routes/activate.tsx`

### Frontend
- `GET /accounts/activate/validate-token?token=`
- `POST /accounts/activate?token=` with password fields
- Password rules: 8–128; upper/lower/digit/special `@$!%*?&`
- Errors: `error.activation.token.invalid`, `error.password.weak`, `error.user.already.active`

### Backend
None. Ensure email links use tenant Host.

### Acceptance
Valid token activates; invalid blocked; redirect to login on tenant host.

---

## UC3 — Signin / session / logout

**Jira:** KAN-7 · Routes: `index.tsx`, `_console.tsx` sign-out

### Frontend
- `POST /accounts/signin` → `{ jwtToken, sessionId }` + `hrsession`
- `GET /accounts/session` → privileges + siteScope
- `POST /accounts/logout`
- Remove demo picker in prod

### siteScope
```json
{ "mode": "ALL_SITES" }
{ "mode": "SELECTED", "siteIds": ["…"], "siteCodes": ["PLANT-01"] }
```

### Backend
Recommended: set `SessionResponse.token`.

### Acceptance
Real signin/session/logout on tenant host.

---

## UC4 — Console shell + RBAC

**Jira:** KAN-8 · `_console.tsx`, `components/pp.tsx`

### Frontend
- Site filter from session + `GET /accounts/sites`
- Nav gates: Members (`user.read`/`member.*`), Settings (`account.settings`), Devices provision (`device.provision`), Integrations (`integration.*` after UC11)
- Optional `GET /accounts/info`

### Backend
None for shell.

### Acceptance
USER never sees provision/invite; SELECTED scope enforced.

---

## UC5 — Sites

**Jira:** KAN-9 · `_console.sites.tsx`

### API (live)
| Action | Call | Privilege |
|---|---|---|
| List | `GET /accounts/sites?includeArchived=` | `site.view` |
| Create | `POST /accounts/sites` `{ code, name, timezone? }` | `site.create` |
| Edit | `PATCH /accounts/sites/{siteId}` | `site.update` |
| Archive | `POST /accounts/sites/{siteId}/archive` | `site.update` |

`SiteResponse` has no `kind` — drop FE-only kind. Code: `^[A-Za-z0-9][A-Za-z0-9_-]*$` max 64.

### Frontend
React Query; add edit + archive UI.

### Backend
None. Postman: archive.

### Acceptance
Live create/edit/archive; scoped lists.

---

## UC6 — Members

**Jira:** KAN-10 · `_console.members.tsx`

### API (live)
| Action | Call | Privilege |
|---|---|---|
| List | `GET /accounts/members` | `user.read` |
| Invite | `POST /accounts/members/invite` | `user.invite` |
| Update | `PATCH /accounts/members/{userId}` | `user.update` |
| Remove | `DELETE /accounts/members/{userId}` | `user.update` |
| Roles | `GET /accounts/roles` | auth |

ADMIN/USER invite requires `siteIds[]`. `MemberResponse` currently omits site assignments.

### Frontend
Live invite + manage/suspend/remove; map `roleId` from roles API.

### Backend (recommended)
1. Return siteScope on `MemberResponse`
2. PATCH `siteIds`
3. Fix last-admin guard (`ORG_ADMIN` → `ACCOUNT_ADMIN`)
4. Postman PATCH/DELETE

### Acceptance
Invite rules enforced; manage works; last ACCOUNT_ADMIN protected.

---

## UC7 — Dashboard

**Jira:** KAN-11 · `_console.dashboard.tsx`

### Frontend
`getLastSeen` + latest/spotlight via `messageServiceClient`; mock adapter first.

### MessageService
- `GET /v1/status/last-seen` (`measurement.read`)
- `GET /v1/measurements/latest` (or rollup)
- Channel authorize before query

### PlantPulse
None.

### Acceptance
Works on mock; no layout rewrite for real MS.

---

## UC8 — Devices

**Jira:** KAN-12 · `_console.devices.tsx`

### Frontend
List `/v1/sites/{id}/devices`; provision wizard (create → one-time creds → bind child + profile). Gate `device.provision`. Align enums with MS (`MEDICAL_ANALYSER`).

### MessageService
Device CRUD, credentials issue/revoke (private key once), profile bind, site projection via Channel, OpenAPI.

### PlantPulse
None for device SoT.

### Acceptance
Admin provisions in mock; key once; USER cannot provision.

---

## UC9 — Measurements

**Jira:** KAN-13 · `_console.measurements.tsx`

### Series shape
`{ t, v, q: "GOOD"|"SUSPECT" }`

### Frontend
`queryMeasurements`; profile catalog for labels/warn/crit; CSV + `measurement.export`.

### MessageService OpenAPI to define
```
GET /v1/measurements?...
GET /v1/measurements/latest
GET /v1/measurements/rollup
GET /v1/profiles/{code}
```

### Acceptance
Chart/table on mock; catalog-driven params (not COD-only forever).

---

## UC10 — Reports

**Jira:** KAN-14 · `_console.reports.tsx`

### Frontend
Ad-hoc runs, definitions CRUD/archive, runs history + artifact download + cancel. Privilege `measurement.export`. Hardcoded templates → presets only.

### MessageService (`/v1/reports/**`)
definitions + runs + artifact + cancel; scheduled worker; CSV/JSON/PDF. CPCB live upload = Integrations, not reports.

### Acceptance
Export privilege required; download artifact when COMPLETED.

---

## UC11 — Integrations

**Jira:** KAN-15 · integrations routes + `lib/integrations.ts`

### Frontend
Map flattened editor ↔ LLD `config` + write-only secrets; halt/resume/archive; never localStorage secrets; ledger mock until MS API. MQTT/SCADA PLANNED.

### PlantPulse MUST BUILD
1. Liquibase integrations tables + secret encryption
2. Seed `integration.manage` / `integration.view`
3. People APIs: CRUD, secrets, halt, resume, archive
4. Channel GET list/detail with secrets for MS
5. Audit + Casbin

Types: `CUSTOM_REST` | `PCB_ODAMS`.

### MessageService (later)
Push on ingest; ODAMS/REST adapters; delivery ledger.

### Acceptance
Metadata + halt/resume live; browser never calls CPCB or `/channel/**`.

---

## UC12 — Settings

**Jira:** KAN-16 · `_console.settings.tsx`

### Frontend
`GET /accounts/info` + session privileges; profile catalog mock until MS; no billing/SSO yet.

### Backend
`/accounts/info` live. Do not treat `/accounts/config` cache stub as product settings.

### Acceptance
Real company/domain/privileges; settings panel gated.

---

## Privilege matrix

| Privilege | UI |
|---|---|
| `site.create` / `site.update` / `site.view` | Sites |
| `user.invite` / `member.invite` | Invite |
| `user.update` / `member.manage` | Manage members |
| `user.read` | Members list |
| `device.provision` / `device.view` | Devices |
| `measurement.read` / `measurement.export` | Dashboard, measurements, reports |
| `account.settings` | Settings account panel |
| `integration.manage` / `view` | Integrations (after seed) |

---

## Build order

1. UC0 foundation  
2. UC1–UC3 auth  
3. UC4 + UC5 + UC6 (incl. BE member fixes)  
4. UC7–UC9 mock MS clients  
5. UC12 settings  
6. UC10 when MS reports ready  
7. UC11 after PP integrations APIs  

---

## Success criteria

- Live path: signup → activate → signin → create site → invite member → logout  
- CTAs match real `privileges[]` + `siteScope`  
- Devices/measurements/dashboard run on mock MS until `/v1` ships  
- Integrations simulated until PP APIs exist; then metadata + halt/resume live  
