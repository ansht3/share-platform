# Pass It On

A high-scale, mobile-first hyperlocal freecycling platform where nothing is bought or sold and every item is free.

## Core Product Invariants

1. **Zero Pricing or Payment Mechanics** — Every listing is 100% free. No prices, bids, tips, checkout flows, or payment fields exist anywhere in the schema, API, or UI.
2. **Giver-Controlled Claim Selection** — Requesters submit claims with pickup notes; the giver chooses who receives the item rather than first-click hoarding.
3. **Strict Location Privacy** — `users.home_location` is never exposed publicly. Public feeds only expose `listings.approx_location` jittered **300–500 m** from the giver's real address, indexed via PostGIS `GIST` and H3 Resolution 7.
4. **Anti-Flaking Loop** — Approved claims carry an explicit pickup window and can be marked **Completed** (incrementing giver/claimer counters and reliability) or **No-Show** (reverting the listing to `available` and recording a strike).

## Monorepo Layout

```
.
├── .agents/agents/     # Specialized SDLC subagent definitions & ownership
├── apps/
│   ├── api/            # Fastify TypeScript API (PostGIS, Redis, R2, WS, FCM, Gemini)
│   └── mobile/         # Expo Router React Native 4-tab mobile app
├── packages/
│   └── shared/         # Single-source-of-truth Zod contracts & geo utilities
├── db/                 # PostgreSQL 16 + PostGIS migrations & neighborhood seeds
├── infra/              # Terraform modules, Docker, observability, & CI/CD
├── plans/              # Architecture, roadmap, phase tracker, & QA reports
└── tests/              # E2E lifecycle tests & k6 feed performance smoke tests
```

## Quick Start

```bash
# Install dependencies
pnpm install

# Boot local stack (PostGIS, Redis, MinIO, API)
docker compose up -d
pnpm dev

# Run verification suite
pnpm typecheck && pnpm lint && pnpm test
```
