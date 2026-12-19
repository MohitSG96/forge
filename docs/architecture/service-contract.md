# Service contract

**Status:** Draft. Proposed defaults, to be confirmed while building the first golden path
(week 3). Changes after that need an ADR and must be applied to every template.

This is what the platform (Helm chart, Prometheus, Grafana dashboard, Keycloak, Argo CD,
Backstage) assumes about every scaffolded service. `nestjs-service`, `express-service` and
`fastapi-service` must behave identically from the outside; `react-mfe` follows the HTTP, chart and catalog parts.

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
- Namespace: `<team>-<env>` (preview: `pr-<number>`)
- Labels: `app.kubernetes.io/name`, `app.kubernetes.io/part-of: <system>`,
  `app.kubernetes.io/version`, `backstage.io/kubernetes-id: <name>`
- Ingress: class `traefik`, host `<name>.<env>.forge.localtest.me` locally ([ADR 0002](../adr/0002-local-ingress-domain.md)), TLS via cert-manager; no controller-specific annotations except Traefik's
- Resources: requests and limits always set; HPA on CPU (min 1, max 3 by default)
- ServiceMonitor selects the Service by `app.kubernetes.io/name`, port name `http`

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
