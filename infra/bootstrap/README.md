# infra/bootstrap

How `make up` turns an empty kind cluster into the Forge platform.

```
scripts/bootstrap.sh
  ├─ local CA          ~/.local/share/forge/ca/ca.{crt,key}  (outside the repo, survives re-creation)
  ├─ secrets           cert-manager/forge-local-ca, monitoring/grafana-admin, keycloak/forge-realm-secrets
  ├─ CoreDNS rewrite   *.forge.localtest.me -> traefik.traefik.svc (pods use browser URLs)
  ├─ Argo CD           helm upgrade --install, values in argocd-values.yaml
  └─ Application "platform" -> platform-apps/ (Helm app-of-apps)
        wave -1  prometheus-operator-crds
        wave  0  traefik, cert-manager, cloudnative-pg, keycloak-operator
        wave  1  cluster-issuer          (infra/platform/cert-manager)
        wave  2  keycloak                (infra/platform/keycloak), kube-prometheus-stack
        wave  3  loki, alloy
```

Waves wait for the previous wave to be **Healthy**: `argocd-values.yaml` adds the health check
for `Application` resources that Argo CD leaves out by default.

## Settings
| Variable | Default | Purpose |
|---|---|---|
| `FORGE_DOMAIN` | `forge.localtest.me` | Base domain (ADR 0002) |
| `FORGE_REPO_URL` | `origin` remote as https | Repo Argo CD pulls from |
| `FORGE_REVISION` | `main` | Branch/tag Argo CD tracks. Test a branch: `FORGE_REVISION=my-branch make bootstrap` (push it first) |
| `FORGE_WAIT` | `1200` | Seconds to wait for Synced/Healthy (0 = don't wait) |
| `FORGE_GITHUB_APP_CREDENTIALS` | found automatically | GitHub App credentials file (see below) |
| `FORGE_GITHUB_ORG` | `dev-forge-tiger` | Org that catalog discovery reads (ADR 0005) |

## GitHub App (catalog discovery)
Optional: without it the portal runs with discovery off. Once per org (ADR 0005):
```bash
cd portal && yarn backstage-cli create-github-app <org>   # pick read+write, then install it on the org
mkdir -p ~/.local/share/forge && chmod 600 github-app-*-credentials.yaml && mv github-app-*-credentials.yaml ~/.local/share/forge/
cd .. && make bootstrap
```
Bootstrap looks in `~/.local/share/forge/` and `portal/` (gitignored), stores the file in the
`portal/github-app` Secret without printing it, and restarts the portal when it changes. The
portal then loads `app-config.github.yaml` and discovers every repo in the org that has a
root `catalog-info.yaml`, every 15 minutes.

## Changing a component
1. Edit its Application in `platform-apps/templates/` (versions live in `platform-apps/values.yaml`).
2. `make lint` renders every chart with the exact values Argo CD will use and validates it.
3. Push; Argo CD picks it up within a minute (`timeout.reconciliation: 60s`).

Argo CD itself is not self-managed yet: re-run `make bootstrap` after changing `argocd-values.yaml`.
