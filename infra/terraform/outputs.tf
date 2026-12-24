output "api_service_url" {
  description = "Public HTTPS URL of the Pass It On Cloud Run API"
  value       = module.cloud_run_api.service_url
}

output "postgres_connection_name" {
  description = "Cloud SQL PostgreSQL 16 + PostGIS primary connection name"
  value       = module.postgres_postgis.connection_name
}

output "redis_host" {
  description = "Managed Redis host"
  value       = module.redis.host
}

output "r2_bucket_name" {
  description = "Cloudflare R2 media bucket name"
  value       = module.r2_storage.bucket_name
}
