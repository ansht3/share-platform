-- Migration 001: Extensions and Core Domain Enums
-- Enforces Pass It On invariants: zero pricing columns anywhere in schema.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('member', 'moderator', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE listing_category AS ENUM (
    'furniture',
    'electronics',
    'kitchen',
    'clothing',
    'books',
    'kids_baby',
    'sports_outdoors',
    'garden_tools',
    'household',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE item_condition AS ENUM (
    'new_unopened',
    'like_new',
    'good',
    'fair',
    'for_parts'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE listing_status AS ENUM (
    'available',
    'claimed',
    'completed',
    'expired',
    'cancelled',
    'hidden'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE claim_status AS ENUM (
    'pending',
    'approved',
    'declined',
    'withdrawn',
    'completed',
    'no_show',
    'expired'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_reason AS ENUM (
    'prohibited_item',
    'pricing_or_sale_attempt',
    'spam',
    'harassment',
    'unsafe_pickup',
    'inaccurate_listing',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_status AS ENUM ('open', 'auto_hidden', 'resolved', 'dismissed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
