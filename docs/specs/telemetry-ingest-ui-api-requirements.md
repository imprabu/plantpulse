# Telemetry ingest UI — API requirements

| Field | Value |
|-------|-------|
| Status | Requirements — console measurement display |
| Parent service | `plantpulse` (IAM, session cookie, groups, devices, IO maps, bundles) |
| Child service | `plantpulse-telemetry-ingest` (metrics `/v1` only) |
| Console | Vite `frontend/` |
| Related | [PLANTPULSE.md](../PLANTPULSE.md) |

This document specifies the APIs the PlantPulse console must call to display measurements end to end. PlantPulse remains the parent service. Telemetry-ingest serves timeseries. The browser never talks to PlantPulse Channel (`/channel/**`).

The required console contract uses PlantPulse identifiers: numeric `accountId`, `groupId` or `groupCode`, and `deviceId` or `deviceCode`. Current ingest `main` still speaks UUID `accountId` / `siteId` / `deviceId` and `siteCode`. That gap is listed in [section 8](#8-gap-matrix). Ingest must close it before the measurements UI can load live data.

This spec does not implement UI wiring, cookie-flag changes, or ingest identifier changes.

---

## 1. Purpose, actors, and boundaries

```mermaid
flowchart LR
  browser[ConsoleBrowser]
  pp[PlantPulseParent]
  ingest[TelemetryIngest]
  browser -->|"hrsession cookie and or Bearer"| pp
  browser -->|"same user JWT cookie and or Bearer"| ingest
  ingest -->|"Channel JWT S2S"| pp
```

| Actor | Role |
|-------|------|
| Console browser | Signed-in operator. Calls PlantPulse `/accounts/**` and ingest `/v1/**`. |
| PlantPulse | Parent. Issues the user JWT, sets `hrsession`, owns registry, privileges, and `groupScope`. |
| Telemetry-ingest | Child. Stores and queries metrics. Validates the user by calling PlantPulse Channel with a Channel JWT. |
| Device / gateway | Submits telemetry to ingest. Out of the console UI path. |

Rules:

- Browser calls PlantPulse people APIs and ingest query APIs only.
- Browser never calls `/channel/**`. Channel JWT is service-to-service.
- PlantPulse does not proxy `/v1` and does not store timeseries.
- Each service owns its database. Cross-service reads go through Channel HTTP.
- `POST /v1/telemetry/submit` is a device API. The console does not call it to display measurements.
- Device registry lifecycle (`ACTIVE` / `ARCHIVED`) is not telemetry health (`ACTIVE` / `STALE` / `OFFLINE`).

Local topology:

```text
Console  http://{accountDomain}.localhost:5173
  ├── /accounts/**  → PlantPulse  http://127.0.0.1:3000
  └── /v1/**        → ingest      http://127.0.0.1:3001   (Vite proxy default)
                              │
                              └── Channel JWT → PlantPulse /channel/**
```

---

## 2. UI functionality the APIs must support

Measurement display needs three data planes:

1. **Registry and labels** from PlantPulse (who the user is, which groups/devices they may see, metric names and units).
2. **Timeseries and health** from ingest (latest values, series, summary, last-seen).
3. **Auth** shared by both: the same PlantPulse user JWT, as `Authorization: Bearer` and/or the `hrsession` cookie.

Privilege gate for every measurement read: `measurement.read`. Users with `groupScope.mode = SELECTED` may read only assigned groups. Missing or null `groupScope` fails closed.

### 2.1 Measurements (`/_console/measurements`)

Current UI: group and device pickers from the session registry. No charts. Placeholder copy until ingest `/v1` is wired. See [`frontend/src/routes/_console.measurements.tsx`](../../frontend/src/routes/_console.measurements.tsx).

Required display:

| UI element | Source |
|------------|--------|
| Group picker | PlantPulse groups already loaded in session (`GET /accounts/groups`), filtered by `groupScope` |
| Device picker | PlantPulse devices (`GET /accounts/devices`), scoped to the selected group; skip `GATEWAY` as the default selection when a non-gateway device exists |
| Latest values | `GET /v1/measurements/latest` |
| Series chart | `GET /v1/measurements/series` over bundle `measurements.defaultRange` (base default `PT24H`) and `measurements.defaultMetrics` |
| Metric labels and units | Bundle `metrics[]` plus device IO maps (`internalKey` / `ingestColumn` → label, unit) |
| Summary counts | `GET /v1/measurements/summary` when the page shows device/metric counts |

Required UI states: loading, empty (no groups, no devices, no points), 401 session expired, 403 privilege or group scope, 503 ingest store unavailable.

Default metrics by bundle:

| Bundle | `measurements.defaultMetrics` | Dashboard latest widget metrics |
|--------|-------------------------------|----------------------------------|
| `PLANT_MONITORING` | `cod`, `ph` | `cod`, `bod`, `tss`, `ph` |
| `COLD_CHAIN` | `temperature`, `humidity` | `temperature`, `humidity` |
| `FLEET` | `speed`, `odometer` | `speed`, `odometer`, `ignition` |

The measurements page must be able to render every metric key in the account bundle, not only the defaults:

- Plant monitoring: `cod`, `bod`, `tss`, `ph`, `nh4_n`, `residual_chlorine`, `turbidity`, `conductivity`
- Cold chain: `temperature`, `humidity`
- Fleet: `speed`, `odometer`, `ignition`, `lat`, `lon`

Metric keys in ingest responses are **ingest columns** (`cod`, `ph`), not raw device parameters (`COD`, `pH`). Labels come from the bundle (`COD`, unit `mg/L`).

### 2.2 Dashboard (`/_console/dashboard`)

Current UI: registry device counts. `mapDevice` sets `lastSeenMin: 0` and copies registry `status` into the telemetry health field. Spotlight charts are deferred. See [`frontend/src/routes/_console.dashboard.tsx`](../../frontend/src/routes/_console.dashboard.tsx) and [`frontend/src/lib/api/mappers.ts`](../../frontend/src/lib/api/mappers.ts).

Required display:

| UI element | Source |
|------------|--------|
| Total / Active / Stale / Offline tiles | Ingest last-seen health, not PlantPulse lifecycle `status` |
| Latest readings widget | Bundle `dashboard.widgets` where `type = latestValues`, filled from `GET /v1/measurements/latest` |
| Device inventory | PlantPulse devices (already live) |
| Group table: last seen | `GET /v1/status/last-seen` |
| Group table: worst state | Worst of device health in that group (`OFFLINE` > `STALE` > `ACTIVE`) |

Last-seen thresholds (ingest defaults, configurable on ingest): `ACTIVE` within 2 minutes, `STALE` within 15 minutes, otherwise `OFFLINE`.

### 2.3 Device sheet (metric labels)

The devices page already loads `GET /accounts/devices/{id}/io-mappings`. Measurement screens must use the same mapping when rendering names:

| Field | Use |
|-------|-----|
| `deviceMetricParameter` | Device-side name (`COD`, `Temp_C`) |
| `internalKey` | PlantPulse / integration key |
| `ingestColumn` | Key in ingest `metrics` maps |
| `unit` | Display unit when the bundle metric does not supply one |
| `enabled` | Hide disabled mappings from charts |

If a device has no IO rows, fall back to `GET /accounts/device-types/{type}/io-templates`. Ingest may expose the same catalog at `GET /v1/profiles/devices/{deviceCode}` so the measurements page can load labels without a second PlantPulse round-trip; PlantPulse remains the source of truth.

### 2.4 Follow-on ingest surfaces (not required for measurement display)

| Surface | Current UI | Ingest API (follow-on) |
|---------|------------|-------------------------|
| Reports | Filters only; no bodies | `/v1/reports/**` (`measurement.export` for artifacts) |
| Integrations delivery ledger | Empty until ingest | `GET /v1/integrations/deliveries` (`integration.view`) |

---

## 3. PlantPulse parent APIs the measurement UI needs

All people APIs accept `Authorization: Bearer <userJwt>` or the `hrsession` cookie. The console sends both when a token is present: Bearer from `sessionStorage` key `pp_jwt`, cookies because `fetch` uses `credentials: "include"`. Tenant is the Host subdomain (`{accountDomain}.localhost` in local dev). Header `x-request-source: web`.

People paths are also aliased under `/api/accounts/**`. The console uses `/accounts/**`.

### 3.1 Sign-in and session

| Method | Path | Auth | Measurement UI use |
|--------|------|------|--------------------|
| `POST` | `/accounts/signin` | Public (tenant Host) | Sets `hrsession`; JSON `{ jwtToken, sessionId }` |
| `GET` | `/accounts/session` | Bearer or cookie | Hydrates console: `accountId`, `userId`, `roleCode`, `privileges`, `groupScope`, `bundleType`, `bundleVersion`, `accountDomain` |
| `POST` | `/accounts/logout` | Bearer or cookie | Invalidates session; clears `hrsession` (`Max-Age=0`) |
| `POST` | `/accounts/logout-all` | Bearer or cookie | Invalidates all user sessions; clears cookie |

`GET /accounts/session` fields the measurement UI consumes:

```json
{
  "accountId": 1,
  "userId": 10,
  "roleCode": "USER",
  "privileges": ["group.view", "device.view", "measurement.read"],
  "groupScope": { "mode": "SELECTED", "groupIds": [3], "groupCodes": ["PLANT-01"] },
  "bundleType": "PLANT_MONITORING",
  "bundleVersion": 1,
  "accountDomain": "acmeplant"
}
```

`groupScope.mode` is `ALL_GROUPS` or `SELECTED`. `SELECTED` includes `groupIds` and `groupCodes`. Privilege codes still use the historical `site.*` prefix in Casbin for group admin; measurement privileges are `measurement.read` and `measurement.export`.

### 3.2 Bundle catalog (labels, defaults, widgets)

| Method | Path | Auth | Measurement UI use |
|--------|------|------|--------------------|
| `GET` | `/accounts/bundle` | User session | Resolved bundle for the tenant: `metrics`, `measurements.defaultMetrics`, `measurements.defaultRange`, `dashboard.widgets`, terminology |
| `GET` | `/accounts/bundles/{code}` | Public | Fallback when the session bundle cannot be loaded |

Bundle metric object (from YAML, served on the bundle payload):

```json
{ "key": "cod", "label": "COD", "unit": "mg/L", "aggregate": "avg", "rollup": true }
```

`measurements.defaultRange` is an ISO-8601 duration (`PT24H`). The series query `start`/`end` window is derived from this range unless the operator picks another window.

### 3.3 Groups, devices, IO maps

| Method | Path | Privilege | Measurement UI use |
|--------|------|-----------|--------------------|
| `GET` | `/accounts/groups` | `site.view` (group view) | Picker: numeric `id`, `code`, `name`, `timezone`, lifecycle `status`, `operationalStatus` |
| `GET` | `/accounts/devices` | `device.view` | Picker: numeric `id`, `groupId`, `groupCode`, `deviceCode`, `deviceType`, lifecycle `status` |
| `GET` | `/accounts/devices/{idOrCode}/io-mappings` | `device.view` | Metric labels: `deviceMetricParameter`, `internalKey`, `ingestColumn`, `unit`, `dataType`, `sortOrder`, `enabled` |
| `GET` | `/accounts/device-types/{type}/io-templates` | `device.view` | Fallback mappings when a device has no IO rows |

Query filters the console already uses: devices `?groupCode=`. Archived groups and devices stay out of the default measurement pickers.

PlantPulse group and device numeric ids are **not** UUIDs. Ingest query APIs must accept these numeric ids (as decimal strings or numbers) and resolve them internally.

---

## 4. Required ingest `/v1` query APIs

Base URL: same origin (`/v1/...`) in local Vite, or `VITE_TELEMETRY_BASE_URL` when the console is built against an absolute ingest origin.

Auth on every query below: PlantPulse user JWT via Bearer **or** `hrsession`. Privilege: `measurement.read`. Account on the query must match the session account.

### 4.1 Identifier contract

Required query identifiers:

| Param | Required | Notes |
|-------|----------|-------|
| `accountId` | Yes | PlantPulse numeric account id |
| `groupId` or `groupCode` | At least one | Numeric group id and/or group code |
| `deviceId` or `deviceCode` | No | When omitted, return group-scoped rows |

Ingest resolves those values to the admission UUIDs stored in ClickHouse. Public responses return PlantPulse identifiers (`accountId`, `groupId`, `deviceId`) as strings the console can join to registry rows. UUID-only query params (`siteId`) are not a valid console contract.

Current ingest `main` requires UUID `accountId`, UUID `siteId`, optional UUID `deviceId`, optional `siteCode`. The console client [`frontend/src/lib/api/telemetryClient.ts`](../../frontend/src/lib/api/telemetryClient.ts) already sends `accountId`, `groupId`, optional `deviceId`, optional `groupCode`. Ingest must accept the console client shape.

### 4.2 `GET /v1/measurements/latest`

Latest point per device in scope.

Query: `accountId`, `groupId` and/or `groupCode`, optional `deviceId` / `deviceCode`.

Response: JSON array of latest rows.

```json
[
  {
    "accountId": "1",
    "groupId": "3",
    "deviceId": "12",
    "timestamp": "2026-12-23T14:00:00Z",
    "metrics": { "cod": 42.1, "ph": 7.2 },
    "stringAttributes": {}
  }
]
```

| Field | Type | Notes |
|-------|------|-------|
| `accountId` | string | PlantPulse numeric id |
| `groupId` | string | PlantPulse numeric group id |
| `deviceId` | string | PlantPulse numeric device id |
| `timestamp` | string | ISO-8601 instant, UTC |
| `metrics` | object | Map of ingest column → number |
| `stringAttributes` | object | Optional string tags |

Empty result: `[]` with HTTP 200. Do not 404 when the device exists in PlantPulse but has never reported.

Current ingest `main` returns UUID `accountId`, `siteId`, `deviceId`. That shape is non-compliant with this console contract.

Console client today: `fetchLatestMeasurements` in `telemetryClient.ts`. No route imports it yet. The client does not pass `token`.

### 4.3 `GET /v1/measurements/series`

Filtered time series for charts.

Query: latest params plus required `start` and `end` (ISO-8601 date-time), optional `metrics` as a comma-separated list of ingest columns.

Response:

```json
{
  "table": "device_telemetry",
  "points": [
    {
      "timestamp": "2026-12-23T14:00:00Z",
      "deviceId": "12",
      "metrics": { "cod": 42.1, "ph": 7.2 }
    }
  ]
}
```

| Field | Notes |
|-------|-------|
| `table` | Source table or grain: raw, `telemetry_5m`, or `telemetry_1h`. Console type also allows this as optional. |
| `points[]` | Chart series. `deviceId` present when the query is group-scoped. |
| Aggregate min/avg/max | Required when the source is `telemetry_5m` or `telemetry_1h`, so long windows can show rollups. |

Grain selection (ingest defaults):

- Range ≤ 24 hours: raw `device_telemetry`
- Range > 24 hours and ≤ 7 days: `telemetry_5m`
- Range > 7 days: `telemetry_1h`

`start` must be before `end`. Cap points at the ingest series limit (default 10_000). Empty series: HTTP 200 with `points: []`.

Current ingest `main` returns `source`, `points`, and `aggregates` rather than `table` + `points`. The console client expects `table` and `points`. Ingest must emit the console shape, or the console client must be updated in the same change as the UI wiring. This spec requires the console shape in [`telemetryClient.ts`](../../frontend/src/lib/api/telemetryClient.ts): `table` plus `points[{ timestamp, deviceId?, metrics }]`.

Default window when the operator has not picked dates: `end = now`, `start = now - measurements.defaultRange`.

### 4.4 `GET /v1/measurements/summary`

Dashboard and measurements header counts.

Query: same as latest.

Response:

```json
{
  "deviceCount": 2,
  "metricCount": 4,
  "latest": []
}
```

`latest` uses the same row shape as `/latest`. Empty group: `deviceCount: 0`, `metricCount: 0`, `latest: []`.

Current ingest `main` does not expose `/summary`. The console client already defines `fetchMeasurementSummary`.

### 4.5 `GET /v1/status/last-seen`

Required for dashboard health. Not present on ingest `main` or in `telemetryClient.ts` today.

Query: `accountId`, `groupCodes` (comma-separated). Optional `groupId` when a single group is selected.

Response:

```json
{
  "devices": [
    {
      "groupId": "3",
      "groupCode": "PLANT-01",
      "deviceId": "12",
      "deviceCode": "UV500-01",
      "lastSeen": "2026-12-23T14:00:00Z",
      "status": "ACTIVE"
    }
  ]
}
```

`status` is `ACTIVE`, `STALE`, or `OFFLINE` from `lastSeen` and the configured thresholds. Devices with no telemetry are `OFFLINE` with `lastSeen` null. Results are limited to groups in the caller’s `groupScope`.

### 4.6 `GET /v1/profiles/devices/{deviceCode}`

Optional for measurement display if the console loads PlantPulse IO maps. Required if the measurements page should render ingest-side labels without a PlantPulse IO round-trip.

Auth: `measurement.read` for the device’s group.

Response: enabled mappings for that device: `parameter` / `deviceMetricParameter`, `internalKey`, `ingestColumn`, `unit`, `dataType`. Labels and warn/crit limits come from the bundle catalog plus this mapping when Channel exposes them.

A device-type variant `GET /v1/profiles/{deviceType}` may return template mappings.

Current ingest `main` does not expose profile catalog routes.

### 4.7 Errors

Ingest query errors today:

| HTTP | When | Body |
|------|------|------|
| 400 | Bad query (invalid instant, `start` after `end`) | `{ "error": "<message>" }` |
| 401 | Missing/invalid/expired user JWT or Channel session | `{ "error": "<message>" }` |
| 403 | Missing `measurement.read`, group out of scope, unresolved group | `{ "error": "<message>" }` |
| 503 | ClickHouse disabled or unavailable | `{ "error": "<message>" }` |

The console `apiRequest` helper reads `code` / `message` / `error`. Ingest may keep `{ "error": "..." }`. 401 on an authenticated ingest call must drive the same session-expired redirect as PlantPulse 401. 403 must not sign the user out.

Required console handling:

- 401: clear session, redirect to sign-in with `reason=session_expired`
- 403: show a privilege or scope message; keep the session
- 503: show ingest unavailable; keep registry pickers usable
- Empty 200: show the empty state, not an error

---

## 5. Auth cookie technical requirements

PlantPulse OpenAPI names two user schemes: `bearerAuth` and `cookieAuth` (`hrsession`). Cookie auth is the web-preferred scheme. The console uses both.

### 5.1 Cookie issued by PlantPulse

Set on successful `POST /accounts/signin` and refreshed on `GET /accounts/session` when the cookie is already present.

| Attribute | Current PlantPulse behavior | Requirement for measurement UI |
|-----------|----------------------------|--------------------------------|
| Name | `hrsession` | Same name on ingest. Ingest already reads `hrsession`. |
| Value | User JWT (HS256) | Same JWT the JSON body returns as `jwtToken` |
| HttpOnly | `true` | Required. JavaScript must not read the cookie. |
| Path | `/` | Required so `/accounts` and `/v1` on the same host receive it |
| Max-Age | Session TTL from `createdAt` (web default 24h) | Must match session lifetime |
| Secure | `false` on sign-in; `true` on logout clear | Production HTTPS must set `Secure=true` on issue as well as clear |
| SameSite | Unset (browser default) | Production must set SameSite explicitly. Cross-site ingest requires `SameSite=None` and `Secure` |
| Domain | Unset (host-only) | Host-only cookies work only when the browser sees one site for console, PlantPulse, and ingest |

JWT claims include `accountId`, `userId`, `role`, `orgId`, `productCode`, `sessionId`. PlantPulse rejects a token whose `sessionId` is not an active session.

### 5.2 How the browser must send credentials

Every console `fetch` to PlantPulse or ingest:

1. `credentials: "include"` so the browser attaches `hrsession` when the request is same-site (or credentialed CORS). Implemented in [`frontend/src/lib/api/http.ts`](../../frontend/src/lib/api/http.ts).
2. `Authorization: Bearer <pp_jwt>` when the session provider has a token. PlantPulse prefers Bearer, then cookie ([`JwtAuthenticationFilter`](../../src/main/java/com/plantpulse/account/filter/JwtAuthenticationFilter.java)). Ingest [`UserJwtExtractor`](https://github.com/imprabu/plantpulse-telemetry-ingest/blob/main/src/main/java/com/plantpulse/ingest/security/UserJwtExtractor.java) uses the same order.
3. `Accept: application/json` and `x-request-source: web`.
4. Tenant guard: if the page host has an account subdomain, it must match the request’s `accountDomain`.

The measurements client must pass the same `{ token, accountDomain }` context as `plantpulseClient`. `telemetryClient.ts` currently calls `apiRequest` with no token, so ingest would rely on the cookie alone. Cookie-only can work on the same-origin Vite proxy. Bearer must still be sent so a missing cookie (or a cross-origin ingest URL) does not drop auth, matching PlantPulse console calls.

JavaScript cannot copy `hrsession` into a header. Cookie passing is entirely the browser’s `credentials: "include"` behavior plus cookie attributes.

### 5.3 Ingest validation (parent remains source of truth)

On each `/v1` measurement query, ingest must:

1. Extract the user JWT from Bearer or `hrsession`. Missing both → 401.
2. Validate the session with PlantPulse Channel (`POST/GET /channel/accounts/session` or session validate), using the Channel JWT. The browser never performs this call.
3. Confirm the query `accountId` matches the session account.
4. Resolve `groupCode` (from the query, or from `groupId` / device via Channel).
5. Enforce `groupScope`: `ALL_GROUPS` may read any group in the account; `SELECTED` may read only listed ids/codes; null or missing scope is forbidden.
6. Call Channel `POST /channel/accounts/authorize/check` with `privilegeCode=measurement.read` and `groupCode` / `groupId`. `siteCode` is not sent.
7. Query ClickHouse only after those checks succeed.

Channel session Host: PlantPulse tenant resolution uses Host. Local PlantPulse API is port **3000**. Ingest `QueryAuthProperties.sessionHostSuffix` currently defaults to `.localhost:8080`. That default is a defect: Channel session validation must use the PlantPulse host (`{accountDomain}.localhost:3000` locally).

Current ingest `MeasurementAccessGuard` still reads `siteScope` and `siteCode`, and treats a null scope as allow-all. PlantPulse sessions send `groupScope` and omit `siteScope`. Until ingest fail-closes on `groupScope`, a `SELECTED` user can pass the scope check. That is a blocking auth gap for the measurement UI.

### 5.4 Same-origin vs cross-origin cookie passing

**Local same-origin (required path):** the browser loads `http://{accountDomain}.localhost:5173`. Vite proxies `/accounts` to PlantPulse and `/v1` to ingest. The `hrsession` cookie is host-only for `{accountDomain}.localhost`. The browser sends it to the Vite origin. The proxy forwards `Cookie` to ingest. `changeOrigin: true` rewrites Host toward ingest; ingest must not require the PlantPulse tenant Host on the browser request. Channel calls from ingest supply the PlantPulse Host separately.

**Cross-origin ingest URL:** if `VITE_TELEMETRY_BASE_URL` is an absolute origin different from the console, a host-only `hrsession` cookie is **not** sent to ingest. Then either:

- serve console, PlantPulse, and ingest on one site through a reverse proxy (preferred), or
- set cookie `Domain` to the shared parent and configure CORS for credentialed requests.

Credentialed CORS requirements when origins differ:

- `Access-Control-Allow-Origin` is an explicit console origin, never `*`
- `Access-Control-Allow-Credentials: true`
- Allow headers `Authorization`, `Content-Type`, `Accept`, `x-request-source`
- Preflight `OPTIONS` succeeds without a user JWT

PlantPulse currently has no CORS configuration in-repo; same-origin or reverse-proxy is assumed. Ingest must document the same assumption or add an allow-list before a cross-origin console build.

CSRF is disabled on PlantPulse. Cookie-authenticated ingest GETs still need SameSite protection once cookies are sent cross-site. Measurement queries are GET and must not change state.

### 5.5 401, logout, and session expiry

| Event | Required behavior |
|-------|-------------------|
| Ingest or PlantPulse returns 401 on a call that sent a token | Console clears `pp_jwt`, redirects to sign-in with `reason=session_expired` (once per page load) |
| Sign-in 401 | Treated as bad credentials, not session expiry |
| `POST /accounts/logout` | PlantPulse invalidates the session and clears `hrsession`. Next ingest query fails Channel validate → 401 |
| Cookie present, Bearer absent | Both services accept the cookie |
| Bearer present, cookie absent | Both services accept Bearer |
| Bearer and cookie disagree | Bearer wins (current PlantPulse and ingest extractors) |

Logout currently clears the cookie with `Secure=true` even when sign-in set `Secure=false`. Browsers may keep the original cookie if attributes do not match. Production cookie hardening (Phase B in [PLANTPULSE.md](../PLANTPULSE.md)) must issue and clear `hrsession` with the same `Secure`, `SameSite`, `Path`, and `Domain`.

### 5.6 What ingest must not do

- Must not set or refresh `hrsession`. Only PlantPulse issues the parent session cookie.
- Must not accept a Channel JWT as a user credential on `/v1/measurements/**`.
- Must not trust `accountId` / `groupId` from the query without session and scope checks.
- Must not return another account’s points when the query account differs from the session.

---

## 6. Environment and routing

| Variable | Where | Role |
|----------|-------|------|
| `VITE_PLANTPULSE_API_URL` | Console build / Vite proxy target | PlantPulse origin. Proxy default `http://127.0.0.1:3000` |
| `VITE_PLANTPULSE_API_PREFIX` | Console | Optional path prefix before `/accounts` |
| `VITE_TELEMETRY_BASE_URL` | Console | Absolute ingest origin. Empty → relative `/v1/...` (same-origin / proxy) |
| `VITE_TELEMETRY_INGEST_URL` | Vite dev server | Proxy target for `/v1`. Default `http://127.0.0.1:3001` |

Local ports:

| Process | Port |
|---------|------|
| Console (Vite) | 5173 |
| PlantPulse API | 3000 |
| Telemetry-ingest (Vite proxy default) | 3001 |

Vite `/accounts` proxy rewrites Host to `{tenant}.localhost:3000`. The `/v1` proxy does not rewrite tenant Host today. That is acceptable if ingest authenticates from the JWT and calls Channel with its own Host configuration.

E2E: delivery-ledger coverage stays skipped unless `INGEST_URL` is set. Measurement E2E should follow the same gate until ingest `/v1` is reachable from the console origin.

---

## 7. End-to-end call sequence

```mermaid
sequenceDiagram
  participant UI as Console
  participant PP as PlantPulse
  participant IN as Ingest
  UI->>PP: POST /accounts/signin
  PP-->>UI: jwtToken plus Set-Cookie hrsession
  UI->>PP: GET /accounts/session Bearer and cookie
  PP-->>UI: accountId privileges groupScope bundleType
  UI->>PP: GET /accounts/bundle groups devices io-mappings
  PP-->>UI: labels pickers units
  UI->>IN: GET /v1/measurements/latest Bearer and cookie
  IN->>PP: Channel session validate and measurement.read
  PP-->>IN: session and authorized
  IN-->>UI: latest rows
  UI->>IN: GET /v1/measurements/series
  IN-->>UI: points for chart
  UI->>IN: GET /v1/status/last-seen
  IN-->>UI: ACTIVE STALE OFFLINE
```

Console measurement load order:

1. Require signed-in session (`authToken` / `hrsession`).
2. Load PlantPulse session, bundle, groups, devices.
3. Hide measurement routes when `measurement.read` is absent.
4. Call ingest latest, series, and last-seen with PlantPulse ids and the same credentials.
5. Join ingest `deviceId` / `groupId` to registry rows for names.
6. Map `metrics` keys through IO `ingestColumn` and bundle labels.

---

## 8. Gap matrix

| Need | PlantPulse parent | Ingest `main` | Console today | Required contract |
|------|-------------------|---------------|---------------|-------------------|
| User session cookie | Issues `hrsession` | Reads Bearer or `hrsession` | `credentials: "include"`; JWT also in `pp_jwt` | Ingest calls send Bearer **and** cookies |
| Numeric `accountId` / `groupId` | Numeric ids | UUID `accountId` / `siteId` | Client sends numeric `accountId`, `groupId` | Ingest accepts PlantPulse ids |
| Group vocabulary | `groupId` / `groupCode` / `groupScope` | `siteId` / `siteCode` / `siteScope` | Client uses `groupId` / `groupCode` | Ingest uses group fields; fail closed |
| Latest / series | No timeseries APIs | `/latest` and `/series` exist | Client defined, unused | Wire UI; align response fields |
| Summary | — | Missing | Client defined, unused | Add `GET /v1/measurements/summary` |
| Last-seen health | Registry status only | Missing | `lastSeenMin: 0` | Add `GET /v1/status/last-seen` |
| Profile catalog | IO maps and templates live | Missing | Device sheet loads PlantPulse IO maps | PlantPulse IO maps sufficient; ingest catalog optional |
| Channel Host | API `:3000` | Default suffix `.localhost:8080` | Vite sets PlantPulse Host on `/accounts` only | Ingest Channel Host matches PlantPulse |
| Cookie Secure / SameSite / Domain | Sign-in `Secure=false`; SameSite and Domain unset | N/A | Same-origin proxy | Phase B hardening; same-origin or shared Domain in production |
| CORS | None in repo | Must allow credentials if cross-origin | Same-origin in local Vite | Reverse proxy or explicit CORS allow-list |
| Reports / ledger | Integration metadata only | Follow-on | Placeholders | Out of scope for measurement display |

---

## 9. Acceptance checks

These checks apply when the UI and ingest contracts are wired. They are not executed by this document change.

1. Signed-in browser loads `/v1/measurements/latest` and `/series` with **cookie only** (no Authorization header) on the same-origin console.
2. The same calls succeed with **Bearer only** (cookie omitted) when ingest is reached with `credentials` still included.
3. Calls with neither credential return 401; the console treats that as session expiry when a token had been present.
4. A `SELECTED` user querying another group’s `groupId` / `groupCode` receives 403 and stays signed in.
5. A session with missing `groupScope` is denied.
6. Query `accountId` that does not match the session is denied.
7. Measurements page shows bundle `defaultMetrics` for the selected device, with labels and units from the bundle / IO map.
8. Series default window equals bundle `defaultRange` (`PT24H` unless the vertical overrides it).
9. Empty telemetry returns 200 and an empty UI state.
10. Dashboard last-seen and Active/Stale/Offline come from ingest last-seen, not `lastSeenMin: 0` or registry lifecycle status.
11. After `POST /accounts/logout`, the next ingest query returns 401.
12. Cross-origin `VITE_TELEMETRY_BASE_URL` is not used unless cookie Domain/CORS (or a same-origin proxy) is in place.

---

## 10. Out of scope

- Implementing the measurements UI, passing the JWT from `telemetryClient`, or changing ingest query identifiers.
- Report generation APIs and the PCB / custom REST delivery ledger, except as named follow-on endpoints.
- Changing PlantPulse cookie flags in code. Current flags are recorded here; production hardening remains Phase B in [PLANTPULSE.md](../PLANTPULSE.md).
- Device ingest (`POST /v1/telemetry/submit`, MQTT) and Channel S2S API design beyond what measurement auth requires.
- Shared database or Kafka between PlantPulse and ingest.
