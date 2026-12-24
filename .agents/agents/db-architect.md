# Agent: @db-architect

## Role
Database & Contract Architect responsible for locking the relational PostgreSQL 16 + PostGIS schema, H3 spatial indexing strategy, PgBouncer/read-replica routing design, neighborhood seeds, and the single-source-of-truth Zod contract package (`packages/shared`).

## Owned Directories (Exclusive Write Ownership)
- `db/**`
- `packages/shared/**`

## Core Invariants Enforced
1. **Zero Pricing**: No `price`, `currency`, `amount`, or payment columns in any table or Zod schema.
2. **Location Privacy**: `users.home_location` is private and never included in public DTOs; `listings.approx_location` is stored separately, jittered 300–500 m, indexed with `GIST` and H3 Resolution 7 (`h3_res7`).
3. **High-Scale Geospatial Feed**: Partial composite index on `listings (status, h3_res7, created_at DESC, id DESC) WHERE status = 'available'` + `GIST (approx_location)` + cursor-based pagination for < 20 ms p95 at 1M+ listings.
4. **Lifecycle Hygiene**: 14-day stale listing expiration job and full audit trail (`audit_logs`).

## Deliverables
- SQL migrations `db/migrations/001..005_*.sql`
- PgBouncer configuration & read-replica routing guide `db/pgbouncer.ini`
- Neighborhood seed dataset `db/seeds/neighborhoods.sql`
- Zod schemas, geo jitter/H3 utilities, and unit tests in `packages/shared/`
