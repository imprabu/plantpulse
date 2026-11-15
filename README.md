# PlantPulse

Identity and authorization service for multi-device monitoring (fork of former `delight-account-service`).

**Phase A:** Java backend only — IAM, sites, roles, Channel APIs. **No UI** until mock ready.

## Run with Podman (recommended)

```bash
chmod +x podman-deploy.sh
./podman-deploy.sh
```

Or manually:

```bash
mkdir -p logs
podman compose up -d --build
podman compose logs -f plantpulse
```

- App: http://localhost:8080  
- Health: http://localhost:8080/actuator/health  
- Swagger: http://localhost:8080/swagger-ui.html  
- Postgres: `localhost:5432` / db `plantpulse_accounts` / user+pass `plantpulse`  
- Redis: `localhost:6379`  
- Kafka: **disabled** (`KAFKA_ENABLED=false`)

Stop:

```bash
podman compose down
```

### Host-only app (infra in Podman) — split API + JobRunr worker

JobRunr runs as a **separate JVM** from the API (same jar, different Gradle task).

```bash
podman-compose up -d postgres redis

# Terminal 1 — API (enqueues jobs; JobRunr background server OFF)
./gradlew bootRun -Penv=dl

# Terminal 2 — JobRunr worker (processes queue; dashboard :8000)
./gradlew bootRunWorker -Penv=dl
```

Or both at once:

```bash
chmod +x scripts/boot-run-split.sh
./scripts/boot-run-split.sh
```

| Process | Task | Port | JobRunr BGS |
|---------|------|------|-------------|
| API | `bootRun` | 8080 | off |
| Worker | `bootRunWorker` | 8081 (+ dashboard 8000) | on |

## Postman

Import in order:

1. [postman/PlantPulse-Local.postman_environment.json](postman/PlantPulse-Local.postman_environment.json)  
2. [postman/PlantPulse-PhaseA.postman_collection.json](postman/PlantPulse-PhaseA.postman_collection.json)  

Run folder **01 → 10** top to bottom. Use Host `{{accountDomain}}.localhost:8080` after signup (collection sets `accountDomain`).

Channel JWT: `python3 create_channel_jwt.py {{accountId}} {{userId}} v1` → paste into env `channelJwt`.

## Docs

| Doc | Description |
|-----|-------------|
| [docs/CHAT-CONTEXT-EXPORT.md](docs/CHAT-CONTEXT-EXPORT.md) | Locked decisions |
| [docs/HLD-PLANTPULSE.md](docs/HLD-PLANTPULSE.md) | High-level design |
| [docs/LLD-PLANTPULSE.md](docs/LLD-PLANTPULSE.md) | Low-level design |
| [docs/EXTENSIBILITY.md](docs/EXTENSIBILITY.md) | Multi-device extension model |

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
