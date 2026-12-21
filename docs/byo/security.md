# BYO security

- **Status:** Proposed. Planned for weeks 7 to 12. Nothing here is built yet.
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

Secret values never go through the scaffolder task. The portal has a separate backend route,
`POST /api/forge-secrets/:team/:name`:

1. The portal user must belong to the team (Keycloak group).
2. The values go straight to the storage backend (below).
3. Nothing is logged, and nothing is returned.
4. The response is a reference name, for example `acme-users-dev-db`. The template receives only
   that name.

### Why not scaffolder secret fields

Scaffolder task secrets are stored in the Backstage task database together with the task. Secret
values can then show up in other places. The Backstage advisory
[CVE-2026-106499](https://access.redhat.com/security/cve/CVE-2026-106499) covers secret-derived values
exposed in scaffolder task logs. Earlier advisories covered similar leaks:
[CVE-2026-32237](https://nvd.nist.gov/vuln/detail/CVE-2026-32237) (dry-run responses) and
[CVE-2026-29184](https://nvd.nist.gov/vuln/detail/CVE-2026-29184) (log redaction bypass). The
separate endpoint keeps values out of the task entirely.

## Storage

| Environment | Where the value lives | How it reaches the app |
|---|---|---|
| Local (kind) | K8s Secret in `<team>-dev` or `<team>-prod` | Mounted through `envFromSecret` |
| Cloud (EKS) | AWS Secrets Manager (KMS-encrypted) | ExternalSecret syncs it into a K8s Secret |

Values are never read back. The portal shows the reference name, the key names and the date the
value was set. It never shows the value. To change a value, the user enters it again (rotation).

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
- **Admission.** Kyverno in `<team>-prod` admits only digests with a Forge key signature. An
  unsigned digest is refused.

Keyless signing needs GitHub's OIDC issuer, so it does not work for every git host. That is why
brought images use a key.

## Tenancy guardrails

| Guardrail | Effect |
|---|---|
| AppProject per team | A team's apps can use only its own repos and namespaces |
| Namespaces `<team>-dev`, `<team>-prod`, `<team>-build` | Separate per team and per environment |
| NetworkPolicy | Ingress is denied by default. It is allowed from Traefik, monitoring and the same namespace. Egress is open, so apps can reach their databases and the internet. |
| ResourceQuota and LimitRange | Caps CPU, memory and object counts per team |
| Portal permissions | A user acts only on the teams they belong to (Keycloak group) |
| Argo CD repo credentials | Labelled with the team project, so one team cannot use another's |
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
file by mistake.

## Audit

- The scaffolder task log records who registered or changed which app, and when.
- Secret values are never written to the task log.

## Related

- [Bring your own apps](index.md)
- [Contract](contract.md)
- [Design](design.md)
