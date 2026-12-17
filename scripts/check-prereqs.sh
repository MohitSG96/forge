#!/usr/bin/env bash
# Checks the CLIs and host settings Forge needs. Exit 1 if a required tool is missing.
set -uo pipefail

required=(git make kind kubectl helm gh)
recommended=(terraform trivy cosign syft kubeconform actionlint node pnpm uv argocd)
missing=0

check() {
  local tool=$1 level=$2
  if command -v "$tool" >/dev/null 2>&1; then
    printf '  ok    %s\n' "$tool"
  else
    printf '  %-5s %s\n' "$level" "$tool"
    [[ $level == MISS ]] && missing=1
  fi
}

echo "Required:"
for t in "${required[@]}"; do check "$t" MISS; done
echo "Recommended:"
for t in "${recommended[@]}"; do check "$t" warn; done

echo "Container runtime:"
provider=${KIND_EXPERIMENTAL_PROVIDER:-docker}
if command -v "$provider" >/dev/null 2>&1; then
  printf '  ok    %s (kind provider)\n' "$provider"
else
  printf '  MISS  %s (kind provider)\n' "$provider"; missing=1
fi

if [[ $provider == podman ]] && podman info --format '{{.Host.Security.Rootless}}' 2>/dev/null | grep -q true; then
  port_start=$(sysctl -n net.ipv4.ip_unprivileged_port_start 2>/dev/null || echo 1024)
  if (( port_start > 80 )); then
    echo "  warn  rootless podman cannot bind 80/443 (ip_unprivileged_port_start=$port_start)."
    echo "        Fix: sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80"
  fi
fi

if (( missing )); then
  echo "Missing required tools. Install them, then re-run 'make doctor'." >&2
  exit 1
fi
echo "All required tools present."
