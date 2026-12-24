-- Migration 004: Claims, 1-on-1 Messages, Reviews, and Idempotency Keys
-- Invariants:
--   - Giver-controlled claim selection (unique active claim per requester per listing)
--   - Anti-flaking pickup window on approved claims
--   - Only 1 approved claim per listing (enforced via partial unique index + SELECT ... FOR UPDATE)

CREATE TABLE IF NOT EXISTS claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  giver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status claim_status NOT NULL DEFAULT 'pending',
  note VARCHAR(300) NOT NULL,
  pickup_window_start TIMESTAMPTZ,
  pickup_window_end TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  no_show_reported_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_requester_not_giver CHECK (requester_id <> giver_id),
  CONSTRAINT chk_pickup_window_valid CHECK (
    pickup_window_start IS NULL OR pickup_window_end IS NULL OR pickup_window_end > pickup_window_start
  )
);

-- Prevent duplicate active claims by the same requester on the same listing
CREATE UNIQUE INDEX IF NOT EXISTS uq_claims_active_requester_listing
  ON claims (listing_id, requester_id)
  WHERE status IN ('pending', 'approved');

-- Database-level guarantee: at most ONE approved claim per listing at any time
CREATE UNIQUE INDEX IF NOT EXISTS uq_claims_single_approved_per_listing
  ON claims (listing_id)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_claims_requester_pending
  ON claims (requester_id, status)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_claims_giver
  ON claims (giver_id, created_at DESC);

ALTER TABLE listings
  DROP CONSTRAINT IF EXISTS fk_listings_approved_claim;
ALTER TABLE listings
  ADD CONSTRAINT fk_listings_approved_claim
  FOREIGN KEY (approved_claim_id) REFERENCES claims(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_claim_created
  ON messages (claim_id, created_at ASC);

CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  was_punctual BOOLEAN NOT NULL DEFAULT TRUE,
  was_as_described BOOLEAN NOT NULL DEFAULT TRUE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment VARCHAR(400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_review_per_claim_reviewer UNIQUE (claim_id, reviewer_id),
  CONSTRAINT chk_reviewer_not_reviewee CHECK (reviewer_id <> reviewee_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_reviewee
  ON reviews (reviewee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key VARCHAR(128) NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method VARCHAR(10) NOT NULL,
  path VARCHAR(255) NOT NULL,
  status_code SMALLINT NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  PRIMARY KEY (key, user_id)
);
