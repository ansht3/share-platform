-- Migration 005: Reports, Audit Logs, and 14-Day Stale Listing Expiration Function

CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason report_reason NOT NULL,
  details VARCHAR(500),
  status report_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Unique reporter per listing so one user cannot inflate auto-hide count
  CONSTRAINT uq_report_listing_reporter UNIQUE (listing_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_reports_listing ON reports (listing_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_id, created_at DESC);

-- Background job helper: expires available listings older than 14 days
CREATE OR REPLACE FUNCTION expire_stale_listings()
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  expired_count INTEGER;
BEGIN
  WITH updated AS (
    UPDATE listings
       SET status = 'expired',
           updated_at = NOW()
     WHERE status = 'available'
       AND expires_at <= NOW()
    RETURNING id
  )
  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  SELECT NULL, 'listing.auto_expired', 'listing', id, jsonb_build_object('reason', '14_day_ttl')
  FROM updated;

  GET DIAGNOSTICS expired_count = ROW_COUNT;
  RETURN expired_count;
END;
$$;
