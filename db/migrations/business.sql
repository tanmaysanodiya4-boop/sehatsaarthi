-- ============================================================================
-- SehatSaarthi business model: partner hospitals, consented patient leads,
-- hospital -> platform messages, and Premium (instant online consult) plans.
-- Additive only: creates new tables, never alters existing ones.
-- Access is server-side only (API routes use the DATABASE_URL owner connection);
-- RLS is enabled with no anon/authenticated policies so the public REST API cannot read PII.
-- Run via: npm run db:migrate   (or: npx tsx db/apply-business-migration.ts)
-- ============================================================================

-- 1. Hospitals that have a paid tie-up. Only these accept appointment requests in the app.
CREATE TABLE IF NOT EXISTS public.partner_hospitals (
  facility_id             TEXT PRIMARY KEY,
  display_name            TEXT NOT NULL,
  city                    TEXT,
  plan                    TEXT NOT NULL DEFAULT 'standard' CHECK (plan IN ('standard', 'plus')),
  monthly_fee_inr         INTEGER NOT NULL DEFAULT 4999 CHECK (monthly_fee_inr >= 0),
  status                  TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'paused')),
  accepts_online_consults BOOLEAN NOT NULL DEFAULT TRUE,
  contact_name            TEXT,
  contact_phone           TEXT,
  contact_email           TEXT,
  -- TRUE for prototype partners (real hospital names with NO real agreement). UI must say "Demo partner".
  is_demo                 BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Hospitals asking to join (public form on /partners).
CREATE TABLE IF NOT EXISTS public.partner_applications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_name  TEXT NOT NULL,
  city           TEXT NOT NULL,
  contact_name   TEXT NOT NULL,
  contact_phone  TEXT NOT NULL,
  contact_email  TEXT,
  plan           TEXT NOT NULL DEFAULT 'standard' CHECK (plan IN ('standard', 'plus')),
  message        TEXT,
  status         TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'approved', 'rejected')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Patient requests to a partner hospital. A row exists ONLY when the patient ticked consent
--    to share their name/phone/request with that hospital (enforced by CHECK).
CREATE TABLE IF NOT EXISTS public.hospital_leads (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id     TEXT NOT NULL REFERENCES public.partner_hospitals(facility_id) ON DELETE CASCADE,
  user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  kind            TEXT NOT NULL DEFAULT 'appointment' CHECK (kind IN ('appointment', 'online_consult')),
  patient_name    TEXT NOT NULL,
  patient_phone   TEXT NOT NULL,
  preferred_date  TEXT,
  department      TEXT,
  treatment_id    TEXT,
  reason          TEXT,
  consult_tier    TEXT CHECK (consult_tier IN ('premium', 'free')),
  consult_minutes INTEGER,
  priority        INTEGER NOT NULL DEFAULT 0,
  consent_share   BOOLEAN NOT NULL CHECK (consent_share = TRUE),
  consent_text    TEXT NOT NULL,
  consent_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status          TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'booked', 'completed', 'closed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hospital_leads_facility ON public.hospital_leads(facility_id, priority DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hospital_leads_user ON public.hospital_leads(user_id, created_at DESC);

-- 4. Partner hospital -> SehatSaarthi team messages (support, billing, data questions).
CREATE TABLE IF NOT EXISTS public.partner_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id     TEXT NOT NULL,
  sender_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  subject         TEXT NOT NULL,
  body            TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  reply           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_partner_messages_facility ON public.partner_messages(facility_id, created_at DESC);

-- 5. Premium plan (demo: no real payment is taken).
CREATE TABLE IF NOT EXISTS public.premium_subscriptions (
  user_id     UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan        TEXT NOT NULL DEFAULT 'premium' CHECK (plan IN ('premium')),
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  is_demo     BOOLEAN NOT NULL DEFAULT TRUE,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

ALTER TABLE public.partner_hospitals     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_applications  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_leads        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_messages      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.premium_subscriptions ENABLE ROW LEVEL SECURITY;

-- Partner list is public information (which hospitals take bookings), nothing else is.
DROP POLICY IF EXISTS partner_hospitals_public_read ON public.partner_hospitals;
CREATE POLICY partner_hospitals_public_read ON public.partner_hospitals
  FOR SELECT TO anon, authenticated USING (status = 'active');
GRANT SELECT ON public.partner_hospitals TO anon, authenticated;

-- Seed: the hospital-verified demo portal facilities become the first partners.
INSERT INTO public.partner_hospitals (facility_id, display_name, city, plan, monthly_fee_inr, status, is_demo)
SELECT f.id, f.name_display, c.name, 'standard', 4999, 'active', TRUE
FROM public.facilities f
LEFT JOIN public.cities c ON c.id = f.city_id
WHERE f.provenance::text = 'hospital_verified'
ON CONFLICT (facility_id) DO NOTHING;
