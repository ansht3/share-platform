variable "gcp_project_id" { type = string }
variable "gcp_region" { type = string }
variable "environment" { type = string }
variable "api_image" { type = string }
variable "db_connection_name" { type = string }
variable "redis_host" { type = string }
variable "r2_bucket_name" { type = string }
variable "secret_ids" { type = map(string) }
variable "min_instances" { type = number }
variable "max_instances" { type = number }

resource "google_cloud_run_v2_service" "api" {
  name     = "pass-it-on-api-${var.environment}"
  project  = var.gcp_project_id
  location = var.gcp_region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    scaling {
      min_instance_count = var.min_instances
      max_instance_count = var.max_instances
    }

    containers {
      image = var.api_image

      ports {
        container_port = 4000
      }

      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "REDIS_URL"
        value = "redis://${var.redis_host}:6379"
      }
      env {
        name  = "S3_BUCKET"
        value = var.r2_bucket_name
      }

      liveness_probe {
        http_get {
          path = "/health/live"
          port = 4000
        }
        initial_delay_seconds = 5
        period_seconds        = 15
      }

      startup_probe {
        http_get {
          path = "/health/ready"
          port = 4000
        }
        initial_delay_seconds = 3
        period_seconds        = 5
        failure_threshold     = 10
      }
    }
  }
}

output "service_url" {
  value = google_cloud_run_v2_service.api.uri
}
