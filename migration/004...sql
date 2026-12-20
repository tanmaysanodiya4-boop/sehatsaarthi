-- ============================================================================
-- Migration 004: Doctor Management (Module C)
-- ============================================================================
-- Tables created:
--   1. public.doctors            - Doctor profile, credentials, fees, hospital link
--   2. public.doctor_specialties - Many-to-many doctor <-> specialty mapping
--   3. public.doctor_schedules   - Weekly OPD and teleconsultation availability
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. doctors
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.doctors (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id          UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    auth_user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    full_name            TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    qualifications       TEXT NOT NULL,
    registration_number  TEXT,
    registration_council TEXT,
    years_of_experience  SMALLINT CHECK (years_of_experience IS NULL OR (years_of_experience >= 0 AND years_of_experience <= 80)),
    consultation_fee     NUMERIC(10, 2) NOT NULL CHECK (consultation_fee >= 0),
    follow_up_fee        NUMERIC(10, 2) CHECK (follow_up_fee IS NULL OR follow_up_fee >= 0),
    currency             TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    languages_spoken     TEXT[] NOT NULL DEFAULT ARRAY['en', 'hi'],
    bio                  TEXT,
    is_available         BOOLEAN NOT NULL DEFAULT TRUE,
    verification_status  TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'suspended', 'rejected')),
    verified_at          TIMESTAMPTZ,
    verified_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo              BOOLEAN NOT NULL DEFAULT FALSE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.doctors IS
    'Doctors affiliated with hospitals, including qualifications, NMC/SMC registration, experience, and consultation fees.';

DROP TRIGGER IF EXISTS trg_doctors_updated_at ON public.doctors;
CREATE TRIGGER trg_doctors_updated_at
    BEFORE UPDATE ON public.doctors
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_doctors_guard_verification ON public.doctors;
CREATE TRIGGER trg_doctors_guard_verification
    BEFORE INSERT OR UPDATE ON public.doctors
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

-- ----------------------------------------------------------------------------
-- 2. doctor_specialties
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.doctor_specialties (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id    UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
    specialty_id UUID NOT NULL REFERENCES public.specialties(id) ON DELETE RESTRICT,
    is_primary   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_doctor_specialty UNIQUE (doctor_id, specialty_id)
);

COMMENT ON TABLE public.doctor_specialties IS
    'Maps doctors to one or more standardized medical specialties, with at most one primary specialty.';

-- ----------------------------------------------------------------------------
-- 3. doctor_schedules
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.doctor_schedules (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id             UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
    hospital_id           UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    day_of_week           SMALLINT NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6), -- 0=Sunday .. 6=Saturday
    start_time            TIME NOT NULL,
    end_time              TIME NOT NULL,
    slot_duration_minutes SMALLINT NOT NULL DEFAULT 15 CHECK (slot_duration_minutes >= 5 AND slot_duration_minutes <= 180),
    max_patients          INTEGER CHECK (max_patients IS NULL OR max_patients > 0),
    consultation_mode     TEXT NOT NULL DEFAULT 'in_person' CHECK (consultation_mode IN ('in_person', 'teleconsult', 'both')),
    is_active             BOOLEAN NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_doctor_schedule_time CHECK (end_time > start_time)
);

COMMENT ON TABLE public.doctor_schedules IS
    'Weekly recurring consultation schedule slots for doctors at their hospital.';

-- Enforce that doctor_schedules.hospital_id matches doctors.hospital_id
CREATE OR REPLACE FUNCTION public.validate_doctor_schedule_hospital()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    doc_hospital_id UUID;
BEGIN
    SELECT d.hospital_id INTO doc_hospital_id
    FROM public.doctors d
    WHERE d.id = NEW.doctor_id;

    IF doc_hospital_id IS NULL THEN
        RAISE EXCEPTION 'Referenced doctor_id % does not exist.', NEW.doctor_id;
    END IF;

    IF NEW.hospital_id <> doc_hospital_id THEN
        RAISE EXCEPTION 'doctor_schedules.hospital_id (%) must match doctors.hospital_id (%).',
            NEW.hospital_id, doc_hospital_id;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_doctor_schedules_validate_hospital ON public.doctor_schedules;
CREATE TRIGGER trg_doctor_schedules_validate_hospital
    BEFORE INSERT OR UPDATE ON public.doctor_schedules
    FOR EACH ROW EXECUTE FUNCTION public.validate_doctor_schedule_hospital();

DROP TRIGGER IF EXISTS trg_doctor_schedules_updated_at ON public.doctor_schedules;
CREATE TRIGGER trg_doctor_schedules_updated_at
    BEFORE UPDATE ON public.doctor_schedules
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_doctors_hospital_id ON public.doctors(hospital_id) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_doctors_fee_asc ON public.doctors(consultation_fee ASC) WHERE is_active = TRUE AND verification_status = 'verified';
CREATE INDEX IF NOT EXISTS idx_doctor_specialties_specialty ON public.doctor_specialties(specialty_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_doctor_specialties_one_primary
    ON public.doctor_specialties(doctor_id)
    WHERE is_primary = TRUE;
CREATE INDEX IF NOT EXISTS idx_doctor_schedules_lookup ON public.doctor_schedules(doctor_id, day_of_week) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_doctor_schedules_hospital ON public.doctor_schedules(hospital_id, day_of_week) WHERE is_active = TRUE;

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_specialties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_schedules ENABLE ROW LEVEL SECURITY;

-- doctors
DROP POLICY IF EXISTS doctors_select_public_or_admin ON public.doctors;
CREATE POLICY doctors_select_public_or_admin ON public.doctors
    FOR SELECT TO anon, authenticated
    USING (
        (
            is_active = TRUE
            AND verification_status = 'verified'
            AND EXISTS (
                SELECT 1 FROM public.hospitals h
                WHERE h.id = hospital_id
                  AND h.verification_status = 'verified'
                  AND h.is_active = TRUE
            )
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS doctors_insert_admin ON public.doctors;
CREATE POLICY doctors_insert_admin ON public.doctors
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']));

DROP POLICY IF EXISTS doctors_update_admin ON public.doctors;
CREATE POLICY doctors_update_admin ON public.doctors
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']));

DROP POLICY IF EXISTS doctors_delete_admin ON public.doctors;
CREATE POLICY doctors_delete_admin ON public.doctors
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

-- doctor_specialties
DROP POLICY IF EXISTS doctor_specialties_select_public_or_admin ON public.doctor_specialties;
CREATE POLICY doctor_specialties_select_public_or_admin ON public.doctor_specialties
    FOR SELECT TO anon, authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.doctors d
            JOIN public.hospitals h ON h.id = d.hospital_id
            WHERE d.id = doctor_id
              AND (
                  (d.is_active = TRUE AND d.verification_status = 'verified'
                   AND h.is_active = TRUE AND h.verification_status = 'verified')
                  OR public.is_hospital_admin(d.hospital_id)
              )
        )
    );

DROP POLICY IF EXISTS doctor_specialties_insert_admin ON public.doctor_specialties;
CREATE POLICY doctor_specialties_insert_admin ON public.doctor_specialties
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.doctors d
            WHERE d.id = doctor_id
              AND public.is_hospital_admin(d.hospital_id, ARRAY['owner', 'admin', 'staff'])
        )
    );

DROP POLICY IF EXISTS doctor_specialties_delete_admin ON public.doctor_specialties;
CREATE POLICY doctor_specialties_delete_admin ON public.doctor_specialties
    FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.doctors d
            WHERE d.id = doctor_id
              AND public.is_hospital_admin(d.hospital_id, ARRAY['owner', 'admin', 'staff'])
        )
    );

-- doctor_schedules
DROP POLICY IF EXISTS doctor_schedules_select_public_or_admin ON public.doctor_schedules;
CREATE POLICY doctor_schedules_select_public_or_admin ON public.doctor_schedules
    FOR SELECT TO anon, authenticated
    USING (
        (
            is_active = TRUE
            AND EXISTS (
                SELECT 1 FROM public.doctors d
                JOIN public.hospitals h ON h.id = d.hospital_id
                WHERE d.id = doctor_id
                  AND d.is_active = TRUE
                  AND d.verification_status = 'verified'
                  AND h.is_active = TRUE
                  AND h.verification_status = 'verified'
            )
        )
        OR public.is_hospital_admin(hospital_id)
    );

DROP POLICY IF EXISTS doctor_schedules_insert_admin ON public.doctor_schedules;
CREATE POLICY doctor_schedules_insert_admin ON public.doctor_schedules
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']));

DROP POLICY IF EXISTS doctor_schedules_update_admin ON public.doctor_schedules;
CREATE POLICY doctor_schedules_update_admin ON public.doctor_schedules
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff']));

DROP POLICY IF EXISTS doctor_schedules_delete_admin ON public.doctor_schedules;
CREATE POLICY doctor_schedules_delete_admin ON public.doctor_schedules
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));
