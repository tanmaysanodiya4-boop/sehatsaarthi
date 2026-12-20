-- ============================================================================
-- Migration 008: Emergency Response System (Module F)
-- ============================================================================
-- Tables created:
--   1. public.emergency_requests             - Patient emergency request + status
--   2. public.emergency_hospital_assignments - Matched hospitals notified
--   3. public.emergency_responses            - Hospital accept/reject audit log
--
-- View created:
--   - public.v_emergency_requests_for_hospital - Masks patient contact_phone
--     until the hospital has formally accepted the emergency assignment.
--
-- Safety Guardrails:
--   - An emergency request can NEVER be marked `accepted` unless a real
--     `decision = 'accepted'` row exists in `emergency_responses`.
--   - Supports simulated/demo hospitals via `is_demo = TRUE`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. emergency_requests
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.emergency_requests (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id              UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    request_time            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    emergency_description   TEXT NOT NULL CHECK (char_length(trim(emergency_description)) >= 5),
    severity_level          TEXT NOT NULL DEFAULT 'high' CHECK (severity_level IN ('critical', 'high', 'moderate', 'unknown')),
    required_specialty_id   UUID REFERENCES public.specialties(id) ON DELETE SET NULL,
    required_specialty_name TEXT,
    latitude                DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
    longitude               DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
    location_address        TEXT,
    contact_phone           TEXT NOT NULL CHECK (char_length(trim(contact_phone)) >= 7),
    overall_status          TEXT NOT NULL DEFAULT 'submitted' CHECK (overall_status IN ('submitted', 'notifying', 'pending_acceptance', 'accepted', 'rejected_all', 'cancelled', 'resolved')),
    accepted_hospital_id    UUID REFERENCES public.hospitals(id) ON DELETE SET NULL,
    confirmed_at            TIMESTAMPTZ,
    cancelled_at            TIMESTAMPTZ,
    cancellation_reason     TEXT,
    is_demo                 BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_emergency_coords_pair CHECK ((latitude IS NULL) = (longitude IS NULL)),
    CONSTRAINT chk_emergency_confirmed_fields CHECK (
        overall_status NOT IN ('accepted', 'resolved')
        OR (accepted_hospital_id IS NOT NULL AND confirmed_at IS NOT NULL)
    )
);

COMMENT ON TABLE public.emergency_requests IS
    'Patient emergency requests. Never marked accepted/confirmed without a real hospital acceptance record in emergency_responses.';

-- ----------------------------------------------------------------------------
-- 2. emergency_hospital_assignments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.emergency_hospital_assignments (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    emergency_request_id      UUID NOT NULL REFERENCES public.emergency_requests(id) ON DELETE CASCADE,
    hospital_id               UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    distance_km               NUMERIC(8, 2) CHECK (distance_km IS NULL OR distance_km >= 0),
    match_score               NUMERIC(5, 2) CHECK (match_score IS NULL OR (match_score >= 0 AND match_score <= 100)),
    has_required_specialty    BOOLEAN NOT NULL DEFAULT FALSE,
    available_beds_snapshot   INTEGER CHECK (available_beds_snapshot IS NULL OR available_beds_snapshot >= 0),
    doctor_available_snapshot BOOLEAN NOT NULL DEFAULT FALSE,
    notification_status       TEXT NOT NULL DEFAULT 'queued' CHECK (notification_status IN ('queued', 'sent', 'delivered', 'failed')),
    notified_at               TIMESTAMPTZ,
    assignment_status         TEXT NOT NULL DEFAULT 'pending' CHECK (assignment_status IN ('pending', 'accepted', 'rejected', 'expired')),
    is_demo                   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_emergency_hospital_assignment UNIQUE (emergency_request_id, hospital_id)
);

COMMENT ON TABLE public.emergency_hospital_assignments IS
    'Candidate connected hospitals matched and notified for an emergency request based on distance, specialty, doctor, and bed availability.';

-- ----------------------------------------------------------------------------
-- 3. emergency_responses
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.emergency_responses (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    emergency_request_id        UUID NOT NULL REFERENCES public.emergency_requests(id) ON DELETE CASCADE,
    hospital_id                 UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    assignment_id               UUID NOT NULL REFERENCES public.emergency_hospital_assignments(id) ON DELETE CASCADE,
    responded_by                UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    decision                    TEXT NOT NULL CHECK (decision IN ('accepted', 'rejected', 'need_more_info')),
    response_notes              TEXT,
    estimated_arrival_wait_mins INTEGER CHECK (estimated_arrival_wait_mins IS NULL OR estimated_arrival_wait_mins >= 0),
    assigned_bed_type           TEXT,
    responded_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.emergency_responses IS
    'Immutable log of hospital accept/reject responses to emergency requests with timestamps.';

-- ----------------------------------------------------------------------------
-- Security Helper Functions (avoid infinite RLS recursion)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_patient_owner_of_emergency(target_request_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.emergency_requests er
        JOIN public.patients p ON p.id = er.patient_id
        WHERE er.id = target_request_id
          AND p.auth_user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_hospital_assigned_to_emergency(target_request_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.emergency_hospital_assignments eha
        JOIN public.hospital_admins ha ON ha.hospital_id = eha.hospital_id
        WHERE eha.emergency_request_id = target_request_id
          AND ha.user_id = auth.uid()
          AND ha.is_active = TRUE
          AND ha.role IN ('owner', 'admin', 'emergency_desk')
    );
$$;

-- ----------------------------------------------------------------------------
-- Integrity & Acceptance Guard Triggers
-- ----------------------------------------------------------------------------
-- Guard: prevent marking emergency_requests as accepted without an accepted response row
CREATE OR REPLACE FUNCTION public.guard_emergency_confirmation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.overall_status = 'accepted'
       AND (TG_OP = 'INSERT' OR OLD.overall_status IS DISTINCT FROM 'accepted') THEN
        IF NEW.accepted_hospital_id IS NULL THEN
            RAISE EXCEPTION 'Cannot mark emergency request accepted without accepted_hospital_id.';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM public.emergency_responses er
            WHERE er.emergency_request_id = NEW.id
              AND er.hospital_id = NEW.accepted_hospital_id
              AND er.decision = 'accepted'
        ) THEN
            RAISE EXCEPTION 'Emergency request cannot be marked accepted until the hospital submits an accepted row in emergency_responses.';
        END IF;

        NEW.confirmed_at := COALESCE(NEW.confirmed_at, timezone('utc', now()));
    END IF;

    IF NEW.overall_status = 'cancelled' AND (TG_OP = 'UPDATE' AND OLD.overall_status IS DISTINCT FROM 'cancelled') THEN
        NEW.cancelled_at := COALESCE(NEW.cancelled_at, timezone('utc', now()));
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_emergency_requests_guard_confirm ON public.emergency_requests;
CREATE TRIGGER trg_emergency_requests_guard_confirm
    BEFORE INSERT OR UPDATE ON public.emergency_requests
    FOR EACH ROW EXECUTE FUNCTION public.guard_emergency_confirmation();

DROP TRIGGER IF EXISTS trg_emergency_requests_updated_at ON public.emergency_requests;
CREATE TRIGGER trg_emergency_requests_updated_at
    BEFORE UPDATE ON public.emergency_requests
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_emergency_assignments_updated_at ON public.emergency_hospital_assignments;
CREATE TRIGGER trg_emergency_assignments_updated_at
    BEFORE UPDATE ON public.emergency_hospital_assignments
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Validate assignment matches (emergency_request_id, hospital_id) before saving response
CREATE OR REPLACE FUNCTION public.validate_emergency_response_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_req_id UUID;
    v_hosp_id UUID;
BEGIN
    SELECT eha.emergency_request_id, eha.hospital_id
    INTO v_req_id, v_hosp_id
    FROM public.emergency_hospital_assignments eha
    WHERE eha.id = NEW.assignment_id;

    IF v_req_id IS NULL THEN
        RAISE EXCEPTION 'Referenced assignment_id % does not exist.', NEW.assignment_id;
    END IF;

    IF NEW.emergency_request_id <> v_req_id OR NEW.hospital_id <> v_hosp_id THEN
        RAISE EXCEPTION 'emergency_responses request/hospital must match assignment_id %.', NEW.assignment_id;
    END IF;

    NEW.responded_by := COALESCE(NEW.responded_by, auth.uid());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_emergency_responses_validate ON public.emergency_responses;
CREATE TRIGGER trg_emergency_responses_validate
    BEFORE INSERT ON public.emergency_responses
    FOR EACH ROW EXECUTE FUNCTION public.validate_emergency_response_assignment();

-- Sync assignment status and confirm emergency request when a hospital accepts
CREATE OR REPLACE FUNCTION public.sync_emergency_after_response()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_current_status TEXT;
    v_pending_count INT;
BEGIN
    IF NEW.decision = 'accepted' THEN
        UPDATE public.emergency_hospital_assignments
        SET assignment_status = 'accepted'
        WHERE id = NEW.assignment_id;

        SELECT overall_status INTO v_current_status
        FROM public.emergency_requests
        WHERE id = NEW.emergency_request_id
        FOR UPDATE;

        IF v_current_status IN ('submitted', 'notifying', 'pending_acceptance') THEN
            UPDATE public.emergency_requests
            SET overall_status = 'accepted',
                accepted_hospital_id = NEW.hospital_id,
                confirmed_at = NEW.responded_at
            WHERE id = NEW.emergency_request_id;
        END IF;

    ELSIF NEW.decision = 'rejected' THEN
        UPDATE public.emergency_hospital_assignments
        SET assignment_status = 'rejected'
        WHERE id = NEW.assignment_id;

        SELECT count(*) INTO v_pending_count
        FROM public.emergency_hospital_assignments
        WHERE emergency_request_id = NEW.emergency_request_id
          AND assignment_status = 'pending';

        IF v_pending_count = 0 THEN
            UPDATE public.emergency_requests
            SET overall_status = 'rejected_all'
            WHERE id = NEW.emergency_request_id
              AND overall_status IN ('submitted', 'notifying', 'pending_acceptance');
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_emergency_responses_sync ON public.emergency_responses;
CREATE TRIGGER trg_emergency_responses_sync
    AFTER INSERT ON public.emergency_responses
    FOR EACH ROW EXECUTE FUNCTION public.sync_emergency_after_response();

-- ----------------------------------------------------------------------------
-- Privacy-Safe Hospital View: hides patient phone until accepted!
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_emergency_requests_for_hospital
WITH (security_invoker = true)
AS
SELECT
    er.id AS emergency_request_id,
    eha.id AS assignment_id,
    eha.hospital_id,
    er.request_time,
    er.emergency_description,
    er.severity_level,
    er.required_specialty_id,
    er.required_specialty_name,
    er.latitude,
    er.longitude,
    er.location_address,
    CASE
        WHEN eha.assignment_status = 'accepted' THEN er.contact_phone
        ELSE NULL
    END AS patient_contact_phone,
    eha.distance_km,
    eha.match_score,
    eha.assignment_status,
    er.overall_status,
    er.is_demo
FROM public.emergency_hospital_assignments eha
JOIN public.emergency_requests er ON er.id = eha.emergency_request_id;

COMMENT ON VIEW public.v_emergency_requests_for_hospital IS
    'Hospital-facing emergency view that reveals patient contact phone ONLY after the hospital accepts the assignment.';

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_emergency_requests_patient ON public.emergency_requests(patient_id, request_time DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_requests_status ON public.emergency_requests(overall_status, request_time DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_assignments_hospital ON public.emergency_hospital_assignments(hospital_id, assignment_status);
CREATE INDEX IF NOT EXISTS idx_emergency_assignments_request ON public.emergency_hospital_assignments(emergency_request_id);
CREATE INDEX IF NOT EXISTS idx_emergency_responses_request ON public.emergency_responses(emergency_request_id, responded_at DESC);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.emergency_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_hospital_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_responses ENABLE ROW LEVEL SECURITY;

-- emergency_requests
DROP POLICY IF EXISTS emergency_requests_select_owner_or_assigned ON public.emergency_requests;
CREATE POLICY emergency_requests_select_owner_or_assigned ON public.emergency_requests
    FOR SELECT TO authenticated
    USING (
        patient_id = public.current_patient_id()
        OR public.is_hospital_assigned_to_emergency(id)
    );

DROP POLICY IF EXISTS emergency_requests_insert_patient ON public.emergency_requests;
CREATE POLICY emergency_requests_insert_patient ON public.emergency_requests
    FOR INSERT TO authenticated
    WITH CHECK (
        patient_id = public.current_patient_id()
        AND overall_status = 'submitted'
        AND accepted_hospital_id IS NULL
        AND confirmed_at IS NULL
    );

DROP POLICY IF EXISTS emergency_requests_update_patient_cancel ON public.emergency_requests;
CREATE POLICY emergency_requests_update_patient_cancel ON public.emergency_requests
    FOR UPDATE TO authenticated
    USING (
        patient_id = public.current_patient_id()
        AND overall_status IN ('submitted', 'notifying', 'pending_acceptance')
    )
    WITH CHECK (
        patient_id = public.current_patient_id()
        AND overall_status = 'cancelled'
    );

-- emergency_hospital_assignments (created by backend service_role; readable by patient & assigned hospital)
DROP POLICY IF EXISTS emergency_assignments_select_owner_or_hospital ON public.emergency_hospital_assignments;
CREATE POLICY emergency_assignments_select_owner_or_hospital ON public.emergency_hospital_assignments
    FOR SELECT TO authenticated
    USING (
        public.is_patient_owner_of_emergency(emergency_request_id)
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'emergency_desk'])
    );

-- emergency_responses (hospital emergency desk inserts response; immutable afterwards)
DROP POLICY IF EXISTS emergency_responses_select_owner_or_hospital ON public.emergency_responses;
CREATE POLICY emergency_responses_select_owner_or_hospital ON public.emergency_responses
    FOR SELECT TO authenticated
    USING (
        public.is_patient_owner_of_emergency(emergency_request_id)
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'emergency_desk'])
    );

DROP POLICY IF EXISTS emergency_responses_insert_hospital ON public.emergency_responses;
CREATE POLICY emergency_responses_insert_hospital ON public.emergency_responses
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'emergency_desk'])
    );
