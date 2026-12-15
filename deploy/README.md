# PlantPulse deployment (Helm)

Helm chart for **API + JobRunr worker**. Postgres and Redis are **external** (not deployed by this chart).

| Env | Values file | Typical target | Namespace |
| --- | --- | --- | --- |
| Dev | [`helm/plantpulse/values-dev.yaml`](helm/plantpulse/values-dev.yaml) | local minikube | `plantpulse-dev` |
| Staging | [`helm/plantpulse/values-staging.yaml`](helm/plantpulse/values-staging.yaml) | local minikube (same as dev for now) | `plantpulse-staging` |
| Production | [`helm/plantpulse/values-production.yaml`](helm/plantpulse/values-production.yaml) | TBD cloud | `plantpulse` |

CI image tags: [`.github/workflows/docker-image.yml`](../.github/workflows/docker-image.yml) — `staging` / `staging-<sha>` from the `staging` branch; version tags `vX.Y.Z` → `:X.Y.Z`, `:production`.

## Configure database and Redis per env

Edit the env values file (no chart template changes):

```yaml
database:
  url: jdbc:postgresql://host.minikube.internal:5432/plantpulse_accounts
  user: plantpulse

redis:
  host: host.minikube.internal
  port: "6379"
```

For production, set `CHANGE_ME` hosts in `values-production.yaml` (or override with `--set database.url=...`).

## Prerequisites (dev / staging on minikube)

1. Host Postgres + Redis reachable from the cluster:

   ```bash
   ./scripts/setup-local-postgres.sh   # host Postgres role/db
   podman compose up -d redis          # Redis only (no Compose Postgres)
   ```

   Default values use `host.minikube.internal` so pods can reach host `5432` / published Redis `6379`.

2. Minikube + Helm:

   ```bash
   minikube start
   ```

3. Replace `OWNER` in the values `image.repository` with your GHCR owner (lowercase).

4. If the GHCR package is private:

   ```bash
   kubectl create namespace plantpulse-staging
   kubectl -n plantpulse-staging create secret docker-registry ghcr-secret \
     --docker-server=ghcr.io \
     --docker-username=YOUR_GITHUB_USERNAME \
     --docker-password=YOUR_GITHUB_PAT \
     --docker-email=you@example.com
   ```

   Uncomment `imagePullSecrets` in the values file.

## Install

```bash
# Optional local secrets override (gitignored)
cp deploy/helm/plantpulse/secrets.local.example.yaml deploy/helm/plantpulse/secrets.local.yaml
# edit secrets.local.yaml

helm upgrade --install plantpulse deploy/helm/plantpulse \
  -n plantpulse-staging --create-namespace \
  -f deploy/helm/plantpulse/values-staging.yaml \
  -f deploy/helm/plantpulse/secrets.local.yaml
```

Dev:

```bash
helm upgrade --install plantpulse deploy/helm/plantpulse \
  -n plantpulse-dev --create-namespace \
  -f deploy/helm/plantpulse/values-dev.yaml \
  -f deploy/helm/plantpulse/secrets.local.yaml
```

Production (after filling hosts/secrets):

```bash
helm upgrade --install plantpulse deploy/helm/plantpulse \
  -n plantpulse --create-namespace \
  -f deploy/helm/plantpulse/values-production.yaml \
  -f deploy/helm/plantpulse/secrets.local.yaml
```

## Verify (minikube)

```bash
kubectl -n plantpulse-staging rollout status deploy/plantpulse-api
kubectl -n plantpulse-staging get pods,svc
minikube service plantpulse-api -n plantpulse-staging --url
# or: curl http://$(minikube ip):30080/actuator/health
```

## Refresh after a new staging image

```bash
kubectl -n plantpulse-staging rollout restart deploy/plantpulse-api deploy/plantpulse-worker
# or pin a SHA:
helm upgrade plantpulse deploy/helm/plantpulse \
  -n plantpulse-staging \
  -f deploy/helm/plantpulse/values-staging.yaml \
  --set image.tag=staging-abcdef1
```

## Notes

- Image is `linux/amd64`. On Apple Silicon minikube, use an amd64 node or extend the publish workflow platforms.
- Kafka stays off (`KAFKA_ENABLED=false`).
- Worker JobRunr dashboard is ClusterIP-only by default (port 8000 on the worker service).
