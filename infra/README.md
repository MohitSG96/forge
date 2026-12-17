# infra/

- `kind/`: local cluster config (`cluster.yaml`), used by `make cluster`
- `bootstrap/`: Argo CD app-of-apps for platform tools (`root-app.yaml` + one Application per
  tool, ordered by sync waves). Week 1.
- `terraform/`: VPC, EKS, IAM (IRSA) for cloud mode. Week 6.

Owner: `platform-engineer` agent. Runbook: `/local-platform`.
