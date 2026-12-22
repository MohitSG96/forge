# Team files

One file per onboarded team: `teams/<team>.yaml`. A merged PR that adds a file onboards the team
([ADR 0018](../docs/adr/0018-team-tenancy-and-onboarding.md)); the `byo-teams` ApplicationSet
renders `infra/platform/byo-team` for it. Files named `*.example.yaml` are ignored.

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | Team name, a DNS label (lowercase letters, digits, `-`; at most 30), not starting with `byo-` and without `--`. Namespaces are `byo-<name>-dev`, `byo-<name>-prod`, `byo-<name>-build`; the AppProject is `byo-<name>`; Applications are `<name>--<app>-<env>`. Team hosts are `<name>.<domain>` and `*.<name>.<domain>`. Must match the file name (`make lint` checks it). |
| `gitopsRepoURL` | yes | The team's GitOps repo, an exact URL without wildcards, unique across team files. Its `<env>/<app>/config.yaml` files become Applications (`name` must not contain `--`). |
| `sourcePatterns` | yes | Repo URL patterns the team's Applications may use as sources. The host and the org must be literal; only what follows may use `*` (for example `https://github.com/acme-corp/*`). `https://*` and `https://github.com/*` are rejected. |
| `registry` | no | The team's OCI registry, recorded on the namespaces. |
| `quota` | no | `small` (default), `medium` or `large`; sets ResourceQuota per namespace. |

The GitOps repo itself is also a source. Namespaces are never deleted when a team file is removed (`Delete=false`); remove them by hand.
