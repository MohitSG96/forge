---
name: local-platform
description: Bring up, inspect, debug and tear down the local Forge platform on kind (Podman). Use when running make up / make down, when a platform component (Argo CD, Traefik, cert-manager, Keycloak, Prometheus, Grafana, Loki, portal) is not healthy, when an ingress host does not answer, or when the kind cluster fails to create.
---

# Local platform (kind on Podman)

## Commands
| Goal | Command |
|---|---|
| Check prerequisites | `make doctor` |
| Create cluster + bootstrap | `make up` |
| Delete cluster (asks first) | `make down` |
| Run the demo flow | `make demo` |

Cluster name `forge`, config `infra/kind/cluster.yaml`, kube context `kind-forge`.
Always pass `--context kind-forge` (or check `kubectl config current-context`) before acting.

## Bring-up order (what `make up` does)
1. `scripts/check-prereqs.sh`
2. `kind create cluster --config infra/kind/cluster.yaml` (skipped if it exists)
3. Install Argo CD with Helm (only Helm-installed component)
4. Apply `infra/bootstrap/root-app.yaml`; Argo CD syncs everything else by sync wave:
   wave 0 traefik + cert-manager, wave 1 postgres + keycloak, wave 2 kube-prometheus-stack + loki,
   wave 3 portal
5. Print URLs and how to read the generated admin passwords

## Health triage, in this order
1. `kubectl --context kind-forge get nodes` (Ready?)
2. `kubectl get applications -n argocd` (anything not Synced/Healthy?)
   then `kubectl describe application <name> -n argocd` and read `status.conditions`
3. `kubectl get pods -A | grep -vE 'Running|Completed'`, then `kubectl describe pod` /
   `kubectl logs --previous`
4. Ingress: `kubectl get ingress -A`, then `curl -skI https://<host>`. If nothing answers on
   80/443, check the Podman port mapping (below) before touching ingress config.

## Known Podman/kind issues
- **Provider:** `export KIND_EXPERIMENTAL_PROVIDER=podman` (the Makefile sets it).
- **Rootless ports 80/443:** needs `sysctl net.ipv4.ip_unprivileged_port_start` <= 80.
  Fix (user must run, needs sudo): `sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80`
  and persist in `/etc/sysctl.d/`. Ask the user; don't run sudo yourself.
- **cgroup delegation (rootless):** if the node fails to boot, systemd user delegation for
  cpu/cpuset/io/memory/pids may be missing; see the kind "rootless" docs.
- **Too many open files / inotify:** raise `fs.inotify.max_user_watches` and
  `max_user_instances` (user runs sudo).

## Rules
- Never `kubectl delete` platform namespaces or `kind delete cluster` without asking.
- Fixes go into git (values, manifests, scripts), not only into the live cluster.
