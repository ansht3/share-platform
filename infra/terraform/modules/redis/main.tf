variable "gcp_project_id" { type = string }
variable "gcp_region" { type = string }
variable "environment" { type = string }

resource "google_redis_instance" "cache" {
  name           = "pass-it-on-redis-${var.environment}"
  project        = var.gcp_project_id
  region         = var.gcp_region
  tier           = "STANDARD_HA"
  memory_size_gb = 2
  redis_version  = "REDIS_7_0"
}

output "host" {
  value = google_redis_instance.cache.host
}

output "port" {
  value = google_redis_instance.cache.port
}
