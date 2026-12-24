variable "gcp_project_id" { type = string }
variable "gcp_region" { type = string }
variable "environment" { type = string }
variable "db_tier" { type = string }

resource "google_sql_database_instance" "primary" {
  name             = "pass-it-on-pg-${var.environment}"
  project          = var.gcp_project_id
  region           = var.gcp_region
  database_version = "POSTGRES_16"

  settings {
    tier              = var.db_tier
    availability_type = "REGIONAL"
    disk_autoresize   = true

    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
    }

    database_flags {
      name  = "max_connections"
      value = "500"
    }
  }
}

resource "google_sql_database_instance" "read_replica" {
  name                 = "pass-it-on-pg-replica-${var.environment}"
  project              = var.gcp_project_id
  region               = var.gcp_region
  database_version     = "POSTGRES_16"
  master_instance_name = google_sql_database_instance.primary.name

  settings {
    tier            = var.db_tier
    disk_autoresize = true
  }
}

resource "google_sql_database" "app_db" {
  name     = "pass_it_on"
  project  = var.gcp_project_id
  instance = google_sql_database_instance.primary.name
}

output "connection_name" {
  value = google_sql_database_instance.primary.connection_name
}

output "replica_connection_name" {
  value = google_sql_database_instance.read_replica.connection_name
}
