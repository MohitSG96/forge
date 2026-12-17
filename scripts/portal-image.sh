#!/usr/bin/env bash
# Builds the Forge portal image and loads it into the kind cluster. Run by `make portal-image`
# (and by `make up` before bootstrap, since the Deployment never pulls: pullPolicy Never).
#   scripts/portal-image.sh [cluster-name] [image]
set -euo pipefail

CLUSTER=${1:-forge}
IMAGE=${2:-localhost/forge-portal:dev}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
ENGINE=${KIND_EXPERIMENTAL_PROVIDER:-podman}
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

cd "$ROOT/portal"
echo "==> yarn install (immutable)"
yarn install --immutable >/dev/null
echo "==> type-check and build the backend bundle (includes the frontend)"
yarn tsc
yarn build:backend >/dev/null
echo "==> $ENGINE build $IMAGE"
"$ENGINE" build -f packages/backend/Dockerfile -t "$IMAGE" .

echo "==> load into kind cluster '$CLUSTER'"
archive=$(mktemp --suffix=.tar)
trap 'rm -f "$archive"' EXIT
"$ENGINE" save "$IMAGE" -o "$archive"
kind load image-archive "$archive" --name "$CLUSTER"

# Same tag, new content: restart so the running pod picks it up (no-op on a fresh cluster).
if kubectl --context "kind-$CLUSTER" -n portal get deployment forge-portal >/dev/null 2>&1; then
  kubectl --context "kind-$CLUSTER" -n portal rollout restart deployment forge-portal
fi
echo "Done: $IMAGE"
