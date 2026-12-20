# Manual baseline: one service without Forge

How the "Manual setup of the same service (baseline)" row in [metrics](metrics.md) is measured.
One person sets up a service **by hand** to the same standard a golden-path template produces,
and times each step. The result is compared with Forge's create-to-live time.

## Rules
- **Same result as the template.** The service must meet the
  [service contract](architecture/service-contract.md) and end in the same state as
  `products-api`: CI green with a signed image, live over HTTPS through Argo CD, Keycloak client
  and roles, Grafana dashboard, catalog entry with TechDocs.
- **Copying is allowed, generating is not.** Copy from an existing service repo
  (`dev-forge-tiger/products-api`), as a team without a portal would. Do not use the portal,
  the `templates/` folder or the `forge:*` actions.
- **Count waiting time.** CI runs and Argo CD syncs are part of the time, as they are for Forge.
  Pauses that are not part of the work (breaks, interruptions) are left out: stop the clock.
- **Record what went wrong.** Mistakes and their fixes are part of the baseline.

Service name: `baseline-api`, owner `team-orders`, platform on kind (`make up`).

## Steps
Write the clock time (UTC) when each step is done. "Removed by Forge" names what does it instead.

| # | Step | Removed by Forge | Done at |
|---|---|---|---|
| 0 | Start the clock | | |
| 1 | Create `dev-forge-tiger/baseline-api` (public), protect `main` (PR required, linear history) | `publish:github` | |
| 2 | Copy the code from `products-api`; rename the service everywhere (package name, roles `baseline-api:read/write`, metrics labels, OpenAPI title, `openapi.json`) | `fetch:template` | |
| 3 | Check the `Dockerfile` (multi-stage, non-root, pinned base) and `.dockerignore` | `fetch:template` | |
| 4 | Database schema and first migration for the new service | `fetch:template` | |
| 5 | Tests: health, metrics, a protected route answering 401 without a token; `pnpm test` passes | `fetch:template` | |
| 6 | Helm chart `charts/baseline-api/` (Rollout canary, Service, Ingress with TLS, HPA, ServiceMonitor, CloudNativePG database, pull secret); `helm lint` and `helm template \| kubeconform` pass | `fetch:template` | |
| 7 | `.github/workflows/ci.yml` and `promote.yml` calling the reusable workflows at `ci-v2.2` | `fetch:template` | |
| 8 | `catalog-info.yaml`: owner, system, lifecycle, API, Argo CD, Grafana, Kubernetes and TechDocs annotations | `fetch:template` | |
| 9 | `docs/index.md`, `mkdocs.yml`, `README.md` | `fetch:template` | |
| 10 | Commit (`feat: initial commit`), push, CI green on `main` (image built, scanned, signed) | `publish:github` + CI | |
| 11 | Keycloak (realm `forge`): client `baseline-api` with redirect `https://baseline-api.dev.forge.localtest.me/*`, client roles `baseline-api:read` and `:write`, roles granted to group `team-orders` | `forge:keycloak:create-client` | |
| 12 | forge-gitops: `dev/baseline-api/config.yaml` and `values.yaml` (team, repo, chart path, image, host, OIDC issuer and audience), pull request, merge | `forge:gitops:add-app` | |
| 13 | Argo CD syncs `baseline-api-dev`; database up; `https://baseline-api.dev.forge.localtest.me/healthz` returns 200 | CI + Argo CD | |
| 14 | Grafana: RED dashboard for `baseline-api` in namespace `team-orders-dev`, folder `Services` | `forge:grafana:create-dashboard` | |
| 15 | Backstage: register `catalog-info.yaml`; the TechDocs page builds | `catalog:register` | |
| 16 | Stop the clock | | |

**Result:** total = step 16 − step 0, minus stopped time. Also note the number of mistakes
that needed a fix.

## Clean-up afterwards
Delete the repo, the Keycloak client, the Grafana dashboard and the catalog entity, and remove
`dev/baseline-api/` from forge-gitops with a pull request (Argo CD then deletes the namespace
resources).
