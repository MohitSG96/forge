# infra/

- `kind/`: local cluster config (`cluster.yaml`, single node), used by `make cluster`
- `bootstrap/`: Argo CD values and the `platform-apps` app-of-apps. See [bootstrap/README.md](bootstrap/README.md)
- `platform/`: in-repo manifests the platform apps deploy (ClusterIssuer, Keycloak chart)
- `terraform/`: VPC, EKS, IAM (IRSA) for cloud mode. Week 6.

Owner: `platform-engineer` agent. Runbook: `/local-platform`.
