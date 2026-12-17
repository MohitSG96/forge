# 0003. Traefik instead of Ingress-NGINX

- **Status:** Accepted
- **Date:** 2026-12-17

## Context
The design names Ingress-NGINX (with optional KrakenD) as the gateway. The
`kubernetes/ingress-nginx` project was retired and its repository archived on 2026-03-23; the
last release is controller v1.15.1 and it receives no further security fixes. A platform whose
point is "the secure, standard way" should not start on an unmaintained edge component.

## Decision
Use **Traefik** (official Helm chart) as the ingress controller, with IngressClass `traefik`.
Platform charts (Argo CD, Keycloak, Grafana, Backstage) and scaffolded services use standard
`Ingress` resources. On kind, Traefik runs on the `ingress-ready=true` node with hostPorts
80/443, matching `infra/kind/cluster.yaml`. KrakenD stays an optional API gateway behind it.

## Alternatives considered
- **Keep ingress-nginx v1.15.1:** works for a laptop demo, but archived and unpatched.
- **Envoy Gateway:** Gateway API only; every platform chart's Ingress would need converting
  to HTTPRoutes, which costs time without changing what the demo shows.
- **NGINX Gateway Fabric:** keeps NGINX, but also Gateway API only.

## Consequences
- Traefik also implements Gateway API, so scaffolded services can move to `HTTPRoute` later
  without changing controller (would be a new ADR and a service-contract change).
- Ingress annotations must be Traefik-flavoured or controller-neutral; no `nginx.ingress.*`.
- Interview point: why the design changed, and how the platform absorbed it in one place.
