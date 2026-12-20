-- ============================================================================
-- Migration 011: Insurance & Government Healthcare Schemes (Module I)
-- ============================================================================
-- Tables created:
--   1. public.insurance_providers     - Private/PSU insurers and TPAs
--   2. public.hospital_insurance      - Hospital network/cashless status
--   3. public.government_schemes      - PM-JAY, CGHS, ECHS, ESIC & state schemes
--   4. public.hospital_health_schemes - Hospital government scheme empanelment
--   5. public.scheme_packages         - Standardized scheme package rates
--   6. public.insurance_verifications - Per-patient eligibility & pre-auth status
--
-- Also:
--   - Wires formal FKs from `patient_insurance` back to `insurance_providers`
--     and `government_schemes`.
--   - Creates `v_verified_hospital_coverage` with an explicit reminder that
--     hospital empanelment does NOT guarantee coverage for every patient/procedure.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. insurance_providers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.insurance_providers (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_name TEXT NOT NULL UNIQUE CHECK (char_length(trim(provider_name)) >= 2),
    provider_code TEXT NOT NULL UNIQUE CHECK (provider_code ~ '^[A-Z0-9_-]+$'),
    provider_type TEXT NOT NULL DEFAULT 'private' CHECK (provider_type IN ('private', 'psu', 'tpa', 'corporate')),
    website       TEXT,
    support_phone TEXT,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.insurance_providers IS
    'Directory of private, PSU, corporate insurers, and TPAs.';

DROP TRIGGER IF EXISTS trg_insurance_providers_updated_at ON public.insurance_providers;
CREATE TRIGGER trg_insurance_providers_updated_at
    BEFORE UPDATE ON public.insurance_providers
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. hospital_insurance
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_insurance (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id             UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    insurance_provider_id   UUID NOT NULL REFERENCES public.insurance_providers(id) ON DELETE RESTRICT,
    network_status          TEXT NOT NULL DEFAULT 'cashless' CHECK (network_status IN ('cashless', 'reimbursement_only', 'empanelled_pending', 'not_accepted')),
    applicable_specialties  TEXT[] NOT NULL DEFAULT '{}',
    empanelment_valid_from  DATE,
    empanelment_valid_until DATE,
    verification_status     TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'stale', 'rejected')),
    verified_at             TIMESTAMPTZ,
    verified_by             UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    last_verified_at        TIMESTAMPTZ,
    notes                   TEXT,
    is_demo                 BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_hospital_insurance_dates CHECK (empanelment_valid_until IS NULL OR empanelment_valid_from IS NULL OR empanelment_valid_until >= empanelment_valid_from),
    CONSTRAINT uq_hospital_insurance UNIQUE (hospital_id, insurance_provider_id)
);

COMMENT ON TABLE public.hospital_insurance IS
    'Tracks insurer network/cashless status per hospital. Empanelment alone does not guarantee individual patient coverage.';

DROP TRIGGER IF EXISTS trg_hospital_insurance_updated_at ON public.hospital_insurance;
CREATE TRIGGER trg_hospital_insurance_updated_at
    BEFORE UPDATE ON public.hospital_insurance
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_hospital_insurance_guard_verification ON public.hospital_insurance;
CREATE TRIGGER trg_hospital_insurance_guard_verification
    BEFORE INSERT OR UPDATE ON public.hospital_insurance
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

-- ----------------------------------------------------------------------------
-- 3. government_schemes (PM-JAY, CGHS, ECHS, ESIC, and state schemes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.government_schemes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scheme_code         TEXT NOT NULL UNIQUE CHECK (scheme_code ~ '^[A-Z0-9_-]+$'),
    scheme_name         TEXT NOT NULL CHECK (char_length(trim(scheme_name)) >= 2),
    scheme_level        TEXT NOT NULL CHECK (scheme_level IN ('central', 'state')),
    state_name          TEXT,
    description         TEXT,
    official_portal_url TEXT,
    eligibility_summary TEXT,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo             BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_state_scheme_requires_state CHECK (
        scheme_level <> 'state' OR char_length(trim(COALESCE(state_name, ''))) >= 2
    )
);

COMMENT ON TABLE public.government_schemes IS
    'Central and state government health schemes in India (e.g., PM-JAY, CGHS, ECHS, ESIC, and state schemes).';

DROP TRIGGER IF EXISTS trg_government_schemes_updated_at ON public.government_schemes;
CREATE TRIGGER trg_government_schemes_updated_at
    BEFORE UPDATE ON public.government_schemes
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. hospital_health_schemes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_health_schemes (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id            UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    government_scheme_id   UUID NOT NULL REFERENCES public.government_schemes(id) ON DELETE RESTRICT,
    empanelment_status     TEXT NOT NULL DEFAULT 'pending' CHECK (empanelment_status IN ('active', 'pending', 'suspended', 'expired')),
    empanelment_id         TEXT,
    applicable_specialties TEXT[] NOT NULL DEFAULT '{}',
    valid_from             DATE,
    valid_until            DATE,
    verification_status    TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'stale', 'rejected')),
    verified_at            TIMESTAMPTZ,
    verified_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    last_verified_at       TIMESTAMPTZ,
    notes                  TEXT,
    is_demo                BOOLEAN NOT NULL DEFAULT FALSE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_hospital_scheme_dates CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from),
    CONSTRAINT uq_hospital_health_scheme UNIQUE (hospital_id, government_scheme_id)
);

COMMENT ON TABLE public.hospital_health_schemes IS
    'Hospital empanelment status for government health schemes with validity dates and verification tracking.';

DROP TRIGGER IF EXISTS trg_hospital_health_schemes_updated_at ON public.hospital_health_schemes;
CREATE TRIGGER trg_hospital_health_schemes_updated_at
    BEFORE UPDATE ON public.hospital_health_schemes
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_hospital_health_schemes_guard_verification ON public.hospital_health_schemes;
CREATE TRIGGER trg_hospital_health_schemes_guard_verification
    BEFORE INSERT OR UPDATE ON public.hospital_health_schemes
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

-- ----------------------------------------------------------------------------
-- 5. scheme_packages
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scheme_packages (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    government_scheme_id UUID NOT NULL REFERENCES public.government_schemes(id) ON DELETE CASCADE,
    specialty_id         UUID REFERENCES public.specialties(id) ON DELETE SET NULL,
    package_code         TEXT NOT NULL CHECK (char_length(trim(package_code)) >= 2),
    package_name         TEXT NOT NULL CHECK (char_length(trim(package_name)) >= 2),
    specialty_name       TEXT,
    package_rate         NUMERIC(12, 2) NOT NULL CHECK (package_rate >= 0),
    currency             TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    eligibility_notes    TEXT,
    pre_auth_required    BOOLEAN NOT NULL DEFAULT TRUE,
    effective_from       DATE,
    effective_until      DATE,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo              BOOLEAN NOT NULL DEFAULT FALSE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_scheme_package_dates CHECK (effective_until IS NULL OR effective_from IS NULL OR effective_until >= effective_from),
    CONSTRAINT uq_scheme_package_code UNIQUE (government_scheme_id, package_code)
);

COMMENT ON TABLE public.scheme_packages IS
    'Standardized package rates and pre-authorization rules defined under government healthcare schemes.';

DROP TRIGGER IF EXISTS trg_scheme_packages_updated_at ON public.scheme_packages;
CREATE TRIGGER trg_scheme_packages_updated_at
    BEFORE UPDATE ON public.scheme_packages
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. insurance_verifications (separate eligibility & pre-auth per patient!)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.insurance_verifications (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id            UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    hospital_id           UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    patient_insurance_id  UUID REFERENCES public.patient_insurance(id) ON DELETE SET NULL,
    insurance_provider_id UUID REFERENCES public.insurance_providers(id) ON DELETE SET NULL,
    government_scheme_id  UUID REFERENCES public.government_schemes(id) ON DELETE SET NULL,
    scheme_package_id     UUID REFERENCES public.scheme_packages(id) ON DELETE SET NULL,
    treatment_package_id  UUID REFERENCES public.treatment_packages(id) ON DELETE SET NULL,
    eligibility_status    TEXT NOT NULL DEFAULT 'not_checked' CHECK (eligibility_status IN ('not_checked', 'pending', 'eligible', 'conditionally_eligible', 'not_eligible', 'requires_pre_auth')),
    pre_auth_status       TEXT NOT NULL DEFAULT 'not_required' CHECK (pre_auth_status IN ('not_required', 'pending', 'approved', 'partially_approved', 'rejected')),
    approved_amount       NUMERIC(12, 2) CHECK (approved_amount IS NULL OR approved_amount >= 0),
    exclusion_notes       TEXT,
    verification_notes    TEXT,
    verified_by           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    verified_at           TIMESTAMPTZ,
    expires_at            TIMESTAMPTZ,
    is_demo               BOOLEAN NOT NULL DEFAULT FALSE,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_insurance_verif_source CHECK (
        patient_insurance_id IS NOT NULL
        OR insurance_provider_id IS NOT NULL
        OR government_scheme_id IS NOT NULL
    )
);

COMMENT ON TABLE public.insurance_verifications IS
    'Tracks patient-specific, procedure-specific eligibility and pre-authorization separately from hospital empanelment.';

CREATE OR REPLACE FUNCTION public.validate_insurance_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_pi_patient UUID;
    v_tp_hosp UUID;
BEGIN
    IF NEW.patient_insurance_id IS NOT NULL THEN
        SELECT pi.patient_id INTO v_pi_patient
        FROM public.patient_insurance pi
        WHERE pi.id = NEW.patient_insurance_id;

        IF v_pi_patient IS DISTINCT FROM NEW.patient_id THEN
            RAISE EXCEPTION 'patient_insurance_id must belong to patient_id %.', NEW.patient_id;
        END IF;
    END IF;

    IF NEW.treatment_package_id IS NOT NULL THEN
        SELECT tp.hospital_id INTO v_tp_hosp
        FROM public.treatment_packages tp
        WHERE tp.id = NEW.treatment_package_id;

        IF v_tp_hosp IS DISTINCT FROM NEW.hospital_id THEN
            RAISE EXCEPTION 'treatment_package_id must belong to hospital_id %.', NEW.hospital_id;
        END IF;
    END IF;

    IF NEW.eligibility_status IN ('eligible', 'conditionally_eligible', 'not_eligible')
       AND NEW.verified_at IS NULL THEN
        NEW.verified_at := timezone('utc', now());
        NEW.verified_by := COALESCE(NEW.verified_by, auth.uid());
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_insurance_verifications_validate ON public.insurance_verifications;
CREATE TRIGGER trg_insurance_verifications_validate
    BEFORE INSERT OR UPDATE ON public.insurance_verifications
    FOR EACH ROW EXECUTE FUNCTION public.validate_insurance_verification();

DROP TRIGGER IF EXISTS trg_insurance_verifications_updated_at ON public.insurance_verifications;
CREATE TRIGGER trg_insurance_verifications_updated_at
    BEFORE UPDATE ON public.insurance_verifications
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Wire Phase 1 patient_insurance foreign keys
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_patient_insurance_provider') THEN
        ALTER TABLE public.patient_insurance
            ADD CONSTRAINT fk_patient_insurance_provider
            FOREIGN KEY (insurance_provider_id)
            REFERENCES public.insurance_providers(id)
            ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_patient_insurance_scheme') THEN
        ALTER TABLE public.patient_insurance
            ADD CONSTRAINT fk_patient_insurance_scheme
            FOREIGN KEY (government_scheme_id)
            REFERENCES public.government_schemes(id)
            ON DELETE SET NULL;
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- Safe Public View: v_verified_hospital_coverage
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_verified_hospital_coverage
WITH (security_invoker = true)
AS
SELECT
    hi.hospital_id,
    h.name AS hospital_name,
    h.city,
    h.state,
    'insurance'::TEXT AS coverage_kind,
    ip.provider_name AS entity_name,
    ip.provider_code AS entity_code,
    hi.network_status AS participation_status,
    hi.applicable_specialties,
    hi.empanelment_valid_until AS valid_until,
    hi.last_verified_at,
    'Empanelment does not guarantee coverage for every patient or procedure; verify eligibility separately.'::TEXT AS coverage_disclaimer,
    hi.is_demo
FROM public.hospital_insurance hi
JOIN public.hospitals h ON h.id = hi.hospital_id
JOIN public.insurance_providers ip ON ip.id = hi.insurance_provider_id
WHERE hi.verification_status = 'verified'
  AND hi.network_status IN ('cashless', 'reimbursement_only')
  AND (hi.empanelment_valid_until IS NULL OR hi.empanelment_valid_until >= CURRENT_DATE)
  AND h.is_active = TRUE
  AND h.verification_status = 'verified'
  AND ip.is_active = TRUE

UNION ALL

SELECT
    hhs.hospital_id,
    h.name AS hospital_name,
    h.city,
    h.state,
    'government_scheme'::TEXT AS coverage_kind,
    gs.scheme_name AS entity_name,
    gs.scheme_code AS entity_code,
    hhs.empanelment_status AS participation_status,
    hhs.applicable_specialties,
    hhs.valid_until,
    hhs.last_verified_at,
    'Empanelment does not guarantee coverage for every patient or procedure; verify eligibility separately.'::TEXT AS coverage_disclaimer,
    hhs.is_demo
FROM public.hospital_health_schemes hhs
JOIN public.hospitals h ON h.id = hhs.hospital_id
JOIN public.government_schemes gs ON gs.id = hhs.government_scheme_id
WHERE hhs.verification_status = 'verified'
  AND hhs.empanelment_status = 'active'
  AND (hhs.valid_until IS NULL OR hhs.valid_until >= CURRENT_DATE)
  AND h.is_active = TRUE
  AND h.verification_status = 'verified'
  AND gs.is_active = TRUE;

COMMENT ON VIEW public.v_verified_hospital_coverage IS
    'Combined verified view of insurer networks and government schemes accepted by active hospitals, with non-guarantee disclaimer.';

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_hospital_insurance_hospital ON public.hospital_insurance(hospital_id, network_status);
CREATE INDEX IF NOT EXISTS idx_hospital_insurance_provider ON public.hospital_insurance(insurance_provider_id);
CREATE INDEX IF NOT EXISTS idx_hospital_health_schemes_hospital ON public.hospital_health_schemes(hospital_id, empanelment_status);
CREATE INDEX IF NOT EXISTS idx_hospital_health_schemes_scheme ON public.hospital_health_schemes(government_scheme_id);
CREATE INDEX IF NOT EXISTS idx_scheme_packages_scheme ON public.scheme_packages(government_scheme_id, specialty_id);
CREATE INDEX IF NOT EXISTS idx_insurance_verifications_patient ON public.insurance_verifications(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_insurance_verifications_hospital ON public.insurance_verifications(hospital_id, eligibility_status);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.insurance_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_insurance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.government_schemes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_health_schemes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheme_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.insurance_verifications ENABLE ROW LEVEL SECURITY;

-- Reference catalogs: public read of active rows
DROP POLICY IF EXISTS insurance_providers_select_public ON public.insurance_providers;
CREATE POLICY insurance_providers_select_public ON public.insurance_providers
    FOR SELECT TO anon, authenticated
    USING (is_active = TRUE);

DROP POLICY IF EXISTS government_schemes_select_public ON public.government_schemes;
CREATE POLICY government_schemes_select_public ON public.government_schemes
    FOR SELECT TO anon, authenticated
    USING (is_active = TRUE);

DROP POLICY IF EXISTS scheme_packages_select_public ON public.scheme_packages;
CREATE POLICY scheme_packages_select_public ON public.scheme_packages
    FOR SELECT TO anon, authenticated
    USING (is_active = TRUE);

-- hospital_insurance
DROP POLICY IF EXISTS hospital_insurance_select_public_or_admin ON public.hospital_insurance;
CREATE POLICY hospital_insurance_select_public_or_admin ON public.hospital_insurance
    FOR SELECT TO anon, authenticated
    USING (
        (
            verification_status = 'verified'
            AND EXISTS (
                SELECT 1 FROM public.hospitals h
                WHERE h.id = hospital_id
                  AND h.is_active = TRUE
                  AND h.verification_status = 'verified'
            )
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS hospital_insurance_insert_admin ON public.hospital_insurance;
CREATE POLICY hospital_insurance_insert_admin ON public.hospital_insurance
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_insurance_update_admin ON public.hospital_insurance;
CREATE POLICY hospital_insurance_update_admin ON public.hospital_insurance
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_insurance_delete_admin ON public.hospital_insurance;
CREATE POLICY hospital_insurance_delete_admin ON public.hospital_insurance
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

-- hospital_health_schemes
DROP POLICY IF EXISTS hospital_health_schemes_select_public_or_admin ON public.hospital_health_schemes;
CREATE POLICY hospital_health_schemes_select_public_or_admin ON public.hospital_health_schemes
    FOR SELECT TO anon, authenticated
    USING (
        (
            verification_status = 'verified'
            AND EXISTS (
                SELECT 1 FROM public.hospitals h
                WHERE h.id = hospital_id
                  AND h.is_active = TRUE
                  AND h.verification_status = 'verified'
            )
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS hospital_health_schemes_insert_admin ON public.hospital_health_schemes;
CREATE POLICY hospital_health_schemes_insert_admin ON public.hospital_health_schemes
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_health_schemes_update_admin ON public.hospital_health_schemes;
CREATE POLICY hospital_health_schemes_update_admin ON public.hospital_health_schemes
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_health_schemes_delete_admin ON public.hospital_health_schemes;
CREATE POLICY hospital_health_schemes_delete_admin ON public.hospital_health_schemes
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

-- insurance_verifications (patient reads own; hospital billing/admin creates & updates)
DROP POLICY IF EXISTS insurance_verifications_select_patient_or_admin ON public.insurance_verifications;
CREATE POLICY insurance_verifications_select_patient_or_admin ON public.insurance_verifications
    FOR SELECT TO authenticated
    USING (
        patient_id = public.current_patient_id()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
    );

DROP POLICY IF EXISTS insurance_verifications_insert_admin ON public.insurance_verifications;
CREATE POLICY insurance_verifications_insert_admin ON public.insurance_verifications
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS insurance_verifications_update_admin ON public.insurance_verifications;
CREATE POLICY insurance_verifications_update_admin ON public.insurance_verifications
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));
