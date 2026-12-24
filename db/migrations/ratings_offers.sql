-- ============================================================================
-- Hospital ratings by patients who visited, and discounts for Premium patients.
-- Additive only: one new table and four new columns with safe defaults. No row is changed.
-- Run via: npx tsx db/apply-business-migration.ts ratings_offers.sql
-- ============================================================================

-- 1. One rating per patient per hospital, tied to a real request. The API allows it only after the visit.
CREATE TABLE IF NOT EXISTS public.hospital_ratings (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id  TEXT NOT NULL,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id      UUID REFERENCES public.hospital_leads(id) ON DELETE SET NULL,
  stars        INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment      TEXT CHECK (comment IS NULL OR length(comment) <= 400),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (facility_id, user_id)
);
-- Server-side access only: no public policy, so nobody can read who rated what.
ALTER TABLE public.hospital_ratings ENABLE ROW LEVEL SECURITY;

-- 2. The discount a partner hospital gives to Premium patients who ask through the app. 0 = none.
ALTER TABLE public.partner_hospitals
  ADD COLUMN IF NOT EXISTS premium_discount_pct INTEGER NOT NULL DEFAULT 0 CHECK (premium_discount_pct BETWEEN 0 AND 50);
ALTER TABLE public.partner_hospitals
  ADD COLUMN IF NOT EXISTS premium_discount_on TEXT NOT NULL DEFAULT 'consultation' CHECK (premium_discount_on IN ('consultation', 'bill'));

-- 3. The discount promised on one request. It stays the same even if the hospital changes its offer later.
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS discount_pct INTEGER CHECK (discount_pct BETWEEN 1 AND 50);
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS discount_on TEXT CHECK (discount_on IN ('consultation', 'bill'));
