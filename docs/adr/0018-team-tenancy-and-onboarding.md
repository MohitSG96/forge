# 0018. Team tenancy and onboarding

- **Status:** Proposed
- **Date:** 2026-12-21

## Context
Today one AppProject accepts only the Forge org's repos, and one ApplicationSet reads one GitOps
repo ([ADR 0007](0007-service-delivery-gitops-repo.md)). Many teams in one cluster need isolation:
their repos, namespaces, network access and resources must stay separate. A team's GitOps repo may
be on GitHub, GitLab, Bitbucket or another host ([design](../byo/design.md) §2).

## Decision
1. **A team file in the Forge config repo.** `teams/<team>.yaml` holds the GitOps repo URL, the
   allowed source repo patterns, the registry and a quota size. A portal action opens a PR, and the
   platform team merges it. Onboarding is gated by review.
2. **Per team, Argo CD gets an AppProject `<team>` and an ApplicationSet `<team>-apps`.** The project's
   source repos are the team's patterns and the Forge chart repo. Its destinations are the team's
   namespaces.
3. **Namespaces `<team>-dev`, `<team>-prod` and `<team>-build`,** each with a ResourceQuota and LimitRange.
4. **NetworkPolicy: ingress default deny,** allowing Traefik, monitoring and the same namespace.
   **Egress is open,** so apps can reach their own databases and external services.
5. **The GitOps repo is chosen per registration.** On GitHub, GitLab and Bitbucket, Forge opens a PR
   or MR. On other hosts it pushes a branch for the team to merge. Prod changes always go through review.
6. **Repo credentials are per team.** Argo CD repository Secrets are labelled with the team project,
   so only that project can use them.
7. **Portal permissions follow team membership** (Keycloak group).

## Alternatives considered
- **One shared AppProject for all teams.** Simpler to run. Rejected: one team's app could deploy into
  another team's namespace, and one project's credentials would be usable by all.
- **Strict egress (allow-list only).** Stronger isolation. Rejected for now: each brought app has its
  own external dependencies, and an allow-list per app is a separate onboarding step. Revisit once
  apps list their dependencies.
- **Namespace per app.** Finer isolation. Rejected: it multiplies namespaces, quotas and NetworkPolicies
  without a clear gain for a team-sized boundary.

## Consequences
- Onboarding a team needs one PR and one merge by the platform team.
- Egress is open, so a compromised app can reach external hosts. Ingress rules limit what can reach it.
- Each team needs a quota size chosen up front. Changing it is a PR to the team file.
- The per-team chart `infra/platform/byo-team/` and its ApplicationSet become platform code to maintain.
