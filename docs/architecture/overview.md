# Forge architecture overview

Source: the Forge design doc (Dec 16, 2026). Decisions that change this page are recorded in
[ADRs](../adr/README.md).

## Overview

Forge is a self-hosted internal developer portal built on Backstage. One click creates a
production-ready service, with its repo, CI pipeline, container image, Helm chart, Keycloak
client, Grafana dashboard and Argo CD deployment, in under 10 minutes.

**Problem.** In a multi-team setup, every new service or frontend starts with days of
copy-paste: a Dockerfile, a pipeline, a gateway route, an SSO client, monitoring. Each team does
it slightly differently, so security and observability drift.

**Solution.** A platform team encodes the "right way" once as golden-path templates. Developers
pick a template in the portal, fill a short form, and get a running service that already follows
the standards. The catalog shows every service, its owner, docs, deploy status and health.

### Goals
- Scaffold a new service to a running deployment in under 10 minutes, with zero manual tickets
- Every scaffolded service ships with CI, SSO, metrics, dashboards and docs on day one
- One catalog showing ownership, dependencies, deploy status and docs for all services
- Everything (cluster, portal, templates, dashboards) defined as code, reproducible with one command

### Non-goals
- Replacing a managed CI/CD vendor or building a custom PaaS
- Multi-cloud; targets are a local kind cluster and AWS EKS
- Production-grade HA for the portal (single replica is fine)

## System architecture

![System architecture](diagrams/01-system-architecture.png)

Four layers, with Keycloak beside all of them as the single identity provider:

- **Portal:** Backstage UI and backend: Scaffolder (templates + custom actions), Software
  Catalog, TechDocs; PostgreSQL.
- **Source and CI:** each scaffolded service gets its own GitHub repo. Its pipeline calls one
  reusable GitHub Actions workflow, pushes images to GHCR and bumps the image tag in the GitOps repo.
- **Cluster:** Argo CD watches the GitOps repo and syncs services. Traefik (optionally KrakenD; [ADR 0003](../adr/0003-traefik-instead-of-ingress-nginx.md))
  routes traffic; services validate Keycloak JWTs.
- **Observability:** Prometheus scrapes every service through its ServiceMonitor; Grafana shows
  a dashboard the scaffolder created for it.

## Golden-path templates

| Template | Stack | Generates |
|---|---|---|
| `nestjs-service` | Node.js 22, NestJS, Prisma, PostgreSQL | REST API with health/readiness probes, Prometheus metrics, Keycloak JWT guard, OpenAPI |
| `express-service` | Node.js 22, Express 5, TypeScript, Prisma, PostgreSQL | Same contract as NestJS, without the framework: for small services, webhooks and BFFs (ADR 0006) |
| `fastapi-service` | Python 3.12, FastAPI, SQLAlchemy | Same contract as NestJS |
| `react-app` | React 19, Vite, TypeScript | Single-page app served as static files, Keycloak login (OIDC + PKCE), calls service APIs with the user's token ([ADR 0009](../adr/0009-react-vite-and-nextjs-frontend-templates.md)) |
| `nextjs-app` | Node.js 22, Next.js (App Router), TypeScript | Paused, not scheduled. Server-rendered web app with health probes, Prometheus metrics and Keycloak login ([ADR 0009](../adr/0009-react-vite-and-nextjs-frontend-templates.md)) |
| `ts-library` | TypeScript, tsup | Package published to the private npm registry with semantic-release and changelogs |

Every template includes: multi-stage non-root `Dockerfile`; `.github/workflows/ci.yml` calling
the reusable workflow (lint, test, build, Trivy, push, tag bump); `charts/` with Deployment,
Service, Ingress, HPA, ServiceMonitor and limits; `catalog-info.yaml` with owner, system,
lifecycle, API links, Argo CD and Grafana annotations; `docs/` + `mkdocs.yml`; a Keycloak client
and roles; a RED-metrics Grafana dashboard. See the [service contract](service-contract.md).

### Custom scaffolder actions (TypeScript, Backstage backend module)
- `forge:keycloak:create-client`: creates the OIDC client and default roles, returns the client ID
- `forge:grafana:create-dashboard`: renders a dashboard JSON from a template and posts it to Grafana
- `forge:gitops:add-app`: opens a PR in the GitOps repo with the Argo CD Application and Helm values

## Scaffolding flow

![Scaffolding sequence](diagrams/02-scaffolding-sequence.png)

One form submission triggers 15 automated steps ending with a live HTTPS endpoint. The developer
does step 1; the scaffolder does steps 2 to 9 in about a minute (render skeleton, create repo +
branch protection, Keycloak client, GitOps PR, Grafana dashboard, catalog registration, return
links); CI and Argo CD finish the rest (pipeline, tag bump, sync, service live).

## CI/CD and GitOps delivery

![CI/CD and GitOps pipeline](diagrams/03-cicd-gitops-pipeline.png)

1. **Pull request:** lint, tests, image build, Trivy scan failing on HIGH/CRITICAL, then a
   preview environment in its own namespace.
2. **Merge to main:** image pushed to GHCR tagged with the commit SHA, signed with Cosign, SBOM
   attached, tag bumped in the GitOps repo for dev.
3. **Argo CD:** dev syncs first. If smoke tests and health checks pass, a promotion PR moves the
   tag to prod; if they fail, Argo CD rolls back to the last good SHA.

The catalog page for each service shows its current version and sync status, read from Argo CD.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Portal | Backstage (latest stable), new backend system | Industry-standard IDP; TypeScript/React plugins |
| Portal DB | PostgreSQL 16 | Backstage's recommended store |
| Identity | Keycloak (OIDC) | One login for portal, Argo CD, Grafana; per-service clients |
| Source control | GitHub + GitHub App | Repo creation, branch protection, catalog discovery |
| CI | GitHub Actions reusable workflows | One versioned pipeline called by every repo |
| Registry | GHCR | Free, built into GitHub |
| Security | Trivy, Cosign, Syft | Scanning, signing, SBOMs in every build |
| IaC | Terraform (VPC, EKS, IAM) + Helm | Reproducible cloud setup; Helm for packaging |
| Local cluster | kind + `make up` | Whole platform on a laptop |
| Delivery | Argo CD (app-of-apps) | GitOps sync, drift detection, one-click rollback |
| Gateway | Traefik ([ADR 0003](../adr/0003-traefik-instead-of-ingress-nginx.md)), optional KrakenD | Ingress-NGINX was archived in 2026; Traefik supports Ingress and Gateway API |
| Observability | kube-prometheus-stack, Grafana, Loki | Metrics, dashboards, logs; dashboards as code |

## Stretch goals
- Scorecards: grade each service (owner, docs, CI passing, no critical CVEs)
- PR preview environments per frontend app, torn down on merge
- Cost per service with Kubecost or OpenCost
