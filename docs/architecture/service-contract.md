# Service contract

**Status:** Confirmed in week 3. Changes need an ADR and must be applied to every template.

This is what the platform (Helm chart, Prometheus, Grafana dashboard, Keycloak, Argo CD,
Backstage) assumes about every scaffolded service. `nestjs-service`, `express-service` and
`fastapi-service` must behave identically from the outside. The frontend templates
([ADR 0009](../adr/0009-react-vite-and-nextjs-frontend-templates.md)) follow part of it: `nextjs-app` follows the runtime, Kubernetes, chart
and catalog parts (no database or OpenAPI by default); `react-app` serves static files, so it
follows the port and probes, Kubernetes, chart and catalog parts. Both use catalog
`spec.type: website` and provide no API.

## Runtime
| Item | Value |
|---|---|
| Container port | `8080` (env `PORT`) |
| Liveness | `GET /healthz` -> 200 when the process is alive (no dependency checks) |
| Readiness | `GET /readyz` -> 200 only when dependencies (DB) are reachable, else 503 |
| Metrics | `GET /metrics` on the same port, Prometheus text format |
| OpenAPI | spec at `/openapi.json`, UI at `/docs` |
| Logs | JSON lines to stdout: `level`, `msg`, `time`, `trace_id` when present |
| User | non-root UID 10001, read-only root filesystem, `/tmp` as emptyDir |

## Metrics (shared names so one RED dashboard works for every stack)
- `http_requests_total{method, route, status}` counter
- `http_request_duration_seconds{method, route, status}` histogram
  (buckets 0.005 .. 10s)
- `route` is the route template (`/orders/:id`), never the raw path

## Auth
- Bearer JWT from Keycloak realm `forge`, validated against the realm JWKS
  (`${OIDC_ISSUER_URL}/protocol/openid-connect/certs`), checking `iss`, `aud`/`azp` = client ID, `exp`
- Env: `OIDC_ISSUER_URL`, `OIDC_AUDIENCE`
- `/healthz`, `/readyz`, `/metrics`, `/openapi.json`, `/docs` are unauthenticated
- Default roles created by the scaffolder: `<name>:read`, `<name>:write`

## Configuration (env vars)
`PORT`, `LOG_LEVEL`, `OIDC_ISSUER_URL`, `OIDC_AUDIENCE`, `DATABASE_URL` (secret, from a
Kubernetes Secret), plus service-specific vars documented in the service README.

## Kubernetes
- Namespace: `<team>-<env>`, where `<team>` is the owning group's name (preview: `pr-<number>`)
- Labels: `app.kubernetes.io/name`, `app.kubernetes.io/part-of: <system>`,
  `app.kubernetes.io/version`, `backstage.io/kubernetes-id: <name>`
- Ingress: class `traefik`, host `<name>.<env>.forge.localtest.me` locally ([ADR 0002](../adr/0002-local-ingress-domain.md)), TLS via cert-manager; no controller-specific annotations except Traefik's
- Resources: requests and limits always set; HPA on CPU (min 1, max 3 by default)
- ServiceMonitor selects the Service by `app.kubernetes.io/name`, port name `http`
- Trust: the chart mounts the ConfigMap `forge-ca` (key `ca.crt`, distributed to every
  namespace by trust-manager, optional) and points the runtime at it (Node:
  `NODE_EXTRA_CA_CERTS`; Python: `SSL_CERT_FILE`), so JWKS calls to Keycloak work with the local CA

## Helm chart values (the interface GitOps and CI write to)
Every service chart lives at `charts/<name>/` and accepts at least:
```yaml
image:
  repository: ghcr.io/<org>/<name>
  tag: <git sha>            # CI bumps this in the GitOps repo
ingress:
  host: <name>.<env>.forge.localtest.me
oidc:
  issuerUrl: https://keycloak.forge.localtest.me/realms/forge
  audience: <name>          # Keycloak client ID
database:
  enabled: true             # CloudNativePG Cluster <name>-db; DATABASE_URL from Secret <name>-db-app, key uri
resources: {}               # requests and limits; chart defaults are set
autoscaling: { minReplicas: 1, maxReplicas: 3, targetCPUUtilizationPercentage: 70 }
```

## GitOps entry ([ADR 0007](../adr/0007-service-delivery-gitops-repo.md))
In `dev-forge-tiger/forge-gitops`, one folder per service and environment:
```
<env>/<name>/config.yaml   # name, team, repoURL, chartPath, targetRevision
<env>/<name>/values.yaml   # Helm values above; CI updates image.tag
```
An ApplicationSet turns each folder into the Argo CD Application `<name>-<env>` in
namespace `<team>-<env>`, project `services`.

## Catalog (`catalog-info.yaml`)
```yaml
metadata:
  annotations:
    github.com/project-slug: <owner>/<name>
    backstage.io/techdocs-ref: dir:.
    backstage.io/kubernetes-id: <name>
    argocd/app-name: <name>-dev
    grafana/dashboard-selector: "tags @> '<name>'"
spec:
  type: service
  lifecycle: experimental
  owner: group:<team>
  system: <system>
  providesApis: [<name>-api]
```
