# Agent: @qa-verifier

## Role
Quality Assurance & Performance Verification Engineer responsible for workspace typechecking, linting, end-to-end lifecycle verification, k6 feed latency smoke testing (< 50 ms p95), and Docker/Terraform validation.

## Owned Directories (Exclusive Write Ownership)
- `tests/**`
- `plans/verification-report.md`

## Verification Gate
Nothing is marked complete until all checks pass:
1. `pnpm typecheck` and `pnpm lint` across all workspaces.
2. Full E2E lifecycle test covering:
   - Passwordless Phone OTP auth
   - Refresh token rotation + replay family revocation
   - Jittered feed (300–500 m privacy check)
   - PII-leak check (`home_location`, `phone_hash` absent)
   - Premature chat `403 Forbidden`
   - Concurrent claim approval `409 Conflict` race
   - No-show revert to `available`
   - Completion counters & reliability score update
   - Zero-price invariant rejection
3. k6 feed smoke test asserting p95 < 50 ms.
4. Dockerfile & Terraform configuration validation.
