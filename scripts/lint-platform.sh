#!/usr/bin/env bash
# Offline checks for the platform manifests (no cluster needed). Run by `make lint`.
#   - helm lint on the in-repo charts
#   - render platform-apps, then render every upstream chart it references with the exact
#     values Argo CD will pass (catches schema errors such as unknown Traefik keys)
#   - kubeconform on everything (CRD-backed kinds without a schema are skipped)
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
KUBECONFORM=(kubeconform -strict -summary -ignore-missing-schemas
  -schema-location default
  -schema-location 'https://raw.githubusercontent.com/datreeio/CRDs-catalog/main/{{.Group}}/{{.ResourceKind}}_{{.ResourceAPIVersion}}.json')

echo "==> helm lint"
helm lint --quiet "$ROOT/infra/bootstrap/platform-apps" "$ROOT/infra/platform/keycloak" "$ROOT/infra/platform/portal"

echo "==> render platform-apps"
helm template platform "$ROOT/infra/bootstrap/platform-apps" > "$OUT/platform-apps.yaml"
"${KUBECONFORM[@]}" "$OUT/platform-apps.yaml"

echo "==> render in-repo sources"
helm template keycloak "$ROOT/infra/platform/keycloak" > "$OUT/keycloak.yaml"
helm template portal "$ROOT/infra/platform/portal" > "$OUT/portal.yaml"
"${KUBECONFORM[@]}" "$OUT/keycloak.yaml" "$OUT/portal.yaml" "$ROOT/infra/platform/cert-manager"

echo "==> render upstream charts with their Application values"
python3 -I - "$OUT/platform-apps.yaml" "$OUT" <<'EOF' > "$OUT/charts.tsv"
import sys, yaml, json, os
docs = [d for d in yaml.safe_load_all(open(sys.argv[1])) if d and d.get("kind") == "Application"]
for d in docs:
    src = d["spec"]["source"]
    if "chart" not in src:
        continue
    name = d["metadata"]["name"]
    values = os.path.join(sys.argv[2], f"{name}.values.yaml")
    with open(values, "w") as f:
        yaml.safe_dump(src.get("helm", {}).get("valuesObject", {}), f)
    print("\t".join([name, d["spec"]["destination"]["namespace"], src["repoURL"], src["chart"], str(src["targetRevision"]), values]))
EOF
# Charts are cached (pinned versions never change) and fetched with retries.
CACHE=${XDG_CACHE_HOME:-$HOME/.cache}/forge/charts
mkdir -p "$CACHE"
fetch_chart() { # repo chart version -> prints path to .tgz
  local tgz="$CACHE/$2-${3#v}.tgz" alt="$CACHE/$2-$3.tgz" i
  for f in "$tgz" "$alt"; do [[ -s $f ]] && { echo "$f"; return; }; done
  for i in 1 2 3 4; do
    if helm pull "$2" --repo "$1" --version "$3" -d "$CACHE" >/dev/null 2>&1; then
      for f in "$tgz" "$alt"; do [[ -s $f ]] && { echo "$f"; return; }; done
    fi
    echo "    fetch $2 $3 failed (attempt $i), retrying" >&2; sleep $(( i * 5 ))
  done
  return 1
}

while IFS=$'\t' read -r name ns repo chart version values; do
  printf '  %-26s %s %s\n' "$name" "$chart" "$version"
  tgz=$(fetch_chart "$repo" "$chart" "$version")
  helm template "$name" "$tgz" -n "$ns" -f "$values" \
    --kube-version 1.37.0 --api-versions monitoring.coreos.com/v1 \
    --api-versions monitoring.coreos.com/v1/ServiceMonitor --api-versions monitoring.coreos.com/v1/PodMonitor \
    > "$OUT/$name.rendered.yaml"
  "${KUBECONFORM[@]}" "$OUT/$name.rendered.yaml" | sed 's/^/    /'
done < "$OUT/charts.tsv"

echo "OK"
