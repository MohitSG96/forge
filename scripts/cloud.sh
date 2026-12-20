#!/usr/bin/env bash
# Forge cloud mode on AWS (ADR 0014): Terraform (infra/terraform) for VPC/EKS/IAM, then the same
# bootstrap as kind. Run through make: cloud-plan, cloud-up, cloud-down, cloud-status.
#
#   scripts/cloud.sh plan     terraform plan (creates the state bucket if missing)
#   scripts/cloud.sh up       terraform apply, portal image to ECR, bootstrap the platform
#   scripts/cloud.sh down     remove load balancer and volumes, then terraform destroy
#   scripts/cloud.sh status   cluster, apps and URLs
#
# Environment:
#   AWS_REGION           default: aws configure get region, else us-east-1
#   FORGE_REVISION       branch/tag/SHA Argo CD tracks          default: the current branch
#   FORGE_AUTO_APPROVE   1 = apply/destroy without the terraform prompt
#   FORGE_API_CIDRS      CIDRs for the public Kubernetes API      default: this machine's address/32
# Needs: aws (logged in: `aws login`), terraform, kubectl, helm, podman.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
TF_DIR=$ROOT/infra/terraform
CMD=${1:-}
REGION=${AWS_REGION:-$(aws configure get region 2>/dev/null || true)}
REGION=${REGION:-us-east-1}
CONTEXT=forge-eks

log() { printf '\n==> %s\n' "$*"; }
tf() { terraform -chdir="$TF_DIR" "$@"; }
approve=(); [[ ${FORGE_AUTO_APPROVE:-} == 1 ]] && approve=(-auto-approve)

account() {
  local id
  if ! id=$(aws sts get-caller-identity --query Account --output text 2>/dev/null); then
    echo "AWS credentials are missing or expired: run 'aws login' (region $REGION)" >&2
    exit 1
  fi
  echo "$id"
}

# State bucket <forge-tfstate-ACCOUNT-REGION>: versioned, encrypted, private. Created once and
# kept by `down` (it holds only the state, a few KB).
init() {
  local acct bucket
  acct=$(account)
  bucket="forge-tfstate-${acct}-${REGION}"
  if ! aws s3api head-bucket --bucket "$bucket" --region "$REGION" 2>/dev/null; then
    log "Terraform state bucket $bucket"
    if [[ $REGION == us-east-1 ]]; then
      aws s3api create-bucket --bucket "$bucket" --region "$REGION" >/dev/null
    else
      aws s3api create-bucket --bucket "$bucket" --region "$REGION" \
        --create-bucket-configuration "LocationConstraint=$REGION" >/dev/null
    fi
    aws s3api put-public-access-block --bucket "$bucket" --public-access-block-configuration \
      BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
    aws s3api put-bucket-versioning --bucket "$bucket" --versioning-configuration Status=Enabled
    aws s3api put-bucket-encryption --bucket "$bucket" --server-side-encryption-configuration \
      '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
  fi
  tf init -input=false -reconfigure \
    -backend-config="bucket=$bucket" -backend-config="region=$REGION" >/dev/null
}

tf_vars() {
  local cidrs=${FORGE_API_CIDRS:-}
  if [[ -z $cidrs ]]; then
    cidrs="$(curl -fsS --max-time 10 https://checkip.amazonaws.com | tr -d '[:space:]')/32"
  fi
  printf -- '-var=region=%s\n-var=api_allowed_cidrs=%s\n' "$REGION" \
    "$(python3 -c 'import json,sys; print(json.dumps(sys.argv[1].split(",")))' "$cidrs")"
}

out() { tf output -raw "$1"; }

kubeconfig() {
  aws eks update-kubeconfig --region "$REGION" --name "$(out cluster_name)" --alias "$CONTEXT" >/dev/null
}

case $CMD in
  plan)
    init
    mapfile -t vars < <(tf_vars)
    tf plan -input=false "${vars[@]}"
    ;;

  up)
    init
    mapfile -t vars < <(tf_vars)
    log "terraform apply (VPC, EKS, IAM, Elastic IPs, ECR, Secrets Manager entries)"
    tf apply -input=false "${approve[@]}" "${vars[@]}"
    kubeconfig
    kubectl --context "$CONTEXT" get nodes

    log "Portal image -> ECR"
    repo=$(out portal_repository)
    aws ecr get-login-password --region "$REGION" | podman login --username AWS --password-stdin "${repo%%/*}" >/dev/null
    tag=$(git -C "$ROOT" rev-parse --short=12 HEAD)
    if [[ -n $(git -C "$ROOT" status --porcelain -- portal) ]]; then tag="$tag-dirty-$(date +%s)"; fi
    FORGE_PORTAL_PUSH="$repo:$tag" "$ROOT/scripts/portal-image.sh" "" localhost/forge-portal:dev

    log "Bootstrap the platform"
    values=$(mktemp) && trap 'rm -f "$values"' EXIT
    cat > "$values" <<EOF
services:
  enabled: false
portal:
  image:
    repository: $repo
    tag: "$tag"
cloud:
  provider: aws
  clusterName: $(out cluster_name)
  region: $REGION
  vpcId: $(out vpc_id)
  secretsPrefix: $(out secrets_prefix)
  ingress:
    eipAllocations: "$(out ingress_eip_allocations)"
    subnets: "$(out public_subnets)"
EOF
    FORGE_CLOUD=aws \
    FORGE_AWS_REGION=$REGION \
    FORGE_SECRETS_PREFIX=$(out secrets_prefix) \
    FORGE_DOMAIN=$(out domain) \
    FORGE_REVISION=${FORGE_REVISION:-$(git -C "$ROOT" rev-parse --abbrev-ref HEAD)} \
    FORGE_PLATFORM_VALUES=$values \
      "$ROOT/scripts/bootstrap.sh" "$CONTEXT"
    echo
    echo "  Trust the cloud CA (valid for *.sslip.io only): ${XDG_DATA_HOME:-$HOME/.local/share}/forge/cloud-ca/ca.crt"
    echo "  Tear down with: make cloud-down"
    ;;

  down)
    init
    if [[ -n $(tf state list 2>/dev/null | grep -m1 'module.eks.aws_eks_cluster') ]] && kubeconfig 2>/dev/null \
        && kubectl --context "$CONTEXT" get ns argocd >/dev/null 2>&1; then
      k() { kubectl --context "$CONTEXT" "$@"; }
      log "Remove the platform first: the load balancer and EBS volumes are not in Terraform"
      # Stop the root app from recreating what is deleted next.
      k -n argocd patch applications.argoproj.io platform --type json \
        -p '[{"op":"remove","path":"/spec/syncPolicy/automated"}]' >/dev/null 2>&1 || true
      # Everything but the load balancer controller, which must outlive Traefik's Service.
      for app in $(k -n argocd get applications.argoproj.io -o name | grep -v -e '/platform$' -e '/aws-load-balancer-controller$'); do
        k -n argocd delete "$app" --wait=false >/dev/null
      done
      echo "  waiting for LoadBalancer Services and volumes to go (10 min at most)"
      for _ in $(seq 1 60); do
        lbs=$(k get svc -A -o jsonpath='{range .items[?(@.spec.type=="LoadBalancer")]}{.metadata.name}{"\n"}{end}' | grep -c . || true)
        k delete pvc -A --all --wait=false >/dev/null 2>&1 || true
        pvs=$(k get pv --no-headers 2>/dev/null | grep -c . || true)
        (( lbs == 0 && pvs == 0 )) && break
        sleep 10
      done
      echo "  load balancers: ${lbs:-?}  volumes: ${pvs:-?}"
      (( lbs == 0 && pvs == 0 )) || { echo "  not everything is gone; check before destroying (make cloud-status)" >&2; exit 1; }
      k -n argocd delete applications.argoproj.io --all --wait=false >/dev/null 2>&1 || true
    fi
    log "terraform destroy"
    mapfile -t vars < <(tf_vars)
    tf destroy -input=false "${approve[@]}" "${vars[@]}"
    kubectl config delete-context "$CONTEXT" >/dev/null 2>&1 || true
    echo "  The state bucket stays (a few KB); delete it in S3 if Forge's cloud mode is no longer used."
    ;;

  status)
    init
    if ! tf state list 2>/dev/null | grep -q 'module.eks.aws_eks_cluster'; then
      echo "No cloud environment (Terraform state is empty)."; exit 0
    fi
    kubeconfig
    domain=$(out domain)
    echo "Cluster $(out cluster_name) ($REGION), domain $domain"
    kubectl --context "$CONTEXT" get nodes
    kubectl --context "$CONTEXT" -n argocd get applications.argoproj.io
    for app in portal argocd grafana keycloak; do printf '  https://%s.%s\n' "$app" "$domain"; done
    ;;

  *)
    sed -n '2,16p' "$0" >&2
    exit 2
    ;;
esac
