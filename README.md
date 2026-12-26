# PlantPulse

Identity and authorization service for multi-device monitoring (fork of former `delight-account-service`).

**Phase A:** Java backend — IAM, groups, devices/IO, bundles, integrations, Channel APIs.  
**Console:** Vite app in [`frontend/`](frontend/README.md) against live PlantPulse APIs. Design: [docs/PLANTPULSE.md](docs/PLANTPULSE.md).

## Local run (recommended)

**One-shot setup** (creates env file, Postgres DB, Redis, hosts entry, starts API+worker, signs up a local account):

```bash
# macOS / Linux — start Postgres first (e.g. brew services start postgresql@15)
make setup

# Windows — run from Administrator prompt for hosts file
make.bat setup
```

Default login after setup: `owner@localplant.test` / `P@ssw0rd123`  
Host: `http://localplant.localhost:3000` (also added to `/etc/hosts` or Windows hosts).

| Target | Purpose |
|--------|---------|
| `make setup` / `make.bat setup` | Full local bootstrap |
| `make start` / `stop` | API `:3000` + worker `:8081` |
| `make signup` | Idempotent signup + activate + hosts. Telemetry ingest must be up (`MESSAGE_SERVICE_URL`, default `http://127.0.0.1:3001`) so signup can create the ingest account. |
| `make frontend` | Vite console on `:5173` |

Overrides: `ACCOUNT_DOMAIN=myco ACCOUNT_EMAIL=me@myco.test make setup`

**Postgres is host-local** (Homebrew / system install) — not a Compose service.  
Redis runs in Podman/Docker. Fresh clones get `envVariables_docker_local` from `envVariables_docker_local.example`.

Manual steps (same as `make setup` internals):

```bash
brew services start postgresql@15   # or your installed major version
./scripts/setup-local-postgres.sh
podman-compose up -d redis          # or: docker compose up -d redis
./gradlew bootRun -Penv=dl
./gradlew bootRunWorker -Penv=dl
```

Or both app processes:

```bash
./scripts/boot-run-split.sh
```

| Process | Task | Port | JobRunr BGS |
|---------|------|------|-------------|
| API | `bootRun` | 3000 | off |
| Worker | `bootRunWorker` | 8081 (+ dashboard 8000) | on |

- App: http://localhost:3000  
- Health: http://localhost:3000/actuator/health  
- Swagger: http://localhost:3000/swagger-ui.html  
- Postgres (host): `127.0.0.1:5432` / db `plantpulse_accounts` / user+pass `plantpulse`  
- Redis: `localhost:6379` (Compose)  
- Kafka: **disabled** (`KAFKA_ENABLED=false`)

### Optional: run API/worker containers

Compose no longer includes Postgres. Containers reach host DB via `host.containers.internal:5432`.

```bash
./podman-deploy.sh
# or: podman compose up -d --build
```

## Postman

Import in order:

1. [postman/PlantPulse-Local.postman_environment.json](postman/PlantPulse-Local.postman_environment.json)  
2. [postman/PlantPulse-PhaseA.postman_collection.json](postman/PlantPulse-PhaseA.postman_collection.json)  

- **Demo seed:** run **00 Demo seed** (signin owner@acmeplant.test / P@ssw0rd123), then **07+** / **11–14** as needed.  
- **Greenfield:** run **01 → 14** top to bottom. Host is `{{accountDomain}}.localhost:3000`.

Channel JWT: `python3 create_channel_jwt.py {{accountId}} {{userId}} v1` → paste into env `channelJwt`.

## Docs

Canonical design and API overview: [docs/PLANTPULSE.md](docs/PLANTPULSE.md).

## CI/CD (images → GHCR)

Workflow: [`.github/workflows/docker-image.yml`](.github/workflows/docker-image.yml)

| Trigger | Image tags |
| --- | --- |
| Push to `staging` | `staging`, `staging-<sha>` |
| Version tag `v1.2.3` (after merge to master/main) | **`1.2.3`**, `v1.2.3`, `1.2`, `1`, `production` |

Production is **versioned** — deploy a specific tag, e.g. `ghcr.io/<owner>/plantpulse:1.2.3`.

```bash
# after merge to master/main
git tag -a v1.2.3 -m "Release 1.2.3"
git push origin v1.2.3
```

Helm deploy (dev / staging / production): [`deploy/README.md`](deploy/README.md)

## Architecture (locked)

```text
Next.js UI (Phase B — deferred)
  ├── same user JWT/cookie → PlantPulse /accounts/*
  └── same user JWT/cookie → MessageService /v1/*
                                  │
                                  └── Channel JWT S2S → PlantPulse /channel/*
```

- Roles: `ACCOUNT_ADMIN` (all sites), `ADMIN` / `USER` (selected sites)  
- Product code: `PLANTPULSE`  
- Package namespace: `com.plantpulse.account`
