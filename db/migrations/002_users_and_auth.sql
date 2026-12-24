-- Migration 002: Users and Auth Sessions
-- Privacy invariant: no plaintext phone lookup column; home_location is private.

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Peppered HMAC-SHA256 hex digest of normalized E.164 phone number
  phone_hash CHAR(64) NOT NULL UNIQUE,
  -- Optional AES-256-GCM encrypted phone PII (iv:authTag:ciphertext) for urgent support only
  phone_encrypted TEXT,
  display_name VARCHAR(60) NOT NULL,
  avatar_url TEXT,
  neighborhood_label VARCHAR(80),
  -- PRIVATE: never exposed in public feeds or public DTOs
  home_location GEOGRAPHY(POINT, 4326),
  home_h3_res7 VARCHAR(15),
  role user_role NOT NULL DEFAULT 'member',
  items_given_count INTEGER NOT NULL DEFAULT 0 CHECK (items_given_count >= 0),
  items_received_count INTEGER NOT NULL DEFAULT 0 CHECK (items_received_count >= 0),
  no_show_count INTEGER NOT NULL DEFAULT 0 CHECK (no_show_count >= 0),
  reliability_score NUMERIC(4, 2) NOT NULL DEFAULT 100.00 CHECK (reliability_score >= 0 AND reliability_score <= 100),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_home_h3 ON users (home_h3_res7);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id UUID NOT NULL,
  refresh_token_hash CHAR(64) NOT NULL UNIQUE,
  device_fingerprint CHAR(64) NOT NULL,
  user_agent VARCHAR(255),
  ip_address INET,
  rotated_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoke_reason VARCHAR(64),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_family ON auth_sessions (family_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_active ON auth_sessions (user_id, expires_at)
  WHERE revoked_at IS NULL;
