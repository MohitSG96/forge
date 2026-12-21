# Forge cloud mode (ADR 0014): VPC, EKS, IAM for the add-ons, a fixed public address for the
# ingress load balancer, an ECR repository for the portal image and the Secrets Manager
# entries External Secrets reads. The platform itself is installed by scripts/bootstrap.sh and
# Argo CD, exactly as on kind.
provider "aws" {
  region = var.region
  default_tags {
    tags = {
      Project   = "forge"
      ManagedBy = "terraform"
    }
  }
}

data "aws_availability_zones" "available" {
  state = "available"
  filter {
    name   = "opt-in-status"
    values = ["opt-in-not-required"]
  }
}

locals {
  azs = slice(data.aws_availability_zones.available.names, 0, 2)
}

# --- Network ----------------------------------------------------------------------------------
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "6.9.0"

  name = var.name
  cidr = var.vpc_cidr
  azs  = local.azs

  private_subnets = [for i, _ in local.azs : cidrsubnet(var.vpc_cidr, 4, i)]      # 10.40.0.0/20, 10.40.16.0/20
  public_subnets  = [for i, _ in local.azs : cidrsubnet(var.vpc_cidr, 8, 48 + i)] # 10.40.48.0/24, 10.40.49.0/24

  # One NAT gateway: a short-lived demo environment, not a highly available one.
  enable_nat_gateway = true
  single_nat_gateway = true

  public_subnet_tags  = { "kubernetes.io/role/elb" = "1" }
  private_subnet_tags = { "kubernetes.io/role/internal-elb" = "1" }
}

# --- Cluster ----------------------------------------------------------------------------------
module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "21.30.2"

  name               = var.name
  kubernetes_version = var.kubernetes_version
  enable_irsa        = false

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets

  endpoint_public_access       = true
  endpoint_public_access_cidrs = var.api_allowed_cidrs

  # The identity running Terraform becomes cluster admin through an EKS access entry.
  enable_cluster_creator_admin_permissions = true

  addons = {
    vpc-cni                = { before_compute = true }
    eks-pod-identity-agent = { before_compute = true }
    kube-proxy             = {}
    # scripts/bootstrap.sh adds a rewrite (*.<domain> -> Traefik) to the CoreDNS Corefile;
    # PRESERVE keeps it when the add-on is updated.
    coredns = { resolve_conflicts_on_update = "PRESERVE" }
    aws-ebs-csi-driver = {
      pod_identity_association = [{
        role_arn        = module.ebs_csi_pod_identity.iam_role_arn
        service_account = "ebs-csi-controller-sa"
      }]
    }
  }

  eks_managed_node_groups = {
    platform = {
      ami_type       = "AL2023_x86_64_STANDARD"
      capacity_type  = "SPOT"
      instance_types = var.node_instance_types
      min_size       = var.node_count
      max_size       = var.node_count + 1
      desired_size   = var.node_count
      disk_size      = 40
    }
  }
}

# --- IAM for add-ons (EKS Pod Identity) -------------------------------------------------------
module "ebs_csi_pod_identity" {
  source  = "terraform-aws-modules/eks-pod-identity/aws"
  version = "2.12.0"

  name                      = "${var.name}-ebs-csi"
  attach_aws_ebs_csi_policy = true
}

module "lb_controller_pod_identity" {
  source  = "terraform-aws-modules/eks-pod-identity/aws"
  version = "2.12.0"

  name                            = "${var.name}-aws-lb-controller"
  attach_aws_lb_controller_policy = true

  associations = {
    this = {
      cluster_name    = module.eks.cluster_name
      namespace       = "kube-system"
      service_account = "aws-load-balancer-controller"
    }
  }
}

module "external_secrets_pod_identity" {
  source  = "terraform-aws-modules/eks-pod-identity/aws"
  version = "2.12.0"

  name                                  = "${var.name}-external-secrets"
  attach_external_secrets_policy        = true
  external_secrets_secrets_manager_arns = [for s in aws_secretsmanager_secret.platform : s.arn]
  external_secrets_create_permission    = false # read only

  associations = {
    this = {
      cluster_name    = module.eks.cluster_name
      namespace       = "external-secrets"
      service_account = "external-secrets"
    }
  }
}

# --- Ingress address --------------------------------------------------------------------------
# One Elastic IP per public subnet, attached to Traefik's Network Load Balancer by the AWS Load
# Balancer Controller. The first one names the platform: <ip-with-dashes>.sslip.io resolves to
# it without a DNS zone (ADR 0014).
resource "aws_eip" "ingress" {
  count  = length(local.azs)
  domain = "vpc"
  tags   = { Name = "${var.name}-ingress-${local.azs[count.index]}" }
}

# --- Portal image -----------------------------------------------------------------------------
resource "aws_ecr_repository" "portal" {
  name                 = "${var.name}-portal"
  image_tag_mutability = "MUTABLE" # scripts/cloud.sh pushes <git-sha> tags
  force_delete         = true      # terraform destroy also removes the images
  image_scanning_configuration {
    scan_on_push = true
  }
}

# --- Platform secrets (values written by scripts/bootstrap.sh, never by Terraform) -------------
resource "aws_secretsmanager_secret" "platform" {
  for_each                = toset(var.platform_secrets)
  name                    = "${var.name}/${each.value}"
  description             = "Forge platform secret ${each.value} (External Secrets, ADR 0014)"
  recovery_window_in_days = 0 # destroy deletes it at once, so a new apply can reuse the name
}
