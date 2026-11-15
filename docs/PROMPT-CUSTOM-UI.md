# Prompt: PlantPulse customer UI (Phase B)

| Field | Value |
|-------|-------|
| Status | Ready for mock / Next.js Phase B |
| Updated | 2026-10-14 |
| Backend | **Phase A complete** in this repo (`com.plantpulse.account`) |
| MessageService | Still evolving (`delight-telemetry-poc`) — design UI against contracts below; mock `/v1` until ready |
| Canonical | [HLD-PLANTPULSE.md](./HLD-PLANTPULSE.md), [LLD-PLANTPULSE.md](./LLD-PLANTPULSE.md), [EXTENSIBILITY.md](./EXTENSIBILITY.md) |
| Live APIs | OpenAPI `http://localhost:8080/swagger-ui.html` · Postman `postman/PlantPulse-PhaseA.postman_collection.json` |

Copy everything below the line into Figma AI, v0, Cursor, or a designer brief.

---

## Role

You are a product designer + frontend engineer. Design a **custom web UI** for **PlantPulse**, a multi-tenant SaaS for **monitoring any device that sends signals** — industrial analysers, servers, DevOps/build machines, test harnesses, medical analysers, IoT gateways, and more.

The **first vertical** (pilot) is STP/WTP water monitoring (Horiba UV500 via TRB142), but the UI and IA must feel **extendable**, not locked to water plants only.

Tone: operational and trustworthy — monitoring console, not chat/CRM, not generic purple SaaS.

## Backend readiness (do not re-invent)

**PlantPulse IAM (this service) is live locally** — design and implement UI against real endpoints, not invent new auth:

| Area | Status | UI uses |
|------|--------|---------|
| Signup / activate / signin / session | Done | PlantPulse `/accounts/*` |
| Roles `ACCOUNT_ADMIN` / `ADMIN` / `USER` + privileges | Done | Session `roleCode` + `privileges[]` |
| Sites CRUD + archive | Done | `/accounts/sites` |
| Members invite with `siteIds` | Done | `/accounts/members` |
| Session `siteScope` (`ALL_SITES` \| `SELECTED`) | Done | Scope all lists/filters |
| Channel APIs | Done (S2S only) | **Never call from browser** |
| Devices / measurements / MQTT | MessageService | `/v1/*` (mock until MS ready) |
| Kafka | Off | Not used by UI |

Product code: **`PLANTPULSE`**. Package: `com.plantpulse.account`. DB: Postgres `plantpulse_accounts`.

## Product

**PlantPulse** lets operators and admins:

1. Sign up / sign in / activate  
2. Manage **sites** (plant, datacenter, lab, clinic, project, …)  
3. Invite **members** with roles and site scope  
4. Register **devices** of different types (gateway, server, harness, medical analyser, …)  
5. View **live and historical metrics** driven by each device’s **signal profile** catalog  
6. See last-seen / stale / offline status  

Generic hierarchy:

```text
Account → Site → Device (+ optional child device)
```

Pilot mapping: Site = plant · Device = TRB142 (`GATEWAY`) · Child = UV500 (`ANALYSER`) · Profile = `uv500-v1`.

## Architecture the UI must respect

```text
Next.js UI (Phase B)
  ├── same user JWT / hrsession cookie → PlantPulse /accounts/*
  └── same user JWT / hrsession cookie → MessageService /v1/*
                                              │
                                              └── Channel JWT S2S → PlantPulse /channel/**
                                                    (browser NEVER calls /channel/**)
```

- PlantPulse does **not** store measurements — charts call MessageService filter APIs **directly**.  
- No Kafka between UI and services.  
- Tenant routing: after signup, Host is `{accountDomain}.localhost:8080` (prod: `{domain}.plantpulse.app`).  

## Auth & session (real contract)

- Credentials: `Authorization: Bearer <jwt>` **and/or** cookie **`hrsession`** (JWT). Prefer both after signin.  
- Signup (public Host `localhost`): `POST /accounts/signup` with `productCode: "PLANTPULSE"`.  
  Response: `{ "message", "domain" }` — store subdomain (e.g. `acmeplantmonitoring886`).  
- Activate on tenant Host: `POST /accounts/activate?token=` + password body.  
- Signin: `POST /accounts/signin` → sets `hrsession`, returns session payload.  
- Session: `GET /accounts/session` → drive shell + RBAC.

Session includes (among others): `userId`, `accountId`, `roleCode`, `roleName`, `emailAddress`, `firstName`, `lastName`, `accountDomain`, `companyName`, `privileges[]`, `token`, `siteScope`.

```json
"siteScope": { "mode": "ALL_SITES" }
```

```json
"siteScope": { "mode": "SELECTED", "siteIds": ["…"], "siteCodes": ["PLANT-01"] }
```

Validation errors return `code: "error.validation"` plus `details` map (field → message). Surface field errors on forms.

## Users and permissions

| Role code | Scope | UI access |
|-----------|-------|-----------|
| **ACCOUNT_ADMIN** | `ALL_SITES` | Create sites, invite Admin/User, provision devices, all metrics, account settings |
| **ADMIN** | `SELECTED` sites | Invite User on assigned sites, provision devices, view metrics |
| **USER** | `SELECTED` sites | **Read-only** dashboard, trends, last-seen |

Gate UI with privilege codes from session (examples): `account.settings`, `member.invite`, `member.manage`, `site.create`, `site.update`, `site.view`, `device.provision`, `device.view`, `measurement.read`, `measurement.export`.

Invite rules already enforced by API: ADMIN/USER **require** `siteIds[]` → `400 error.site.required` if missing. Hide actions the role cannot perform.

## Tech constraints

- **Next.js** App Router + TypeScript (not Vite chat SPA)  
- Suggested layout: `apps/web` (or monorepo sibling) with `plantpulseClient` + `messageServiceClient`  
- Same-origin or CORS-friendly cookie for `hrsession`; send Bearer from session `token` when calling MessageService  
- Local PlantPulse: API `:8080`, JobRunr worker `:8081` (UI does not talk to worker)  
- OpenAPI: `/swagger-ui.html`, `/v3/api-docs`  

## PlantPulse APIs the UI should wire first (Phase B slice 1)

| Method | Path | UI screen |
|--------|------|-----------|
| POST | `/accounts/signup` | Signup |
| POST | `/accounts/activate?token=` | Activate |
| POST | `/accounts/signin` | Login |
| GET | `/accounts/session` | Shell bootstrap |
| GET | `/accounts/roles` | Invite role picker |
| GET/POST | `/accounts/sites` | Sites list / create |
| GET/PATCH | `/accounts/sites/{code\|id}` | Site detail / edit |
| POST | `/accounts/sites/{siteId}/archive` | Archive |
| GET | `/accounts/members` | Members |
| POST | `/accounts/members/invite` | Invite |

## MessageService APIs (Phase B slice 2 — mock OK)

Assume `/v1` user APIs (same Bearer/cookie), site-scoped by `siteCode` from PlantPulse:

- Device inventory / provision / bind child / credentials (show private key **once**)  
- Metric catalog by SignalProfile  
- Measurements query: site, device, parameter, time range → series + table  
- Last-seen / stale / offline derived from telemetry  

Until MessageService ships, mock with pilot profile `uv500-v1` (COD, BOD, pH, …) and multi-type device badges.

## Screens

### Public
Login · Signup · Activate  

### Authenticated
| Route | Purpose | Backend |
|-------|---------|---------|
| `/dashboard` | Cross-site health: last-seen, stale/offline, spotlight metrics | PP session + MS metrics (mock) |
| `/sites` | List/create sites (create = Account Admin) | PP `/accounts/sites` **live** |
| `/members` | Invite/list; Admin/User require site multi-select | PP `/accounts/members` **live** |
| `/devices` | Inventory with **type** badge; provision/bind for Admin+ | MS `/v1` (mock) |
| `/measurements` | Filters: site, device, profile/parameter, time → chart + table | MS `/v1` (mock) |
| `/reports` | Ad-hoc export + scheduled definitions; download artifacts | MS `/v1/reports/**`; privilege `measurement.export` |
| `/settings/integrations` | Create Custom REST / PCB (ODAMS) integrations; map sites/devices/params; **Halt / Resume** push | PP `/accounts/integrations/**` (metadata SoT); push runs in MessageService on ingest — see [LLD-INTEGRATIONS.md](./LLD-INTEGRATIONS.md) |
| `/settings` | Account settings (Account Admin) | PP privileges + future settings APIs |

### Key interactions
- Invite: email + role + `siteIds` (required for Admin/User)  
- Create site: stable `code`, name, timezone  
- Register device: choose **device type**; pilot flow includes gateway cert issue (private key **once**) + bind child analyser with profile  
- Measurements: catalog-driven parameter list (not hardcoded COD-only forever)  
- Reports: pick site/device/profile/window → CSV/JSON download; scheduled defs  
- Integrations: paste CPCB token/station/device/public key or custom REST URL; map COD→`cod`; Halt pauses outbound without deleting config; UI never calls CPCB directly  
- After signup: redirect activate → signin on `{domain}.localhost` host  

## Visual / UX direction

- Brand **PlantPulse** clearly in the shell (hero-level on marketing/login; persistent in app chrome)  
- Calm industrial/ops console; one accent; avoid purple-gradient and cream/terracotta AI clichés  
- Device type and status must be scannable (badges: Gateway / Server / Harness / Analyser; ACTIVE / STALE / OFFLINE)  
- Dashboard = one operational composition, not a random widget grid  
- Pilot may use water-plant sample data; empty states should say “devices” not only “analysers”  
- Respect frontend design rules: full-bleed marketing only if needed; authenticated app = clear ops shell without card spam  

## Deliverables

1. IA/sitemap aligned to routes above  
2. Mockups: Login, Signup, Activate, Dashboard, Sites, Members, Devices (multi-type), Measurements, Reports, Integrations (halt/resume), Settings  
3. Role annotations (Account Admin vs Admin vs User) + which privilege hides each control  
4. Notes for profile-driven metric labels (`uv500-v1` today; `host-metrics-v1` tomorrow)  
5. If code: Next.js App Router + `plantpulseClient` (real) + `messageServiceClient` (mocked `/v1`)  
6. Env: `NEXT_PUBLIC_PLANTPULSE_URL`, `NEXT_PUBLIC_MESSAGE_SERVICE_URL`, cookie domain notes for subdomain tenancy  

## Non-goals

- Chat/CRM leftovers or Delight branding  
- Hardcoding the product as “STP/WTP only” in nav or empty states  
- Showing Channel JWT or retaining device private keys in UI state  
- Calling `/channel/**` from the browser  
- Building MessageService or MQTT ingest in the UI repo  
- Replacing PlantPulse people APIs with a new BFF  

## Success

Account Admin grasps multi-site health in 10 seconds and can add a site + invite a member against **live** PlantPulse APIs. User never sees provision/invite. UI language works when the next device type is a **server** or **harness**, not only a water analyser. Devices/measurements pages degrade gracefully on mocked MessageService until that service is ready.
