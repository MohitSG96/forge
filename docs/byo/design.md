# BYO design

- **Status:** Proposed. Planned for weeks 7 to 12. Nothing here is built yet.
- **Overview:** [Bring your own apps](index.md)
- **Decisions:** [0015](../adr/0015-byo-apps-and-tiered-contract.md) to [0019](../adr/0019-portal-health-cards-and-grafana-viewer-token.md)

## Context

Teams already have services, micro-frontends, shared libraries, their own auth, gateway and
database. They want to register those apps from the portal and have Forge use them as they are.
Forge adds the mandatory monitoring. It adds auth, a gateway or a database only when the team
opts in.

Today the platform assumes a single source of truth: one GitOps repo (`gitopsRepoURL` in
`infra/bootstrap/platform-apps/values.yaml`), one AppProject that accepts only
`https://github.com/dev-forge-tiger/*` (`infra/bootstrap/platform-apps/templates/60-services.yaml`),
GitHub-only Octokit code in `forge:gitops:add-app`, and a Kyverno policy that admits only
GitHub-keyless signatures from Forge CI (`infra/platform/kyverno/verify-images.yaml`). The BYO
design removes these limits one at a time, and keeps each golden path working throughout.

## 1. Install config

Self-installed copies and the shared instance use the same chart. The differences go into an
`install:` block in `infra/bootstrap/platform-apps/values.yaml`:

| Key | Meaning |
|---|---|
| `domain` | Base domain for ingress hosts |
| `forgeOrg` | Git org where Forge's own repos live |
| `forgeConfigRepo` | Repo with `teams/*.yaml` and install-wide settings |
| `registry` | Default OCI registry for Forge's own images |
| `cosign` | Name of the signing key Secret (local) or a KMS key ARN (cloud) |

The hardcoded `dev-forge-tiger` values are replaced by these keys in the AppProject,
`gitopsRepoURL`, the portal `app-config*.yaml` files and `scripts/bootstrap.sh`. Existing golden
paths keep working with the current values.

## 2. Team onboarding

Onboarding happens once per team. It is separate from registering an app. The platform team
gates it.

1. A portal action opens a PR that adds `teams/<team>.yaml` to the Forge config repo. The
   fields are the GitOps repo URL, the allowed source repo patterns, the registry and a quota size.
   The field names may change in week 7.
2. The platform team reviews and merges the PR.
3. A new ApplicationSet, `infra/bootstrap/platform-apps/templates/61-byo-teams.yaml`, reads
   `teams/*.yaml` with a git generator. For each team it renders the chart
   `infra/platform/byo-team/`:
   - Namespaces `<team>-dev`, `<team>-prod` and `<team>-build`, with ResourceQuota and LimitRange
   - A NetworkPolicy: default deny on ingress, allowing Traefik, monitoring and the same namespace. Egress is open.
   - An AppProject `<team>`: `sourceRepos` are the team's patterns plus the Forge chart repo; `destinations` are its namespaces
   - An ApplicationSet `<team>-apps` with a git generator on `*/*/config.yaml` in the team's GitOps repo
   - A ServiceAccount in `<team>-build` for Argo Workflows
4. A portal action writes the Argo CD repository credentials as Secrets in the `argocd`
   namespace, labelled with `project: <team>`. Only that team's project can use them.

Tenancy rules are in [ADR 0018](../adr/0018-team-tenancy-and-onboarding.md) and
[Security](security.md).

## 3. Shared chart `charts/forge-app/`

One chart in the Forge repo serves every brought-in app. Behaviour comes from values, not from
a copied chart per app.

| Value | Purpose |
|---|---|
| `kind` | `service` or `static` (micro-frontend or SPA) |
| `image` | Repository plus digest or tag |
| `port` | Container port |
| `probes.livenessPath` | Liveness and health path |
| `probes.readinessPath` | Readiness path. Defaults to the liveness path. |
| `env` | Plain environment values |
| `envFromSecret` | Names of Kubernetes Secrets to load as environment |
| `configFiles` | Path and content pairs, mounted from a ConfigMap (used for gateway route tables) |
| `ingress` | Host and path rules on the team's API host, as a Traefik IngressRoute |
| `migration.command` | Runs as an Argo CD PreSync Job |
| `database.cnpg.enabled` | Creates a CloudNativePG cluster (opt-in) |
| `oidc` | Keycloak client settings (opt-in) |
| `metrics.path` | Optional ServiceMonitor, only if the app declares `/metrics` |
| `probe.enabled` | Creates a blackbox `Probe` on the health path (on by default) |

The chart uses a Rollout with a canary. Analysis uses a ClusterAnalysisTemplate,
`forge-ingress-health`, built on Traefik's `traefik_service_requests_total` and duration metrics
by service. It runs only when the app has an ingress. Apps without one run without analysis.

The security defaults match the [service contract](../architecture/service-contract.md):
non-root, read-only root filesystem, `/tmp` as an emptyDir, and resource limits. `NODE_EXTRA_CA_CERTS`
is set from the `forge-ca` bundle.

`values.schema.json` sits next to the chart. Helm enforces it on `lint`, `template` and `install`.
The portal form validates against the same file, so both reject the same input. Helm lint and
`helm template | kubeconform` run in `scripts/lint-platform.sh` and `make lint`.

## 4. Portal: "Bring your own app" template and actions

### Template

`templates/byo-app/template.yaml` has no skeleton. It has one form for each app kind: service,
frontend, gateway or library.

1. **Source.** Git URL, branch, and credential type (token or SSH key). The credential goes through the secrets endpoint. "Test connection" checks it before saving.
2. **Image.** "Build from repo" (Dockerfile path, or the Forge stack Dockerfile; registry push credential; optional npm registry URL and token as a BuildKit secret mount) or "use my image" (image reference).
3. **Runtime.** Port (prefilled from `EXPOSE`), health path, optional readiness path, optional metrics path, and the `.env` intake per environment (`EnvFileField`). The form asks "Need migrations on deploy?" and takes a command if yes.
4. **Optional parts.** Own auth (issuer URL) or a Forge Keycloak client. Own gateway or Traefik routing. Own database (`DATABASE_URL` as a secret) or a Forge CloudNativePG database.
5. **Routes.** Route table (`RouteTableField`), prefix to service, for the team's gateway or the API host. Inter-service URLs (`*_SERVICE_URL`) are offered from the in-cluster Service URLs of the team's other apps.
6. **GitOps repo.** Taken from the team's onboarding file, with its credential.

The custom field extensions live in `portal/packages/app/src/modules/`.

### Secrets endpoint

A backend route, `POST /api/forge-secrets/:team/:name`, in the portal backend. The caller must
belong to the team. The values go straight to a K8s Secret (local) or AWS Secrets Manager
(cloud). Nothing is logged. Nothing is returned. The response is a reference name only. The
template receives only that reference. Details are in [Security](security.md) and
[ADR 0017](../adr/0017-byo-secrets-intake.md).

### Actions

New actions live in `portal/plugins/scaffolder-forge-actions/src/actions/byo/`. Each has zod
inputs, is idempotent, supports dry-run, and never logs secret inputs.

| Action | What it does |
|---|---|
| `forge:repo:analyze` | Detects the stack (Dockerfile, `package.json` dependencies such as `vite` and `@module-federation/*`, `pyproject.toml`, workspace markers). Prefills port, Dockerfile and kind. |
| `forge:byo:secret-refs` | Checks that the referenced Secrets exist. In cloud mode, adds the ExternalSecret. |
| `forge:byo:repo-credentials` | Writes the Argo CD repository Secret, scoped to the team project |
| `forge:byo:build` | Submits a Workflow from the `forge-build` WorkflowTemplate and returns a UI link |
| `forge:byo:sign-image` | For "use my image": pulls by digest, runs Trivy and Syft, and signs |
| `forge:byo:catalog-entity` | Adds or updates the catalog entity in the Forge-side catalog file (PR) |
| `forge:byo:remove-app` | Offboarding: deletes the GitOps folder (PR), Secrets, dashboard and catalog entity |

`forge:gitops:add-app` is generalised. It gets a git-host driver:

| Host | Driver |
|---|---|
| GitHub | Octokit, as today. Opens a PR. |
| GitLab, Bitbucket | Backstage `ScmIntegrations`. Opens an MR or PR. |
| Any other host | `isomorphic-git` branch push. The team merges it. |

`buildByoValues()` sits next to `buildValues()` in `gitopsFiles.ts`. It reuses `deepMerge`.

Two existing pieces are reused:

- `forge:grafana:create-dashboard`, with a new template `observability/dashboards/byo-service.json` (Traefik RED, pod resources, Loki logs, probe status)
- `forge:keycloak:create-client`, when the Keycloak fallback is ticked

## 5. Builds

Brought-in repos are built in the cluster, with no CI in the team's repo. See
[ADR 0016](../adr/0016-in-cluster-builds-argo-workflows-buildkit.md).

```mermaid
flowchart LR
  user["Portal user"] --> form["Portal form: byo-app template"]
  form --> secrets["Secrets endpoint POST /api/forge-secrets/#lt;team#gt;/#lt;name#gt;"]
  secrets --> k8s["K8s Secret in #lt;team#gt;-dev (local)"]
  secrets --> sm["AWS Secrets Manager + ExternalSecret (cloud)"]
  form --> gitops["Team GitOps repo: PR or branch"]
  gitops --> appset["ApplicationSet #lt;team#gt;-apps"]
  appset --> dev["#lt;team#gt;-dev namespace"]
  form --> build["forge-build Workflow (Build and deploy button)"]
  poll["CronWorkflow forge-poll (git ls-remote every 5 min)"] --> build
  build --> registry["Team registry"]
  build --> cosign["Cosign signature (Forge key)"]
  registry --> kyverno["Kyverno admission in #lt;team#gt;-prod"]
  cosign --> kyverno
```

The `forge-build` WorkflowTemplate runs these steps:

1. Clone the repo with the team's token or SSH key
2. Build with rootless BuildKit. If the repo has no Dockerfile, use the Forge stack Dockerfile. Frontends are built once per environment, with that environment's `VITE_*` build args.
3. Trivy gate: no CRITICAL vulnerability that has a fix
4. Syft SBOM attestation
5. Cosign signature with Forge's key
6. Push to the team registry
7. Write the new `image.tag` and digest to `dev/<name>/values.yaml`. In dev this is a direct commit, as CI does today. The first registration opens a PR.

Other parts of the build design:

- **Triggers.** A "Build & deploy" button in the portal, and a CronWorkflow `forge-poll` every 5 minutes. It runs `git ls-remote` per registered app and submits `forge-build` when the head changes. A webhook trigger is a stretch item.
- **Stack Dockerfiles.** Kept in `infra/platform/builds/dockerfiles/`: `node-service`, `python-service` and `static-spa`. They are used only at build time. They are never added to the team's repo.
- **Signing key.** A key pair in a Secret, generated by `scripts/bootstrap.sh` (local), or an AWS KMS key (cloud).
- **Kyverno.** `infra/platform/kyverno/verify-images.yaml` gains a key-based attestor for BYO namespaces, next to the keyless one for golden paths.
- **Kaniko** is not used. Its upstream project was archived in 2025.
- **npm token.** It is a BuildKit secret mount (`RUN --mount=type=secret`). It never ends up in an image layer.

Per-environment frontend builds mean a micro-frontend shell is built once for dev and once for
prod, with the remote URLs of that environment. The `VITE_*` values are public once bundled, so
they can never hold secrets. See [Security](security.md).

## 6. Promotion to prod

1. On the entity page, the "Promote" button runs `forge:byo:sign-image` if the image is "use my image" and not yet signed.
2. Frontends get a prod build first.
3. The portal opens a PR or branch that adds `prod/<name>/` to the team's GitOps repo.
4. The team merges it. That merge is the manual gate.
5. Argo CD syncs `<team>-prod`. Kyverno refuses any digest that Forge did not sign.

This follows [ADR 0012](../adr/0012-promotion-and-canary-rollouts.md) for golden paths.

## 7. Monitoring baseline

The app's code does not change. The baseline is the same for every brought-in app.

| Signal | Source | Change needed |
|---|---|---|
| RED metrics per route | Traefik ServiceMonitor (`infra/bootstrap/platform-apps/templates/10-traefik.yaml`). Check that its service labels give per-app series. | None |
| Logs | Alloy ships pod logs to Loki (`41-alloy.yaml`) | None |
| CPU, memory, restarts | kube-prometheus-stack | None |
| Health probe | New `prometheus-blackbox-exporter` (`32-blackbox-exporter.yaml`), with one `Probe` per app from the chart | None |
| App `/metrics` | ServiceMonitor, only if the app declares `metrics.path` | Optional |

Alerts are PrometheusRules per team: probe down, 5xx ratio, p95 latency and restart loop.

Before each new platform add-on is added, its memory use is measured on the laptop.

## Diagram notes

The diagram uses Mermaid, like the other architecture pages. Angle brackets in node labels are
written as `#lt;` and `#gt;` so the Mermaid parser does not read them as HTML.
