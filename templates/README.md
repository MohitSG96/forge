# Golden-path templates

| Template | Status |
|---|---|
| `nestjs-service/` | Week 3: built; verified by scaffolder dry-run render, CI steps, image, chart. End-to-end run pending |
| `express-service/` | Week 3 (ADR 0006): built; verified like `nestjs-service`. End-to-end run pending |
| `fastapi-service/` | Week 5 |
| `react-app/` | Week 5 (ADR 0009) |
| `nextjs-app/` | Paused (ADR 0009); in the roadmap's stretch list |
| `ts-library/` | Week 5 |

Each template folder holds `template.yaml` (Backstage `scaffolder.backstage.io/v1beta3`),
`skeleton/`, and a `README.md`. Service templates also hold `gitops/`, the entry they propose to
`dev-forge-tiger/forge-gitops`. A template is done only when a repo generated from it, with no
edits, builds, deploys, and appears in the catalog. Contract:
[docs/architecture/service-contract.md](../docs/architecture/service-contract.md).

Render a template locally through the scaffolder dry-run API:
`node scripts/render-template.mjs templates/<name> <out dir> [service name]` (needs the portal
backend running; see a template's README).

Owner: `template-author` agent. Workflow: `/new-golden-path-template`.
