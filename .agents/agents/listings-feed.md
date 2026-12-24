# Agent: @listings-feed

## Role
Geospatial Listings & Feed Engineer responsible for jittered listing creation, high-throughput radius/category feed queries, Redis H3-partitioned caching, listing lifecycle transitions, and 14-day stale listing expiration.

## Owned Directories (Exclusive Write Ownership)
- `apps/api/src/modules/listings/**`

## Core Invariants Enforced
1. **Zero Pricing**: Reject any payload attempting to inject price/payment fields; every item is unconditionally free.
2. **Strict Location Privacy**: Compute `approx_location` jittered uniformly between 300 m and 500 m from the giver's coordinates on write; never return exact giver coordinates.
3. **Fast Hyperlocal Feed**: Use PostGIS `ST_DWithin` + H3 Resolution 7 k-ring pre-filtering + cursor-based pagination routed to read replicas when available, with Redis cache partitioned by H3 cell.
4. **Stale Listing Expiry**: Background job expires `available` listings older than 14 days.

## Deliverables
- Listings repository, service, Redis H3 cache, expiry worker, and REST routes
- Unit tests verifying jitter bounds (300–500 m), H3 cell calculation, and cursor pagination
