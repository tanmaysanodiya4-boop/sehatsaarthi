-- ============================================================================
-- SehatSaarthi Auth & Role-Based Access Migration (/db/migrations/auth.sql)
-- Roles: patient | hospital_staff | admin
-- Security: current_role() & current_facility_id() read ONLY from public.profiles
-- (never auth.users.raw_user_meta_data). Guest Mode keeps public reference SELECT.
-- ============================================================================

ALTER TYPE provenance_type ADD VALUE IF NOT EXISTS 'hospital_verified';
ALTER TYPE provenance_type ADD VALUE IF NOT EXISTS 'hospital_reported';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role_enum') THEN
    CREATE TYPE app_role_enum AS ENUM ('patient', 'hospital_staff', 'admin');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'claim_status_enum') THEN
    CREATE TYPE claim_status_enum AS ENUM ('pending', 'approved', 'rejected');
  END IF;
END $$;

-- 1. User Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role_enum NOT NULL DEFAULT 'patient',
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  facility_id TEXT REFERENCES public.facilities(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_facility_id ON public.profiles(facility_id);

-- 2. Hospital Listing Claims
CREATE TABLE IF NOT EXISTS public.hospital_claims (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  registration_no TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  status claim_status_enum NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hospital_claims_user_id ON public.hospital_claims(user_id);
CREATE INDEX IF NOT EXISTS idx_hospital_claims_facility_id ON public.hospital_claims(facility_id);
CREATE INDEX IF NOT EXISTS idx_hospital_claims_status ON public.hospital_claims(status);

-- 3. Patient Synced Plans (opt-in cross-device storage, migrated only on explicit consent)
CREATE TABLE IF NOT EXISTS public.patient_plans (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  treatment_id TEXT NOT NULL,
  treatment_name TEXT NOT NULL,
  hospital_id TEXT,
  hospital_name TEXT,
  city TEXT NOT NULL,
  room_type TEXT NOT NULL,
  budget NUMERIC(12, 2) NOT NULL,
  target_date TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_plans_user_id ON public.patient_plans(user_id);

-- 4. Opt-in Parsed Lab Reports (owner-only RLS; NEVER stores raw files)
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Lab Report',
  parsed_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  top_specialty TEXT,
  has_critical BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reports_user_id ON public.reports(user_id);

-- 5. Security-definer role/facility helpers reading strictly from public.profiles
CREATE OR REPLACE FUNCTION public.current_role()
RETURNS app_role_enum
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_facility_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT facility_id FROM public.profiles WHERE id = auth.uid();
$$;

-- 6. Signup trigger: auto-creates a patient profile on auth.users insert
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name, phone)
  VALUES (
    NEW.id,
    'patient',
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 7. Enable RLS and enforce strict policies
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
REVOKE ALL ON TABLE public.hospital_claims FROM anon, authenticated;
REVOKE ALL ON TABLE public.patient_plans FROM anon, authenticated;
REVOKE ALL ON TABLE public.reports FROM anon, authenticated;

GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.hospital_claims TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.patient_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reports TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.hospital_claims_id_seq TO authenticated;

-- profiles policies
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.current_role() = 'admin');

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.current_role() = 'admin')
  WITH CHECK (
    public.current_role() = 'admin'
    OR (
      id = auth.uid()
      AND role = public.current_role()
      AND facility_id IS NOT DISTINCT FROM public.current_facility_id()
    )
  );

-- hospital_claims policies
DROP POLICY IF EXISTS claims_select_own_or_admin ON public.hospital_claims;
CREATE POLICY claims_select_own_or_admin
  ON public.hospital_claims FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.current_role() = 'admin');

DROP POLICY IF EXISTS claims_insert_own ON public.hospital_claims;
CREATE POLICY claims_insert_own
  ON public.hospital_claims FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'pending'
    AND reviewed_by IS NULL
  );

DROP POLICY IF EXISTS claims_admin_update ON public.hospital_claims;
CREATE POLICY claims_admin_update
  ON public.hospital_claims FOR UPDATE TO authenticated
  USING (public.current_role() = 'admin')
  WITH CHECK (public.current_role() = 'admin');

-- patient_plans policies (owner only)
DROP POLICY IF EXISTS patient_plans_owner_all ON public.patient_plans;
CREATE POLICY patient_plans_owner_all
  ON public.patient_plans FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- reports policies (strictly owner only; admin & other staff cannot read)
DROP POLICY IF EXISTS reports_owner_all ON public.reports;
CREATE POLICY reports_owner_all
  ON public.reports FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Admin read on operational tables
GRANT SELECT ON TABLE public.data_reports TO authenticated;
GRANT SELECT ON TABLE public.admin_audit_log TO authenticated;

DROP POLICY IF EXISTS data_reports_admin_select ON public.data_reports;
CREATE POLICY data_reports_admin_select
  ON public.data_reports FOR SELECT TO authenticated
  USING (public.current_role() = 'admin');

DROP POLICY IF EXISTS audit_log_admin_select ON public.admin_audit_log;
CREATE POLICY audit_log_admin_select
  ON public.admin_audit_log FOR SELECT TO authenticated
  USING (public.current_role() = 'admin');

-- Role helper function grants
GRANT EXECUTE ON FUNCTION public.current_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_facility_id() TO authenticated;
