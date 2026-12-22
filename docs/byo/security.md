# BYO security

- **Status:** Proposed. Planned for weeks 7 to 12. Week 7 code is on branch
  `week-7-byo-foundation`, not merged. The CEL policies and the IAM policy are not yet tested on a
  cluster or in AWS.
- **Decisions:** [ADR 0017](../adr/0017-byo-secrets-intake.md) (secrets),
  [ADR 0018](../adr/0018-team-tenancy-and-onboarding.md) (tenancy),
  [ADR 0019](../adr/0019-portal-health-cards-and-grafana-viewer-token.md) (portal health)
- **Existing rules:** [ADR 0008](../adr/0008-scaffolder-actions-credentials.md) (scaffolder
  credentials), [ADR 0011](../adr/0011-supply-chain-signing-and-admission.md) (signing and admission)

## Git credentials

| Use | Credential | Scope |
|---|---|---|
| Read source | Username and access token, or SSH deploy key with a pinned known_hosts entry | Read-only |
| Write GitOps | A separate token or GitHub App for the team's GitOps repo | Contents and pull requests on that repo only |
| Argo CD pull | Repository Secret in `argocd`, labelled with the team project | Read-only, usable only by that project |

- **No account passwords.** Forge never asks for a password. Most git hosts no longer accept
  account passwords over HTTPS, and a password would grant the whole account, not one repo.
- **Read and write are separate.** The source credential cannot push. The GitOps credential
  cannot read anything but the GitOps repo.
- **Known hosts are pinned.** For SSH, the form takes the host key, and the clone fails when it
  does not match.

## Secrets endpoint

Secret values never go through the scaffolder task. The portal has a separate backend plugin
(`portal/plugins/forge-secrets-backend`) with two routes:

| Route | Does |
|---|---|
| `POST /api/forge-secrets/:team/:name?env=dev\|prod` | Stores the values. The body is only `{values}`. `env` defaults to `dev`. |
| `GET /api/forge-secrets/:team/:name/status?env=dev\|prod` | Returns `{exists, updatedAt}` only |

1. The caller must be a direct member of the catalog group `group:default/<team>` (no inheritance
   from child groups). Members of the platform group may write for any team.
2. The values go straight to the storage backend (below).
3. Nothing is logged. No values are returned.
4. The POST response is `{reference, keys, namespace}`. `reference` is the Secret name, for example
   `users`. The namespace is `byo-<team>-<env>`. The template receives only the name. The key names
   come back, so the form can show them.
5. The body is parsed by hand, so a parse error cannot echo the input. A canary test checks that
   values never reach logs, errors or responses.

### Storage

| Environment | Where the value lives | How it reaches the app |
|---|---|---|
| Local (kind) | K8s Secret `<name>` in namespace `byo-<team>-<env>` | Mounted through `envFromSecret` |
| Cloud (EKS) | One Secrets Manager entry, id `<prefix>/byo-<team>-<env>/<name>`, holding the whole secret as one JSON object (KMS-encrypted) | An ExternalSecret with `dataFrom.extract` syncs it into a K8s Secret |

**Local.** The store refuses (409) to overwrite a Secret that lacks the label
`app.kubernetes.io/managed-by: forge-secrets`. A Secret that another tool owns is never replaced.
A ValidatingAdmissionPolicy (`infra/platform/kyverno/portal-secrets-vap.yaml`) limits the portal
ServiceAccount's Secret writes in byo namespaces to Forge-labelled Opaque Secrets:

- CREATE needs the label.
- UPDATE needs the old object to carry the label, and the label must stay on the new object.

**Cloud.**

- The AWS store describes the secret first and refuses (409) unless it carries the tag
  `app.kubernetes.io/managed-by=forge-secrets`. The two tag keys `app.kubernetes.io/managed-by`
  and `forge.dev/team` are set when the secret is created. The create race is handled.
- The pod identity has these permissions, all scoped to `<prefix>/byo-*/*`:
  - `DescribeSecret` on `<prefix>/byo-*/*`, without a tag condition. A name that does not exist then
    returns "not found" rather than "access denied", so the store can tell create from update without
    reading any value.
  - `PutSecretValue`, only when the resource has the tag `managed-by` (`aws:ResourceTag` condition)
  - `CreateSecret` and `TagResource`, only when the request carries the `managed-by` tag
    (`aws:RequestTag`), limited to the two tag keys (`aws:TagKeys`) and to the `secretsmanager:Name` condition
  - No `GetSecretValue`, so the portal cannot read values back.
  - KMS permissions only when a key variable is set.
- The config keys are under `forge.secrets.*`: `store`, `platformGroup`, `teamPattern`, `maxKeys`,
  `maxBytes` and `aws.prefix`. The environment variables are `FORGE_SECRETS_STORE` and
  `FORGE_SECRETS_PREFIX`.

Values are never read back. The status route shows only whether a value exists and when it was
set. Key names are shown; values never are. To change a value, the user enters it again (rotation).

## Env files

The `.env` intake works in the browser:

1. The user pastes or uploads a `.env` file, per app and per environment.
2. The browser parses it and suggests which keys are secrets (for example `*PASSWORD*`,
   `*TOKEN*`, `*SECRET*`, `*KEY*`, and `DATABASE_URL`).
3. The user confirms each classification.
4. Plain keys go to `values.yaml` under `env`. Secret keys go through the secrets endpoint.
5. The file itself is not stored and not sent to the server.

`VITE_*` keys are built into the browser bundle, so they are public. The form refuses any
secret-classified key for a `VITE_*` name.

## Expiry and rotation

- Each token has an expiry date stored with its reference.
- The portal warns before the date. The warnings are part of week 12.
- Rotation is re-entering the value through the same endpoint. The old value is replaced.

## Image signing for brought images

- **Golden paths** keep keyless signing from Forge's GitHub Actions CI ([ADR 0011](../adr/0011-supply-chain-signing-and-admission.md)).
- **Build from repo** signs during the build, with Forge's key (Cosign key pair, or AWS KMS in cloud).
- **Use my image** is pulled by digest, scanned with Trivy, given a Syft SBOM, and signed with
  Forge's key in the team's registry. Nothing is rebuilt.
- **Admission.** Kyverno in `byo-<team>-prod` admits only digests with a Forge key signature. An
  unsigned digest is refused.

Keyless signing needs GitHub's OIDC issuer, so it does not work for every git host. That is why
brought images use a key.

## Tenancy guardrails

| Guardrail | Effect |
|---|---|
| AppProject per team | Named `byo-<team>`, so a team file cannot overwrite `default` or `services`. A team's apps can use only its own repos and namespaces. The cluster-scoped whitelist is empty. It blacklists NetworkPolicy, ResourceQuota, LimitRange, Role and RoleBinding, so a team cannot remove its own default deny or quota, and cannot create RBAC. |
| Golden-path `services` project | Denies the `!byo-*` namespaces and blacklists NetworkPolicy, Role and RoleBinding. The deny covers the in-cluster server URL only. |
| Namespaces `byo-<team>-dev`, `byo-<team>-prod`, `byo-<team>-build` | Separate per team and per environment. Labelled `app.kubernetes.io/managed-by: forge-byo-team` and `forge.dev/team`. |
| Team names | Cannot start with `byo-` or contain `--`. The chart fails if a release name contains `--`. |
| Hosts | `ingress.host` must be `<team>.<domain>` or end with `.<team>.<domain>`. The issuer is pinned by the platform. The Kyverno policy `forge-byo-hosts` covers IngressRoute, IngressRouteTCP (`HostSNI` inside the team domain; `HostSNI(`*`)` rejected), Ingress, Gateway API HTTPRoute and TLSRoute (`spec.hostnames` required, inside the team domain), and Certificate. It is not yet tested live. |
| NetworkPolicy | Ingress is denied by default. It is allowed from Traefik, monitoring and the same namespace. A second policy, `forge-cnpg-operator`, lets the CloudNativePG operator reach `cnpg.io/cluster` pods on TCP 8000 (5432 is not opened; to be confirmed live). Egress is open, so apps can reach their databases and the internet. |
| Teams and RBAC | Teams cannot create Role or RoleBinding (blacklisted in the team project). The portal's own Role comes from the platform's `byo-team-<team>` Application. |
| ResourceQuota and LimitRange | Caps CPU, memory and object counts per team |
| Chart hardening | `ghcr-pull` is denied in `envFromSecret` and `imagePullSecrets`. The `ghcr-pull` copy policy skips byo namespaces. Analysis templates and arguments are restricted. `..` is rejected in paths. |
| Portal permissions | A user acts only on the teams they are a direct member of (catalog group `group:default/<team>`, synced from Keycloak). Group `platform` can act on any team. |
| Argo CD repo credentials | Labelled `project: byo-<team>`, so one team cannot use another's |
| Pod logs | The `kubernetes.proxy` permission is given to group `platform` only (see below) |

## Shared Grafana Viewer token

The portal's Grafana cards call Grafana through a GET-only proxy. The proxy uses one
service-account token with the Viewer role. [ADR 0019](../adr/0019-portal-health-cards-and-grafana-viewer-token.md)
records this trade-off.

- **Consequence.** Every portal user sees what the Viewer token sees, which can be more than
  their team's dashboards.
- **Limits.** The token stays in the portal backend. The proxy allows GET only. The token has
  no write role.

## Pod logs

Pod logs can contain secrets that an app printed. The Kubernetes tab's log view therefore needs
the `kubernetes.proxy` permission. That permission goes to Keycloak group `platform` only.

## npm tokens

An npm token for a private registry is a BuildKit secret mount
(`RUN --mount=type=secret`). It is read during the build and is never written to an image layer.

## Checks in CI

A Kyverno CLI check runs in CI on each values change. It rejects plaintext `env` values whose
key names match `*PASSWORD*` or `*TOKEN*`. This catches a secret that was pasted into a values
file by mistake. `scripts/lib/check-teams.py` checks team files in `make lint`.

## Audit

- The scaffolder task log records who registered or changed which app, and when.
- Secret values are never written to the task log.

## Known limits

These are open risks in the week-7 design. Each one is accepted or tracked, not solved.

- **Portal read gap.** RBAC cannot filter Secrets by label. The portal can still `get` any Secret in
  byo namespaces, and it mounts an API token (`automountServiceAccountToken: true`). The VAP limits
  writes, not reads. This is accepted for now.
- **Policies untested live.** The CEL ValidatingPolicies (`forge-byo-hosts`, the Secret VAP) and the
  deny entries in the `services` project have not been run against a cluster.
- **No per-run prod gate yet.** Until weeks 9 to 11, the prod ApplicationSet tracks the team's HEAD.
  BYO images are not verified in prod until then.
- **Negation covers one URL.** The `services` project's `!byo-*` deny covers the in-cluster server URL
  only. Another cluster registered in Argo CD is not covered.
- **IAM tag behaviour is unconfirmed live.** The tag conditions (`aws:ResourceTag` on `PutSecretValue`,
  `aws:RequestTag` and `aws:TagKeys` on `CreateSecret` and `TagResource`) and the open `DescribeSecret`
  have not been tested against AWS.
- **CNPG port is unconfirmed live.** The `forge-cnpg-operator` NetworkPolicy opens TCP 8000 only. Whether
  the operator needs 5432, or any other port, is to be confirmed on a cluster.

## Related

- [Bring your own apps](index.md)
- [Contract](contract.md)
- [Design](design.md)
