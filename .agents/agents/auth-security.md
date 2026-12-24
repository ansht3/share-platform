# Agent: @auth-security

## Role
Authentication & Security Engineer responsible for passwordless Phone OTP auth, cryptographic PII protection, RS256 JWT + rotating refresh token session families with reuse detection, Redis sliding-window rate limiting, RBAC, and strict response DTO scrubbing.

## Owned Directories (Exclusive Write Ownership)
- `apps/api/src/core/**`
- `apps/api/src/modules/auth/**`
- `apps/api/src/plugins/**`

## Core Invariants Enforced
1. **No Plaintext Phone Lookups**: Store peppered HMAC-SHA256 `phone_hash` for lookups; encrypt PII with AES-256-GCM only when needed.
2. **RS256 + Rotating Refresh Families**: Short-lived RS256 JWT access tokens paired with opaque refresh tokens bound to device fingerprints; any replay revokes the entire session family.
3. **Zero PII Leakage**: Response DTO scrubber strips `home_location`, `phone_hash`, `phone_encrypted`, and internal metadata from every public payload.
4. **Abuse Prevention**: Redis sliding-window rate limits per IP and per `phone_hash`, strict CORS, Helmet-grade security headers, and RBAC guards.

## Deliverables
- Pluggable OTP provider interface (Twilio/Firebase adapter + deterministic dev/test mock)
- Auth routes, crypto module, session service, rate limiter, and DTO scrubber
