# Measured metrics

Fill in from real runs; record date, environment (kind/EKS) and how it was measured.

| Metric | Target | Measured | How measured |
|---|---|---|---|
| Create -> live HTTPS endpoint | < 10 min | 5 min 6 s automated; 25 min wall clock (see run log) | `product` (express-service), kind, 2026-12-19 |
| Manual setup of the same service (baseline) | | | |
| Manual steps removed per service | | | repo, pipeline, Dockerfile, chart, SSO client, dashboard, docs |
| Services passing scorecard | | | |
| Argo CD rollback time | < 1 min | | |

## Run log

### 2026-12-19, `product` (express-service), kind on Podman

Timestamps from the GitHub API (repo `created_at`, workflow run times), the forge-gitops merge
and the pod's `Ready` condition.

| Step | Time (UTC) | Duration |
|---|---|---|
| Template submitted, repo `dev-forge-tiger/products-api` created | 15:34:03 | |
| Scaffolder done (repo, Keycloak client, GitOps PR, dashboard, catalog) | ~15:34:20 | ~15 s |
| First CI run on `main` done (lint, test, build, push, tag bump on the PR branch) | 15:37:17 | 3 min 14 s |
| *Waiting on people: GHCR package made public, GitOps PR reviewed* | | *20 min 13 s* |
| forge-gitops PR merged | 15:57:30 | |
| Argo CD synced, database up, pod `Ready`, `https://product.dev.forge.localtest.me/healthz` 200 | 15:59:22 | 1 min 52 s |

Automated time is 5 min 6 s; the rest was people. The review of the GitOps PR is a gate on
purpose. Making the GHCR package public by hand is not: GitHub creates org packages private and
has no API to change that, so it is a known follow-up (a read-only pull secret in service
namespaces, created by the platform).

The run also found two platform gaps, fixed on the way: `secrets: inherit` does not cross owners
(reusable workflow `ci-v1.1`), and kind had no metrics-server, so the service HPA left the Argo CD
application Degraded.

### 2026-12-20, `inventory-api` (fastapi-service), kind on Podman, week 5 pipeline

| Step | Time (UTC) | Duration |
|---|---|---|
| Template submitted, repo `dev-forge-tiger/inventory-api` created | 10:52:44 | |
| First CI run on `main` done (lint, test, Trivy gate, push, SBOM, Cosign signature, tag bump) | 10:55:32 | 2 min 48 s |
| *Waiting on a person: GitOps PR merged* | 10:56:43 | *1 min 11 s* |
| Argo CD synced, database up, Alembic migration, pod `Ready`, HTTPS `/healthz` 200 | 10:59:07 | 2 min 24 s |

Create to live: 6 min 23 s wall clock, 5 min 12 s automated. No manual GHCR step this time:
the `ghcr-pull` secret (ADR 0011) lets the cluster pull private images.
