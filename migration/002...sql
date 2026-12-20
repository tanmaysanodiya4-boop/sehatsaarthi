-- ============================================================================
-- Migration 002: Patient Management (Module A)
-- ============================================================================
-- Tables created:
--   1. public.patients          - Core account identity linked 1:1 to auth.users
--   2. public.patient_profiles  - Optional consented health & location profile
--   3. public.patient_budgets   - Healthcare planning & target INR budget
--   4. public.patient_insurance - Patient's insurance/scheme records (masked view)
--
-- Why separate `patients` and `patient_profiles`?
--   Zero duplication: `patients` stores only account/contact info needed for
--   login and appointments. `patient_profiles` holds optional medical context
--   (allergies, chronic conditions, blood group) behind an explicit consent flag.
--   Passwords are NEVER stored here; Supabase Auth (`auth.users`) manages auth.
--
-- Note on Phase 4 foreign keys:
--   `patient_insurance.insurance_provider_id` and `government_scheme_id` are
--   created as nullable UUID columns here so Phase 1 stays self-contained;
--   their formal FK constraints are added in Migration 010 (Phase 4).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. patients
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.patients (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id       UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name          TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    email              TEXT,
    phone_number       TEXT,
    date_of_birth      DATE CHECK (date_of_birth IS NULL OR (date_of_birth >= DATE '1900-01-01' AND date_of_birth <= CURRENT_DATE)),
    gender             TEXT CHECK (gender IS NULL OR gender IN ('female', 'male', 'non_binary', 'prefer_not_to_say', 'other')),
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'bn', 'te', 'mr', 'ta', 'gu', 'kn', 'ml', 'pa', 'or', 'ur', 'other')),
    status             TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    is_demo            BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.patients IS
    'Core patient account identity linked 1:1 with Supabase auth.users. Never stores passwords.';

DROP TRIGGER IF EXISTS trg_patients_updated_at ON public.patients;
CREATE TRIGGER trg_patients_updated_at
    BEFORE UPDATE ON public.patients
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper function returning the authenticated user''s patient UUID
CREATE OR REPLACE FUNCTION public.current_patient_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT p.id
    FROM public.patients p
    WHERE p.auth_user_id = auth.uid()
    LIMIT 1;
$$;

COMMENT ON FUNCTION public.current_patient_id() IS
    'Returns the patients.id belonging to the currently authenticated Supabase user.';

-- ----------------------------------------------------------------------------
-- 2. patient_profiles
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.patient_profiles (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id              UUID NOT NULL UNIQUE REFERENCES public.patients(id) ON DELETE CASCADE,
    blood_group             TEXT CHECK (blood_group IS NULL OR blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'unknown')),
    city                    TEXT,
    state                   TEXT,
    pincode                 TEXT CHECK (pincode IS NULL OR pincode ~ '^[1-9][0-9]{5}$'),
    latitude                DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
    longitude               DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
    allergies               TEXT[] NOT NULL DEFAULT '{}',
    chronic_conditions      TEXT[] NOT NULL DEFAULT '{}',
    emergency_contact_name  TEXT,
    emergency_contact_phone TEXT,
    health_profile_consent  BOOLEAN NOT NULL DEFAULT FALSE,
    consent_updated_at      TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_patient_profile_coords_pair CHECK ((latitude IS NULL) = (longitude IS NULL))
);

COMMENT ON TABLE public.patient_profiles IS
    'Optional patient health context, location, and emergency contact. Separated from patients to enforce minimal data collection and explicit consent.';

-- Keep consent_updated_at automatically synced whenever consent flag changes
CREATE OR REPLACE FUNCTION public.track_patient_profile_consent()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.health_profile_consent THEN
            NEW.consent_updated_at := timezone('utc', now());
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.health_profile_consent IS DISTINCT FROM OLD.health_profile_consent THEN
            NEW.consent_updated_at := timezone('utc', now());
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_patient_profiles_consent ON public.patient_profiles;
CREATE TRIGGER trg_patient_profiles_consent
    BEFORE INSERT OR UPDATE ON public.patient_profiles
    FOR EACH ROW EXECUTE FUNCTION public.track_patient_profile_consent();

DROP TRIGGER IF EXISTS trg_patient_profiles_updated_at ON public.patient_profiles;
CREATE TRIGGER trg_patient_profiles_updated_at
    BEFORE UPDATE ON public.patient_profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. patient_budgets
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.patient_budgets (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id              UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    plan_title              TEXT NOT NULL CHECK (char_length(trim(plan_title)) >= 2),
    currency                TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    target_budget           NUMERIC(12, 2) NOT NULL CHECK (target_budget >= 0),
    max_distance_km         NUMERIC(6, 2) CHECK (max_distance_km IS NULL OR max_distance_km > 0),
    preferred_room_category TEXT CHECK (preferred_room_category IS NULL OR preferred_room_category IN ('general_ward', 'semi_private', 'private_non_ac', 'private_ac', 'deluxe', 'icu', 'daycare', 'any')),
    notes                   TEXT,
    status                  TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
    is_demo                 BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.patient_budgets IS
    'Patient healthcare budget plans used for affordable hospital comparison and cost planning.';

DROP TRIGGER IF EXISTS trg_patient_budgets_updated_at ON public.patient_budgets;
CREATE TRIGGER trg_patient_budgets_updated_at
    BEFORE UPDATE ON public.patient_budgets
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. patient_insurance
-- ----------------------------------------------------------------------------
-- Privacy: We NEVER store display-ready raw policy numbers in a plaintext column.
-- Store only the last 4 characters for UI confirmation and an encrypted/hashed
-- value populated by the backend if needed.
CREATE TABLE IF NOT EXISTS public.patient_insurance (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id                UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    insurance_provider_id     UUID, -- FK added in Phase 4 (010_insurance_and_schemes.sql)
    government_scheme_id      UUID, -- FK added in Phase 4 (010_insurance_and_schemes.sql)
    provider_name_snapshot    TEXT,
    scheme_name_snapshot      TEXT,
    policy_holder_name        TEXT NOT NULL CHECK (char_length(trim(policy_holder_name)) >= 2),
    policy_number_last4       TEXT NOT NULL CHECK (policy_number_last4 ~ '^[A-Za-z0-9]{1,4}$'),
    policy_number_hash        TEXT,
    policy_number_encrypted   BYTEA,
    coverage_type             TEXT NOT NULL DEFAULT 'private' CHECK (coverage_type IN ('private', 'corporate', 'government_scheme', 'psu', 'other')),
    coverage_limit            NUMERIC(12, 2) CHECK (coverage_limit IS NULL OR coverage_limit >= 0),
    valid_from                DATE,
    valid_until               DATE,
    is_primary                BOOLEAN NOT NULL DEFAULT FALSE,
    consent_to_share          BOOLEAN NOT NULL DEFAULT FALSE,
    status                    TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'pending_verification', 'inactive')),
    is_demo                   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_patient_insurance_dates CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from),
    CONSTRAINT chk_patient_insurance_source CHECK (
        insurance_provider_id IS NOT NULL
        OR government_scheme_id IS NOT NULL
        OR provider_name_snapshot IS NOT NULL
        OR scheme_name_snapshot IS NOT NULL
    )
);

COMMENT ON TABLE public.patient_insurance IS
    'Patient insurance and government scheme memberships. Raw policy numbers are never exposed in standard columns or views.';

DROP TRIGGER IF EXISTS trg_patient_insurance_updated_at ON public.patient_insurance;
CREATE TRIGGER trg_patient_insurance_updated_at
    BEFORE UPDATE ON public.patient_insurance
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Masked view for safe UI display (never returns hash or encrypted bytes)
CREATE OR REPLACE VIEW public.v_patient_insurance_masked
WITH (security_invoker = true)
AS
SELECT
    pi.id,
    pi.patient_id,
    pi.insurance_provider_id,
    pi.government_scheme_id,
    pi.provider_name_snapshot,
    pi.scheme_name_snapshot,
    pi.policy_holder_name,
    'XXXX-XXXX-' || pi.policy_number_last4 AS masked_policy_number,
    pi.coverage_type,
    pi.coverage_limit,
    pi.valid_from,
    pi.valid_until,
    pi.is_primary,
    pi.consent_to_share,
    pi.status,
    pi.is_demo,
    pi.created_at,
    pi.updated_at
FROM public.patient_insurance pi;

COMMENT ON VIEW public.v_patient_insurance_masked IS
    'Safe patient insurance view that always masks policy numbers and respects RLS (security_invoker = true).';

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_patients_auth_user_id ON public.patients(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_patient_profiles_location ON public.patient_profiles(city, state);
CREATE INDEX IF NOT EXISTS idx_patient_budgets_patient_id ON public.patient_budgets(patient_id);
CREATE INDEX IF NOT EXISTS idx_patient_insurance_patient_id ON public.patient_insurance(patient_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_patient_insurance_one_primary
    ON public.patient_insurance(patient_id)
    WHERE is_primary = TRUE AND status = 'active';

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS) — Patient owns only their own records
-- ----------------------------------------------------------------------------
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_insurance ENABLE ROW LEVEL SECURITY;

-- patients policies
DROP POLICY IF EXISTS patients_select_own ON public.patients;
CREATE POLICY patients_select_own ON public.patients
    FOR SELECT TO authenticated
    USING (auth_user_id = auth.uid());

DROP POLICY IF EXISTS patients_insert_own ON public.patients;
CREATE POLICY patients_insert_own ON public.patients
    FOR INSERT TO authenticated
    WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS patients_update_own ON public.patients;
CREATE POLICY patients_update_own ON public.patients
    FOR UPDATE TO authenticated
    USING (auth_user_id = auth.uid())
    WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS patients_delete_own ON public.patients;
CREATE POLICY patients_delete_own ON public.patients
    FOR DELETE TO authenticated
    USING (auth_user_id = auth.uid());

-- patient_profiles policies
DROP POLICY IF EXISTS patient_profiles_select_own ON public.patient_profiles;
CREATE POLICY patient_profiles_select_own ON public.patient_profiles
    FOR SELECT TO authenticated
    USING (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_profiles_insert_own ON public.patient_profiles;
CREATE POLICY patient_profiles_insert_own ON public.patient_profiles
    FOR INSERT TO authenticated
    WITH CHECK (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_profiles_update_own ON public.patient_profiles;
CREATE POLICY patient_profiles_update_own ON public.patient_profiles
    FOR UPDATE TO authenticated
    USING (patient_id = public.current_patient_id())
    WITH CHECK (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_profiles_delete_own ON public.patient_profiles;
CREATE POLICY patient_profiles_delete_own ON public.patient_profiles
    FOR DELETE TO authenticated
    USING (patient_id = public.current_patient_id());

-- patient_budgets policies
DROP POLICY IF EXISTS patient_budgets_select_own ON public.patient_budgets;
CREATE POLICY patient_budgets_select_own ON public.patient_budgets
    FOR SELECT TO authenticated
    USING (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_budgets_insert_own ON public.patient_budgets;
CREATE POLICY patient_budgets_insert_own ON public.patient_budgets
    FOR INSERT TO authenticated
    WITH CHECK (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_budgets_update_own ON public.patient_budgets;
CREATE POLICY patient_budgets_update_own ON public.patient_budgets
    FOR UPDATE TO authenticated
    USING (patient_id = public.current_patient_id())
    WITH CHECK (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_budgets_delete_own ON public.patient_budgets;
CREATE POLICY patient_budgets_delete_own ON public.patient_budgets
    FOR DELETE TO authenticated
    USING (patient_id = public.current_patient_id());

-- patient_insurance policies
DROP POLICY IF EXISTS patient_insurance_select_own ON public.patient_insurance;
CREATE POLICY patient_insurance_select_own ON public.patient_insurance
    FOR SELECT TO authenticated
    USING (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_insurance_insert_own ON public.patient_insurance;
CREATE POLICY patient_insurance_insert_own ON public.patient_insurance
    FOR INSERT TO authenticated
    WITH CHECK (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_insurance_update_own ON public.patient_insurance;
CREATE POLICY patient_insurance_update_own ON public.patient_insurance
    FOR UPDATE TO authenticated
    USING (patient_id = public.current_patient_id())
    WITH CHECK (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS patient_insurance_delete_own ON public.patient_insurance;
CREATE POLICY patient_insurance_delete_own ON public.patient_insurance
    FOR DELETE TO authenticated
    USING (patient_id = public.current_patient_id());
