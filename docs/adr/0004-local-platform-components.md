# 0004. Local platform components

- **Status:** Accepted
- **Date:** 2026-12-17

## Context
The design names Keycloak, PostgreSQL 16, kube-prometheus-stack, Grafana and Loki, but not how
they are installed or how logs reach Loki. The local platform must fit a 16 GB laptop (about
5 GB free while working) and come up with one command.

## Decision
- **Keycloak:** the official Keycloak operator (`keycloak-k8s-resources`) with a `Keycloak` CR
  and a `KeycloakRealmImport`. Secrets enter the realm through placeholders.
- **PostgreSQL:** the CloudNativePG operator; one `Cluster` per consumer (Keycloak now, the
  portal in week 2), with generated credentials.
- **Logs:** Grafana Alloy reads pod logs through the Kubernetes API and pushes to Loki
  (single-binary, filesystem storage).
- **Footprint:** single kind node, Alertmanager off, Prometheus retention 2 days, kind
  control-plane scrape targets off.
- **Ordering:** an app-of-apps Helm chart with sync waves, plus the Argo CD health check for
  `Application` resources so waves really wait.

## Alternatives considered
- Bitnami charts for Keycloak/PostgreSQL: Bitnami moved its free images to a legacy,
  unmaintained repository in 2025.
- codecentric `keycloakx` chart: fine, but realm-as-code would need keycloak-config-cli.
- Promtail: deprecated in favour of Alloy.

## Consequences
- `KeycloakRealmImport` only creates a realm; it never updates an existing one. Realm changes
  after the first import need keycloak-config-cli or a scaffolder action (week 4).
- In cloud mode PostgreSQL can move to RDS and Keycloak can be external; the apps only need
  connection details (see the discussion of an external-services profile, future ADR).
- Alloy runs as one replica, which is correct only on a single node; EKS needs a clustered
  DaemonSet.
