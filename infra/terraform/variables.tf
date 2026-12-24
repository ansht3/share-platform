variable "gcp_project_id" {
  type        = string
  description = "Google Cloud Project ID hosting Pass It On"
}

variable "gcp_region" {
  type        = string
  default     = "us-east1"
  description = "Primary GCP region"
}

variable "environment" {
  type        = string
  default     = "production"
  description = "Deployment environment (staging | production)"
}

variable "cloudflare_account_id" {
  type        = string
  description = "Cloudflare account ID for zero-egress R2 storage"
}

variable "api_image" {
  type        = string
  description = "Container image URI for Pass It On Fastify API"
}

variable "db_tier" {
  type        = string
  default     = "db-custom-2-8192"
  description = "Cloud SQL machine tier"
}

variable "min_instances" {
  type        = number
  default     = 2
  description = "Minimum warm Cloud Run API instances"
}

variable "max_instances" {
  type        = number
  default     = 50
  description = "Maximum auto-scaled Cloud Run API instances"
}
