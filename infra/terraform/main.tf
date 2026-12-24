terraform {
  required_version = ">= 1.7.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.45"
    }
  }
}

provider "google" {
  project = var.gcp_project_id
  region  = var.gcp_region
}

module "secrets" {
  source         = "./modules/secrets"
  gcp_project_id = var.gcp_project_id
  environment    = var.environment
}

module "postgres_postgis" {
  source         = "./modules/postgres-postgis"
  gcp_project_id = var.gcp_project_id
  gcp_region     = var.gcp_region
  environment    = var.environment
  db_tier        = var.db_tier
}

module "redis" {
  source         = "./modules/redis"
  gcp_project_id = var.gcp_project_id
  gcp_region     = var.gcp_region
  environment    = var.environment
}

module "r2_storage" {
  source                = "./modules/r2-storage"
  cloudflare_account_id = var.cloudflare_account_id
  environment           = var.environment
}

module "cloud_run_api" {
  source                 = "./modules/cloud-run-api"
  gcp_project_id         = var.gcp_project_id
  gcp_region             = var.gcp_region
  environment            = var.environment
  api_image              = var.api_image
  db_connection_name     = module.postgres_postgis.connection_name
  redis_host             = module.redis.host
  r2_bucket_name         = module.r2_storage.bucket_name
  secret_ids             = module.secrets.secret_ids
  min_instances          = var.min_instances
  max_instances          = var.max_instances
}
