variable "cloudflare_account_id" { type = string }
variable "environment" { type = string }

resource "cloudflare_r2_bucket" "media" {
  account_id = var.cloudflare_account_id
  name       = "pass-it-on-media-${var.environment}"
  location   = "ENAM"
}

output "bucket_name" {
  value = cloudflare_r2_bucket.media.name
}
