# 0017. Secrets for brought-in apps: a separate endpoint and no scaffolder secret fields

- **Status:** Proposed
- **Date:** 2026-12-21

## Context
Brought-in apps need credentials: git tokens, SSH keys, registry and npm tokens, `DATABASE_URL`,
and secret keys from a `.env` file. [ADR 0008](0008-scaffolder-actions-credentials.md) keeps Forge's
own credentials in config. Team credentials are entered by users, so they need an intake path.
Scaffolder task secrets are stored in the Backstage task database with the task. The advisory
[CVE-2026-106499](https://access.redhat.com/security/cve/CVE-2026-106499) covers secret-derived values
exposed in task logs, and earlier advisories covered dry-run responses and log redaction
([security](../byo/security.md)).

## Decision
1. **A portal backend route** `POST /api/forge-secrets/:team/:name` takes the values. The caller
   must belong to the team. The values go straight to a K8s Secret (local) or AWS Secrets Manager
   (cloud, synced by an ExternalSecret). Nothing is logged and nothing is returned.
2. **The scaffolder task carries reference names only.** The template receives a reference name
   such as `acme-users-dev-db`, never a value.
3. **Values are never read back.** The portal shows the reference, the key names and the date set.
   Rotation means entering the value again.
4. **`.env` files are parsed in the browser.** The browser suggests which keys are secret, and the
   user confirms. Plain keys go to `values.yaml`. Secret keys go to the endpoint. The file is not stored.
5. **Secret keys are refused for `VITE_*` names,** because those values are public in the bundle.
6. **Expiry dates** are stored with each token. The portal warns before they pass.

## Alternatives considered
- **Scaffolder secret fields.** The built-in way to take a secret in a template. Rejected: the value
  is stored with the task, and the advisories above show it can leak through logs and events.
- **Sealed Secrets.** Encrypts secrets for git. Rejected: values would still have to be typed
  somewhere first, and the sealed form would be committed to team GitOps repos.
- **OpenBao (Vault fork).** A full secrets manager. Rejected for now: it is another stateful service
  to run and operate. Secrets Manager covers cloud mode, and a K8s Secret covers local mode.

## Consequences
- The portal needs a route that takes secret values. It is the only place that does. It needs tests
  that show values never reach logs or outputs.
- Local mode stores secrets as plain K8s Secrets. Access to the cluster therefore controls them.
- Cloud mode depends on the External Secrets Operator and Secrets Manager permissions.
- A user who loses a value must enter it again. Forge cannot show it.
