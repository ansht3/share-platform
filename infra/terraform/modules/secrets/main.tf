variable "gcp_project_id" { type = string }
variable "environment" { type = string }

locals {
  secret_names = toset([
    "phone-hmac-pepper",
    "pii-encryption-key",
    "jwt-private-key-pem",
    "jwt-public-key-pem",
    "gemini-api-key",
    "fcm-server-key",
    "r2-secret-access-key",
    "sentry-dsn",
  ])
}

resource "google_secret_manager_secret" "app_secrets" {
  for_each  = local.secret_names
  project   = var.gcp_project_id
  secret_id = "pass-it-on-${var.environment}-${each.key}"

  replication {
    auto {}
  }
}

output "secret_ids" {
  value = { for k, v in google_secret_manager_secret.app_secrets : k => v.secret_id }
}
