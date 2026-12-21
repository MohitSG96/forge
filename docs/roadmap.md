# Implementation roadmap

About 6 weeks of evenings and weekends. Each milestone ends demoable. Tick a box only with
evidence (`/milestone-check`).

## Week 0: Project base
- [x] Monorepo layout, CLAUDE.md, project agents and skills
- [x] Architecture overview, service contract draft, ADR log
- [x] Makefile skeleton, kind config, prerequisite check
- [x] Install missing CLIs (kind, kubectl, helm, terraform, trivy, cosign, syft, kubeconform, actionlint, argocd): `make tools`
- [x] Allow rootless Podman to bind ports 80/443 (sysctl, persisted in /etc/sysctl.d)
- [x] Decide ADR 0002 (local domain: `forge.localtest.me`) and ADR 0003 (Traefik)
- [x] Create the GitHub repo and push ([MohitSG96/forge](https://github.com/MohitSG96/forge), public)

## Week 1: Local platform bootstrap
Done when `make up` creates a kind cluster with Argo CD, Traefik (ADR 0003), Keycloak and kube-prometheus-stack.
- [x] `make up` creates the `forge` kind cluster (idempotent: re-run converges in ~15s)
- [x] Argo CD installed and root app-of-apps applied from `infra/bootstrap/` (11 apps Synced/Healthy)
- [x] Traefik + cert-manager (local CA) serving `*.forge.localtest.me` over HTTPS
- [x] CoreDNS rewrite so pods reach `*.forge.localtest.me` via Traefik
- [x] Keycloak with realm `forge` imported from git
- [x] kube-prometheus-stack + Grafana + Loki (17/17 targets up, logs from all namespaces)
- [x] `make down` cleans up

## Week 2: Backstage running with SSO
Done when the portal is deployed by Argo CD, login goes through Keycloak and GitHub discovery fills the catalog.
- [x] `portal/` created with `@backstage/create-app` (Backstage 1.58, new frontend + backend systems)
- [x] Keycloak OIDC sign-in + resolver (portal, Argo CD, Grafana; group `platform` = admin)
- [x] GitHub App integration and catalog discovery (App `backstage-forge` in org `dev-forge-tiger`, ADR 0005)
- [x] Portal image built and deployed by Argo CD with PostgreSQL 16 (16.16, schema per plugin)
- [x] TechDocs rendering (the Forge docs, from this repo)

## Week 3: First golden paths (NestJS, Express)
Done when each template creates a repo with Dockerfile, Helm chart, CI and catalog-info, and the service runs in the cluster.
- [x] Service contract confirmed (Helm values and GitOps entry added; ADR 0007)
- [x] `templates/nestjs-service` template + skeleton (`orders-api` created from the portal)
- [x] `templates/express-service` template + skeleton (ADR 0006; `product` created from the portal)
- [x] `reusable-service-ci.yml` v1 (lint, test, build, push, tag bump; tag `ci-v1.1`)
- [x] Generated services (one per template) live through Argo CD (`orders-api`, `product`; see metrics.md)

## Week 4: Custom scaffolder actions
Done when the Keycloak client, Grafana dashboard and GitOps PR are created automatically by the template.
- [x] `forge:keycloak:create-client` (live-checked: `scripts/check-forge-actions.sh`)
- [x] `forge:grafana:create-dashboard` + RED dashboard template (live-checked)
- [x] `forge:gitops:add-app` (opened forge-gitops PRs for both services)
- [x] Unit tests + dry-run for all three (37 tests, msw; template dry-runs)

## Week 5: More templates + supply chain
Done when FastAPI, React (Vite) and library templates exist and Trivy, Cosign and SBOM run in the reusable workflow.
- [x] `fastapi-service` (`inventory-api` created from the portal, live through Argo CD)
- [x] `react-app` (React + Vite single-page app; [ADR 0009](adr/0009-react-vite-and-nextjs-frontend-templates.md); `web` live)
- [x] `ts-library` + private npm registry (GitHub Packages, [ADR 0010](adr/0010-library-registry-github-packages.md); `@dev-forge-tiger/forge-utils@1.0.0`)
- [x] Trivy gate, Cosign keyless signing, Syft SBOM (`ci-v2`; Kyverno rejects unsigned images in prod, verified live)
- [x] Promotion PR to prod + automatic rollback ([ADR 0012](adr/0012-promotion-and-canary-rollouts.md); `product` promoted to prod; a broken release aborted automatically in dev, see [metrics](metrics.md))

## Week 6: Cloud mode + polish
Done when Terraform brings up EKS, and the README, architecture docs, demo video and measured metrics are finished.
- [x] Terraform VPC/EKS/IAM ([ADR 0014](adr/0014-cloud-mode-eks.md); `make cloud-up` brought up EKS with the full platform on 2026-12-20, then `make cloud-down`; see [metrics](metrics.md))
- [x] README, architecture docs final
- [x] Metrics measured (`docs/metrics.md`)
- [ ] 3-minute demo video ([script](demo-script.md))

## Stretch
- [ ] `nextjs-app`: Next.js with server rendering (paused 2026-12-20; [ADR 0009](adr/0009-react-vite-and-nextjs-frontend-templates.md))
- [ ] Scorecards plugin
- [ ] Per-frontend PR preview environments, torn down on merge
- [ ] Cost per service (OpenCost)
