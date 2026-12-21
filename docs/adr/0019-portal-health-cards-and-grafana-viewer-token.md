# 0019. Portal health cards and the shared Grafana Viewer token

- **Status:** Proposed
- **Date:** 2026-12-21

## Context
A team needs to see whether its app is healthy from the app's entity page in the portal. The
information lives in several places: pods (Kubernetes), sync state (Argo CD), alerts and dashboards
(Grafana), and logs (Loki). Pod logs can hold secrets that the app printed ([security](../byo/security.md)).
Grafana has no per-user API tokens for the portal. Its declarative service accounts do not
cover this case ([ADR 0008](0008-scaffolder-actions-credentials.md) already uses one service account).

## Decision
1. **Entity page cards:** a Kubernetes tab; an Argo CD card (`argocd/app-selector`) for dev and
   prod; Grafana alert and dashboard cards; and a link card to Loki logs.
2. **Grafana cards go through a GET-only proxy** in the portal backend. The proxy uses one Grafana
   service-account token with the Viewer role. The token never reaches the browser.
3. **Pod logs (`kubernetes.proxy`) are limited to group `platform`.** Other teams see pod status
   but not logs.

## Alternatives considered
- **Each user's own Grafana login.** Per-user access. Rejected: every user would need a Grafana
  account, and the cards would have to work for each user's own session.
- **Editor token instead of Viewer.** More features. Rejected: the portal only reads.
- **No Grafana cards, only links.** Simplest, and no shared token. Rejected: the health view is the
  point of the entity page. Links are kept as a fallback in the logs card.

## Consequences
- Every portal user sees what the Viewer token sees. That can include dashboards and alerts outside
  their own team. This is accepted for now, and it is the main trade-off of this decision.
- The token is a secret. It is stored like other portal credentials, and it must be rotated when it expires.
- The GET-only proxy must reject any non-GET request. A test should check that.
- The `kubernetes.proxy` permission stays with group `platform`. Teams without it do not see pod logs
  from the portal. A per-team log view is not designed yet.
