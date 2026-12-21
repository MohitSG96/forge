output "region" {
  value = var.region
}

output "cluster_name" {
  value = module.eks.cluster_name
}

output "vpc_id" {
  value = module.vpc.vpc_id
}

output "domain" {
  description = "Platform base domain: hosts are <app>.<domain>"
  value       = "${replace(aws_eip.ingress[0].public_ip, ".", "-")}.sslip.io"
}

output "ingress_eip_allocations" {
  description = "Elastic IP allocation IDs for the Traefik NLB, in public-subnet order"
  value       = join(",", aws_eip.ingress[*].allocation_id)
}

output "public_subnets" {
  value = join(",", module.vpc.public_subnets)
}

output "portal_repository" {
  value = aws_ecr_repository.portal.repository_url
}

output "secrets_prefix" {
  description = "Secrets Manager name prefix: <prefix>/<namespace>/<name>"
  value       = var.name
}
