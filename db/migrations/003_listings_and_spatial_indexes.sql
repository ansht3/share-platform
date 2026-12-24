-- Migration 003: Listings and Spatial Indexes
-- Invariants:
--   1. Zero pricing columns.
--   2. approx_location is jittered 300-500m from giver's real address.
--   3. PostGIS GIST + H3 Resolution 7 + partial composite index for < 20ms p95 at 1M+ listings.

CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  category listing_category NOT NULL,
  condition item_condition NOT NULL,
  status listing_status NOT NULL DEFAULT 'available',
  photo_urls TEXT[] NOT NULL DEFAULT '{}',
  pickup_notes VARCHAR(300),
  -- Public jittered coordinate (300m-500m from giver's real location)
  approx_location GEOGRAPHY(POINT, 4326) NOT NULL,
  approx_lat DOUBLE PRECISION NOT NULL,
  approx_lng DOUBLE PRECISION NOT NULL,
  h3_res7 VARCHAR(15) NOT NULL,
  neighborhood_label VARCHAR(80),
  ai_tags TEXT[] NOT NULL DEFAULT '{}',
  report_count INTEGER NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  approved_claim_id UUID,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '14 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Spatial GIST index for ST_DWithin radius filtering
CREATE INDEX IF NOT EXISTS idx_listings_approx_location_gist
  ON listings USING GIST (approx_location);

-- Partial composite index for hot hyperlocal feed queries (status='available') with cursor pagination
CREATE INDEX IF NOT EXISTS idx_listings_available_h3_cursor
  ON listings (h3_res7, created_at DESC, id DESC)
  WHERE status = 'available';

-- Partial composite index for category-filtered feeds
CREATE INDEX IF NOT EXISTS idx_listings_available_cat_h3_cursor
  ON listings (category, h3_res7, created_at DESC, id DESC)
  WHERE status = 'available';

-- Index for 14-day stale listing expiration sweep
CREATE INDEX IF NOT EXISTS idx_listings_expiry_sweep
  ON listings (expires_at)
  WHERE status = 'available';

CREATE INDEX IF NOT EXISTS idx_listings_giver
  ON listings (giver_id, created_at DESC);
