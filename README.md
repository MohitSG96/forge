# Forge

A self-hosted internal developer portal on Backstage with golden-path templates. One form
creates a production-ready service: repo, CI pipeline, container image, Helm chart, Keycloak
client, Grafana dashboard and Argo CD deployment, live in under 10 minutes.

![Forge architecture](docs/architecture/diagrams/01-system-architecture.png)

## Quick start (local)

```bash
make doctor   # check CLIs: kind, kubectl, helm, gh, ...
make up       # kind cluster + Argo CD + platform tools
make down     # delete the cluster
```

## Docs
- [Architecture overview](docs/architecture/overview.md)
- [Service contract](docs/architecture/service-contract.md)
- [Roadmap](docs/roadmap.md)
- [Architecture decisions](docs/adr/README.md)

## Layout
`portal/` Backstage app · `templates/` golden paths · `.github/workflows/` reusable CI ·
`infra/` kind, bootstrap, Terraform · service GitOps in `dev-forge-tiger/forge-gitops` (ADR 0007) · `observability/` dashboards ·
`docs/` architecture and ADRs
