#!/usr/bin/env bash
# Offline checks for the platform manifests (no cluster needed). Run by `make lint`.
#   - helm lint on the in-repo charts
#   - render platform-apps for kind and for cloud mode (ADR 0014), then render every upstream chart
#     they reference with the exact values Argo CD will pass (catches unknown Traefik keys)
#   - kubeconform on everything (CRD-backed kinds without a schema are skipped)
#   - kubeconform on in-repo CRD-backed manifests against schemas made from the pinned charts' CRDs
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
KUBECONFORM=(kubeconform -strict -summary -ignore-missing-schemas
  -schema-location default
  -schema-location 'https://raw.githubusercontent.com/datreeio/CRDs-catalog/main/{{.Group}}/{{.ResourceKind}}_{{.ResourceAPIVersion}}.json')

echo "==> helm lint"
helm lint --quiet "$ROOT/infra/bootstrap/platform-apps" "$ROOT/infra/platform/keycloak" "$ROOT/infra/platform/portal" \
  "$ROOT/infra/platform/aws"

echo "==> render platform-apps"
helm template platform "$ROOT/infra/bootstrap/platform-apps" > "$OUT/platform-apps.yaml"
# Cloud mode with placeholder IDs (the real ones come from Terraform outputs).
helm template platform "$ROOT/infra/bootstrap/platform-apps" \
  --set cloud.provider=aws,cloud.clusterName=forge,cloud.region=us-east-1,cloud.vpcId=vpc-0123456789abcdef0 \
  --set-string 'cloud.ingress.subnets=subnet-a\,subnet-b,cloud.ingress.eipAllocations=eipalloc-a\,eipalloc-b' \
  --set 'cloud.ingress.sourceRanges={192.0.2.10/32}' \
  --set services.enabled=false,portal.image.repository=123456789012.dkr.ecr.us-east-1.amazonaws.com/forge-portal \
  --set-string portal.image.tag=0123456789ab > "$OUT/platform-apps-aws.yaml"
"${KUBECONFORM[@]}" "$OUT/platform-apps.yaml" "$OUT/platform-apps-aws.yaml"

echo "==> render in-repo sources"
helm template keycloak "$ROOT/infra/platform/keycloak" > "$OUT/keycloak.yaml"
helm template portal "$ROOT/infra/platform/portal" > "$OUT/portal.yaml"
helm template aws "$ROOT/infra/platform/aws" > "$OUT/aws-platform.yaml"
"${KUBECONFORM[@]}" "$OUT/keycloak.yaml" "$OUT/portal.yaml" "$ROOT/infra/platform/cert-manager"

echo "==> render upstream charts with their Application values"
python3 -I - "$OUT" "$OUT/platform-apps.yaml" "$OUT/platform-apps-aws.yaml" <<'EOF' > "$OUT/charts.tsv"
import sys, yaml, json, os
seen = {}
for path in sys.argv[2:]:
  for d in [d for d in yaml.safe_load_all(open(path)) if d and d.get("kind") == "Application"]:
    src = d["spec"]["source"]
    if "chart" not in src:
        continue
    # Cloud mode reuses most apps unchanged; render a chart again only if its values differ.
    key = json.dumps([src["chart"], src.get("helm", {})], sort_keys=True)
    if key in seen:
        continue
    seen[key] = True
    name = d["metadata"]["name"]
    if os.path.exists(os.path.join(sys.argv[1], f"{name}.values.yaml")):
        name += "-aws"  # same app, cloud-mode values (traefik)
    values = os.path.join(sys.argv[1], f"{name}.values.yaml")
    with open(values, "w") as f:
        yaml.safe_dump(src.get("helm", {}).get("valuesObject", {}), f)
    print("\t".join([name, d["spec"]["destination"]["namespace"], src["repoURL"], src["chart"], str(src["targetRevision"]), values]))
EOF
# shellcheck source=lib/charts.sh
source "$(dirname "$0")/lib/charts.sh"

while IFS=$'\t' read -r name ns repo chart version values; do
  printf '  %-26s %s %s\n' "$name" "$chart" "$version"
  tgz=$(fetch_chart "$repo" "$chart" "$version")
  helm template "$name" "$tgz" -n "$ns" -f "$values" \
    --kube-version 1.37.0 --api-versions monitoring.coreos.com/v1 \
    --api-versions monitoring.coreos.com/v1/ServiceMonitor --api-versions monitoring.coreos.com/v1/PodMonitor \
    > "$OUT/$name.rendered.yaml"
  "${KUBECONFORM[@]}" "$OUT/$name.rendered.yaml" | sed 's/^/    /'
done < "$OUT/charts.tsv"

# Platform manifests for CRD-backed kinds (Kyverno policies, Argo Rollouts analysis, trust-manager
# Bundle) are checked against JSON schemas made from the CRDs of the pinned charts above, so they
# are validated against the exact API version Argo CD installs instead of being skipped.
echo "==> in-repo manifests against the pinned charts' CRDs"
python3 -I - "$OUT/schemas" "$OUT"/*.rendered.yaml <<'EOF'
import json, os, sys, yaml
out = sys.argv[1]

def strict(s):
    """openapi2jsonschema --strict: closed objects, int-or-string and nullable as JSON Schema."""
    if not isinstance(s, dict):
        return s
    s = dict(s)
    if "properties" in s:
        s["properties"] = {k: strict(v) for k, v in s["properties"].items()}
    for key in ("items", "additionalProperties", "not"):
        if isinstance(s.get(key), dict):
            s[key] = strict(s[key])
    for key in ("allOf", "anyOf", "oneOf"):
        if key in s:
            s[key] = [strict(x) for x in s[key]]
    if s.pop("x-kubernetes-int-or-string", False):
        s.pop("type", None)
        s["anyOf"] = [{"type": "integer"}, {"type": "string"}]
    if s.pop("nullable", False) and isinstance(s.get("type"), str):
        s["type"] = [s["type"], "null"]
    if ("properties" in s and "additionalProperties" not in s
            and not s.get("x-kubernetes-preserve-unknown-fields")):
        s["additionalProperties"] = False
    return s

# Some CRDs have a key "=", which PyYAML reads as the YAML 1.1 "value" tag.
yaml.SafeLoader.add_constructor("tag:yaml.org,2002:value", yaml.SafeLoader.construct_yaml_str)

count = 0
for path in sys.argv[2:]:
    for doc in yaml.safe_load_all(open(path)):
        if not doc or doc.get("kind") != "CustomResourceDefinition":
            continue
        spec = doc["spec"]
        for v in spec["versions"]:
            schema = v.get("schema", {}).get("openAPIV3Schema")
            if not schema:
                continue
            d = os.path.join(out, spec["group"])
            os.makedirs(d, exist_ok=True)
            with open(os.path.join(d, f"{spec['names']['kind'].lower()}_{v['name']}.json"), "w") as f:
                json.dump(strict(schema), f)
            count += 1
print(f"  {count} CRD schemas from the rendered charts")
EOF
# No -ignore-missing-schemas here: every kind in these folders must have a schema.
kubeconform -strict -summary -schema-location default \
  -schema-location "$OUT/schemas/{{.Group}}/{{.ResourceKind}}_{{.ResourceAPIVersion}}.json" \
  "$ROOT/infra/platform/kyverno" "$ROOT/infra/platform/rollouts" "$ROOT/infra/platform/trust" \
  "$OUT/aws-platform.yaml" | sed 's/^/    /'

echo "OK"
