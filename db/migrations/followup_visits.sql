-- ============================================================================
-- Follow-up visits for Premium patients, and the date, time and fee a hospital gives a visit.
-- Additive only: new columns, all empty or off by default. No row is changed.
-- Run via: npx tsx db/apply-business-migration.ts followup_visits.sql
-- ============================================================================

-- 1. The hospital turns follow-ups on and picks the share of the first fee. 39% is the most it can ask.
ALTER TABLE public.partner_hospitals ADD COLUMN IF NOT EXISTS followup_on BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.partner_hospitals
  ADD COLUMN IF NOT EXISTS followup_pct INTEGER NOT NULL DEFAULT 39 CHECK (followup_pct BETWEEN 0 AND 39);

-- 2. The date and time the hospital booked, the day the patient came, and the doctor's fee paid that day.
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS visit_date TEXT;
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS visit_time TEXT;
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS visited_on DATE;
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS fee_inr INTEGER CHECK (fee_inr BETWEEN 0 AND 100000);

-- 3. On a first visit: the share promised for a follow-up. On a follow-up: which visit it follows, what it
--    costs, and the report values the patient agreed to share.
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS followup_pct INTEGER CHECK (followup_pct BETWEEN 0 AND 39);
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS followup_of UUID REFERENCES public.hospital_leads(id) ON DELETE SET NULL;
ALTER TABLE public.hospital_leads ADD COLUMN IF NOT EXISTS followup_report JSONB;

-- One follow-up per visit. A closed one (nobody came) does not count.
CREATE UNIQUE INDEX IF NOT EXISTS uq_hospital_leads_followup
  ON public.hospital_leads(followup_of) WHERE followup_of IS NOT NULL AND status <> 'closed';
