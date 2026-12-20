-- ============================================================================
-- Migration 006: Facilities, Services, Diagnostics & Treatment Packages
--                (Module B - Part 2 & Module D - Part 2)
-- ============================================================================
-- Tables created:
--   1. public.hospital_facilities   - Physical facilities/equipment (ICU, MRI, etc.)
--   2. public.hospital_services     - Clinical departments/services per hospital
--   3. public.diagnostic_categories - Standardized diagnostic test categories
--   4. public.hospital_diagnostics  - Hospital-specific diagnostic test pricing
--   5. public.treatment_packages    - Bundled procedure/treatment packages
--
-- Also:
--   - Creates safe public view `public.v_verified_diagnostics` (<= 90 days)
--   - Wires formal FKs from `hospital_prices.diagnostic_id` and
--     `hospital_prices.treatment_package_id` to the new tables
--   - Upgrades `validate_hospital_price_refs()` to block cross-hospital links
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. hospital_facilities
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_facilities (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id         UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    facility_name       TEXT NOT NULL CHECK (char_length(trim(facility_name)) >= 2),
    facility_category   TEXT NOT NULL DEFAULT 'general' CHECK (facility_category IN ('critical_care', 'imaging', 'laboratory', 'pharmacy', 'emergency', 'surgical', 'blood_bank', 'accessibility', 'general')),
    availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'limited', 'temporarily_unavailable', 'unavailable')),
    is_24x7             BOOLEAN NOT NULL DEFAULT FALSE,
    description         TEXT,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'stale', 'rejected')),
    verified_at         TIMESTAMPTZ,
    verified_by         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    last_verified_at    TIMESTAMPTZ,
    is_demo             BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_hospital_facility_name UNIQUE (hospital_id, facility_name)
);

COMMENT ON TABLE public.hospital_facilities IS
    'Physical equipment and facilities available at a hospital (e.g., ICU, MRI, CT scan, blood bank, 24x7 pharmacy).';

DROP TRIGGER IF EXISTS trg_hospital_facilities_updated_at ON public.hospital_facilities;
CREATE TRIGGER trg_hospital_facilities_updated_at
    BEFORE UPDATE ON public.hospital_facilities
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_hospital_facilities_guard_verification ON public.hospital_facilities;
CREATE TRIGGER trg_hospital_facilities_guard_verification
    BEFORE INSERT OR UPDATE ON public.hospital_facilities
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

-- ----------------------------------------------------------------------------
-- 2. hospital_services
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_services (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id         UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    specialty_id        UUID REFERENCES public.specialties(id) ON DELETE SET NULL,
    service_name        TEXT NOT NULL CHECK (char_length(trim(service_name)) >= 2),
    description         TEXT,
    emergency_supported BOOLEAN NOT NULL DEFAULT FALSE,
    is_available        BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo             BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_hospital_service_name UNIQUE (hospital_id, service_name)
);

COMMENT ON TABLE public.hospital_services IS
    'Clinical services and departments provided by a hospital, optionally linked to standardized specialties.';

DROP TRIGGER IF EXISTS trg_hospital_services_updated_at ON public.hospital_services;
CREATE TRIGGER trg_hospital_services_updated_at
    BEFORE UPDATE ON public.hospital_services
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. diagnostic_categories
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.diagnostic_categories (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_code TEXT NOT NULL UNIQUE CHECK (category_code ~ '^[a-z0-9_]+$'),
    category_name TEXT NOT NULL UNIQUE CHECK (char_length(trim(category_name)) >= 2),
    description   TEXT,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.diagnostic_categories IS
    'Standard categories for lab tests and imaging (e.g., Pathology, Radiology, Cardiology Diagnostics).';

DROP TRIGGER IF EXISTS trg_diagnostic_categories_updated_at ON public.diagnostic_categories;
CREATE TRIGGER trg_diagnostic_categories_updated_at
    BEFORE UPDATE ON public.diagnostic_categories
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. hospital_diagnostics
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_diagnostics (
    id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id                UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    category_id                UUID NOT NULL REFERENCES public.diagnostic_categories(id) ON DELETE RESTRICT,
    test_name                  TEXT NOT NULL CHECK (char_length(trim(test_name)) >= 2),
    test_code                  TEXT,
    price                      NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    currency                   TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    preparation_instructions   TEXT,
    expected_report_time_hours NUMERIC(6, 2) CHECK (expected_report_time_hours IS NULL OR expected_report_time_hours > 0),
    sample_type                TEXT,
    availability_status        TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'appointment_required', 'temporarily_unavailable', 'unavailable')),
    source_type                TEXT NOT NULL DEFAULT 'hospital_published' CHECK (source_type IN ('hospital_published', 'hospital_authorized', 'public_tariff', 'demo_synthetic')),
    verification_status        TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'stale', 'rejected')),
    verified_at                TIMESTAMPTZ,
    verified_by                UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    last_updated_at            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_by                 UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_active                  BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo                    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at                 TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_hospital_diagnostic_test UNIQUE (hospital_id, test_name)
);

COMMENT ON TABLE public.hospital_diagnostics IS
    'Hospital-specific diagnostic tests with price, preparation guidance, expected report time, and verification status.';

CREATE OR REPLACE FUNCTION public.touch_hospital_diagnostics_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.last_updated_at := timezone('utc', now());
    NEW.updated_at := timezone('utc', now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hospital_diagnostics_touch ON public.hospital_diagnostics;
CREATE TRIGGER trg_hospital_diagnostics_touch
    BEFORE UPDATE ON public.hospital_diagnostics
    FOR EACH ROW EXECUTE FUNCTION public.touch_hospital_diagnostics_updated();

DROP TRIGGER IF EXISTS trg_hospital_diagnostics_guard_verification ON public.hospital_diagnostics;
CREATE TRIGGER trg_hospital_diagnostics_guard_verification
    BEFORE INSERT OR UPDATE ON public.hospital_diagnostics
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

-- ----------------------------------------------------------------------------
-- 5. treatment_packages
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.treatment_packages (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id         UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    specialty_id        UUID REFERENCES public.specialties(id) ON DELETE SET NULL,
    package_name        TEXT NOT NULL CHECK (char_length(trim(package_name)) >= 2),
    package_code        TEXT,
    description         TEXT,
    inclusions          TEXT[] NOT NULL DEFAULT '{}',
    exclusions          TEXT[] NOT NULL DEFAULT '{}',
    estimated_stay_days SMALLINT CHECK (estimated_stay_days IS NULL OR estimated_stay_days >= 0),
    room_type           TEXT CHECK (room_type IS NULL OR room_type IN ('general_ward', 'semi_private', 'private_non_ac', 'private_ac', 'deluxe', 'icu', 'hdu', 'daycare', 'varies')),
    published_price     NUMERIC(12, 2) NOT NULL CHECK (published_price >= 0),
    package_price_min   NUMERIC(12, 2) CHECK (package_price_min IS NULL OR package_price_min >= 0),
    package_price_max   NUMERIC(12, 2) CHECK (package_price_max IS NULL OR package_price_max >= 0),
    currency            TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    source_type         TEXT NOT NULL DEFAULT 'hospital_published' CHECK (source_type IN ('hospital_published', 'hospital_authorized', 'public_tariff', 'demo_synthetic')),
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'stale', 'rejected')),
    verified_at         TIMESTAMPTZ,
    verified_by         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    last_updated_at     TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo             BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_treatment_package_range CHECK (package_price_min IS NULL OR package_price_max IS NULL OR package_price_max >= package_price_min),
    CONSTRAINT uq_treatment_package_name UNIQUE (hospital_id, package_name)
);

COMMENT ON TABLE public.treatment_packages IS
    'Hospital-published bundled treatment/procedure packages with clear inclusions, exclusions, and indicative ranges.';

CREATE OR REPLACE FUNCTION public.touch_treatment_packages_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.last_updated_at := timezone('utc', now());
    NEW.updated_at := timezone('utc', now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_treatment_packages_touch ON public.treatment_packages;
CREATE TRIGGER trg_treatment_packages_touch
    BEFORE UPDATE ON public.treatment_packages
    FOR EACH ROW EXECUTE FUNCTION public.touch_treatment_packages_updated();

DROP TRIGGER IF EXISTS trg_treatment_packages_guard_verification ON public.treatment_packages;
CREATE TRIGGER trg_treatment_packages_guard_verification
    BEFORE INSERT OR UPDATE ON public.treatment_packages
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

-- ----------------------------------------------------------------------------
-- Wire Phase 1 hospital_prices foreign keys to diagnostics & packages
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_hospital_prices_diagnostic'
    ) THEN
        ALTER TABLE public.hospital_prices
            ADD CONSTRAINT fk_hospital_prices_diagnostic
            FOREIGN KEY (diagnostic_id)
            REFERENCES public.hospital_diagnostics(id)
            ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_hospital_prices_package'
    ) THEN
        ALTER TABLE public.hospital_prices
            ADD CONSTRAINT fk_hospital_prices_package
            FOREIGN KEY (treatment_package_id)
            REFERENCES public.treatment_packages(id)
            ON DELETE SET NULL;
    END IF;
END $$;

-- Upgrade cross-hospital consistency validator to cover diagnostics & packages
CREATE OR REPLACE FUNCTION public.validate_hospital_price_refs()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    ref_hospital_id UUID;
BEGIN
    IF NEW.doctor_id IS NOT NULL THEN
        SELECT d.hospital_id INTO ref_hospital_id FROM public.doctors d WHERE d.id = NEW.doctor_id;
        IF ref_hospital_id IS DISTINCT FROM NEW.hospital_id THEN
            RAISE EXCEPTION 'hospital_prices.doctor_id must belong to hospital_id %.', NEW.hospital_id;
        END IF;
    END IF;

    IF NEW.hospital_room_id IS NOT NULL THEN
        SELECT r.hospital_id INTO ref_hospital_id FROM public.hospital_rooms r WHERE r.id = NEW.hospital_room_id;
        IF ref_hospital_id IS DISTINCT FROM NEW.hospital_id THEN
            RAISE EXCEPTION 'hospital_prices.hospital_room_id must belong to hospital_id %.', NEW.hospital_id;
        END IF;
    END IF;

    IF NEW.diagnostic_id IS NOT NULL THEN
        SELECT hd.hospital_id INTO ref_hospital_id FROM public.hospital_diagnostics hd WHERE hd.id = NEW.diagnostic_id;
        IF ref_hospital_id IS DISTINCT FROM NEW.hospital_id THEN
            RAISE EXCEPTION 'hospital_prices.diagnostic_id must belong to hospital_id %.', NEW.hospital_id;
        END IF;
    END IF;

    IF NEW.treatment_package_id IS NOT NULL THEN
        SELECT tp.hospital_id INTO ref_hospital_id FROM public.treatment_packages tp WHERE tp.id = NEW.treatment_package_id;
        IF ref_hospital_id IS DISTINCT FROM NEW.hospital_id THEN
            RAISE EXCEPTION 'hospital_prices.treatment_package_id must belong to hospital_id %.', NEW.hospital_id;
        END IF;
    END IF;

    NEW.last_updated_at := timezone('utc', now());
    RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- Public View: v_verified_diagnostics (90-day freshness window)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_verified_diagnostics
WITH (security_invoker = true)
AS
SELECT
    hd.id,
    hd.hospital_id,
    h.name AS hospital_name,
    h.city,
    h.state,
    dc.category_name,
    hd.test_name,
    hd.test_code,
    hd.price,
    hd.currency,
    hd.preparation_instructions,
    hd.expected_report_time_hours,
    hd.sample_type,
    hd.availability_status,
    hd.source_type,
    hd.verification_status,
    hd.last_updated_at,
    hd.is_demo
FROM public.hospital_diagnostics hd
JOIN public.hospitals h ON h.id = hd.hospital_id
JOIN public.diagnostic_categories dc ON dc.id = hd.category_id
WHERE hd.is_active = TRUE
  AND hd.verification_status = 'verified'
  AND hd.last_updated_at >= timezone('utc', now()) - INTERVAL '90 days'
  AND h.is_active = TRUE
  AND h.verification_status = 'verified'
  AND dc.is_active = TRUE;

COMMENT ON VIEW public.v_verified_diagnostics IS
    'Shows only verified, active diagnostic tests updated within 90 days from verified hospitals.';

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_hospital_facilities_hospital ON public.hospital_facilities(hospital_id, facility_category);
CREATE INDEX IF NOT EXISTS idx_hospital_services_hospital ON public.hospital_services(hospital_id) WHERE is_available = TRUE;
CREATE INDEX IF NOT EXISTS idx_hospital_services_specialty ON public.hospital_services(specialty_id) WHERE is_available = TRUE;
CREATE INDEX IF NOT EXISTS idx_hospital_diagnostics_compare
    ON public.hospital_diagnostics(category_id, price ASC)
    WHERE is_active = TRUE AND verification_status = 'verified';
CREATE INDEX IF NOT EXISTS idx_hospital_diagnostics_hospital ON public.hospital_diagnostics(hospital_id);
CREATE INDEX IF NOT EXISTS idx_treatment_packages_compare
    ON public.treatment_packages(specialty_id, published_price ASC)
    WHERE is_active = TRUE AND verification_status = 'verified';
CREATE INDEX IF NOT EXISTS idx_treatment_packages_hospital ON public.treatment_packages(hospital_id);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.hospital_facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnostic_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_diagnostics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treatment_packages ENABLE ROW LEVEL SECURITY;

-- diagnostic_categories: public read of active items
DROP POLICY IF EXISTS diagnostic_categories_select_public ON public.diagnostic_categories;
CREATE POLICY diagnostic_categories_select_public ON public.diagnostic_categories
    FOR SELECT TO anon, authenticated
    USING (is_active = TRUE);

-- hospital_facilities
DROP POLICY IF EXISTS hospital_facilities_select_public_or_admin ON public.hospital_facilities;
CREATE POLICY hospital_facilities_select_public_or_admin ON public.hospital_facilities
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

DROP POLICY IF EXISTS hospital_facilities_insert_admin ON public.hospital_facilities;
CREATE POLICY hospital_facilities_insert_admin ON public.hospital_facilities
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']));

DROP POLICY IF EXISTS hospital_facilities_update_admin ON public.hospital_facilities;
CREATE POLICY hospital_facilities_update_admin ON public.hospital_facilities
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']));

DROP POLICY IF EXISTS hospital_facilities_delete_admin ON public.hospital_facilities;
CREATE POLICY hospital_facilities_delete_admin ON public.hospital_facilities
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

-- hospital_services
DROP POLICY IF EXISTS hospital_services_select_public_or_admin ON public.hospital_services;
CREATE POLICY hospital_services_select_public_or_admin ON public.hospital_services
    FOR SELECT TO anon, authenticated
    USING (
        (
            is_available = TRUE
            AND EXISTS (
                SELECT 1 FROM public.hospitals h
                WHERE h.id = hospital_id
                  AND h.is_active = TRUE
                  AND h.verification_status = 'verified'
            )
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS hospital_services_insert_admin ON public.hospital_services;
CREATE POLICY hospital_services_insert_admin ON public.hospital_services
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']));

DROP POLICY IF EXISTS hospital_services_update_admin ON public.hospital_services;
CREATE POLICY hospital_services_update_admin ON public.hospital_services
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']));

DROP POLICY IF EXISTS hospital_services_delete_admin ON public.hospital_services;
CREATE POLICY hospital_services_delete_admin ON public.hospital_services
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

-- hospital_diagnostics
DROP POLICY IF EXISTS hospital_diagnostics_select_public_or_admin ON public.hospital_diagnostics;
CREATE POLICY hospital_diagnostics_select_public_or_admin ON public.hospital_diagnostics
    FOR SELECT TO anon, authenticated
    USING (
        (
            is_active = TRUE
            AND verification_status = 'verified'
            AND EXISTS (
                SELECT 1 FROM public.hospitals h
                WHERE h.id = hospital_id
                  AND h.is_active = TRUE
                  AND h.verification_status = 'verified'
            )
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS hospital_diagnostics_insert_admin ON public.hospital_diagnostics;
CREATE POLICY hospital_diagnostics_insert_admin ON public.hospital_diagnostics
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_diagnostics_update_admin ON public.hospital_diagnostics;
CREATE POLICY hospital_diagnostics_update_admin ON public.hospital_diagnostics
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_diagnostics_delete_admin ON public.hospital_diagnostics;
CREATE POLICY hospital_diagnostics_delete_admin ON public.hospital_diagnostics
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

-- treatment_packages
DROP POLICY IF EXISTS treatment_packages_select_public_or_admin ON public.treatment_packages;
CREATE POLICY treatment_packages_select_public_or_admin ON public.treatment_packages
    FOR SELECT TO anon, authenticated
    USING (
        (
            is_active = TRUE
            AND verification_status = 'verified'
            AND EXISTS (
                SELECT 1 FROM public.hospitals h
                WHERE h.id = hospital_id
                  AND h.is_active = TRUE
                  AND h.verification_status = 'verified'
            )
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS treatment_packages_insert_admin ON public.treatment_packages;
CREATE POLICY treatment_packages_insert_admin ON public.treatment_packages
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS treatment_packages_update_admin ON public.treatment_packages;
CREATE POLICY treatment_packages_update_admin ON public.treatment_packages
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS treatment_packages_delete_admin ON public.treatment_packages;
CREATE POLICY treatment_packages_delete_admin ON public.treatment_packages
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));
