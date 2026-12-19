# Golden-path templates

| Template | Status |
|---|---|
| `nestjs-service/` | Week 3 |
| `express-service/` | Week 3 (ADR 0006) |
| `fastapi-service/` | Week 5 |
| `react-mfe/` | Week 5 |
| `ts-library/` | Week 5 |

Each template folder holds `template.yaml` (Backstage `scaffolder.backstage.io/v1beta3`),
`skeleton/`, and a `README.md`. A template is done only when a repo generated from it, with no
edits, builds, deploys, and appears in the catalog. Contract:
[docs/architecture/service-contract.md](../docs/architecture/service-contract.md).

Owner: `template-author` agent. Workflow: `/new-golden-path-template`.
