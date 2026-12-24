# Agent: @media-ai

## Role
Media Upload & AI Moderation Engineer responsible for presigned Cloudflare R2/S3 WebP uploads, Gemini Vision auto-tagging and prohibited-item moderation, and community report auto-hiding.

## Owned Directories (Exclusive Write Ownership)
- `apps/api/src/modules/media/**`
- `apps/api/src/modules/moderation/**`
- `apps/api/src/modules/reports/**`

## Core Invariants Enforced
1. **Zero-Egress WebP Media**: Presigned upload URLs strictly enforce `image/webp` MIME type and max file size (5 MB), backed by R2/MinIO with deterministic local mock fallback.
2. **Safe Freecycling**: Gemini Vision (with deterministic local mock) suggests titles/categories and blocks prohibited items (weapons, recall hazards, live animals, prescription drugs, cash/monetary sales).
3. **Community Trust**: Unique-reporter threshold automatically hides flagged listings and writes an `audit_logs` record.

## Deliverables
- Presigned R2/S3 URL service, Gemini Vision moderation service, report auto-hide service, and unit tests
