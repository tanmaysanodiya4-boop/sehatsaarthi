-- ============================================================================
-- Migration 009: Appointment Management (Module G)
-- ============================================================================
-- Tables created:
--   1. public.appointments                - Patient <-> doctor <-> hospital bookings
--   2. public.appointment_status_history  - Automatic immutable status timeline
--
-- Safeguards:
--   - Partial UNIQUE index blocks double-booking active doctor slots.
--   - Trigger checks doctor and schedule belong to the selected hospital.
--   - Patients can book only as `pending` and can only cancel their own slots
--     without altering hospital, doctor, or fee snapshot.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. appointments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id          UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    hospital_id         UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    doctor_id           UUID NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
    schedule_id         UUID REFERENCES public.doctor_schedules(id) ON DELETE SET NULL,
    appointment_date    DATE NOT NULL,
    appointment_time    TIME NOT NULL,
    end_time            TIME,
    consultation_mode   TEXT NOT NULL DEFAULT 'in_person' CHECK (consultation_mode IN ('in_person', 'teleconsult')),
    status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'checked_in', 'completed', 'cancelled_by_patient', 'cancelled_by_hospital', 'no_show')),
    reason_for_visit    TEXT,
    booked_fee_snapshot NUMERIC(10, 2) NOT NULL CHECK (booked_fee_snapshot >= 0),
    currency            TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    cancellation_reason TEXT,
    cancelled_by        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    cancelled_at        TIMESTAMPTZ,
    is_demo             BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_appointment_times CHECK (end_time IS NULL OR end_time > appointment_time)
);

COMMENT ON TABLE public.appointments IS
    'Scheduled patient appointments with doctors/hospitals, fee snapshot, status, and cancellation tracking.';

-- Validate doctor & schedule belong to the same hospital, and guard patient edits
CREATE OR REPLACE FUNCTION public.validate_appointment_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
    v_doc_hospital UUID;
    v_sched_doc UUID;
    v_sched_hosp UUID;
BEGIN
    SELECT d.hospital_id INTO v_doc_hospital FROM public.doctors d WHERE d.id = NEW.doctor_id;
    IF v_doc_hospital IS DISTINCT FROM NEW.hospital_id THEN
        RAISE EXCEPTION 'Selected doctor % does not belong to hospital %.', NEW.doctor_id, NEW.hospital_id;
    END IF;

    IF NEW.schedule_id IS NOT NULL THEN
        SELECT ds.doctor_id, ds.hospital_id INTO v_sched_doc, v_sched_hosp
        FROM public.doctor_schedules ds WHERE ds.id = NEW.schedule_id;
        IF v_sched_doc IS DISTINCT FROM NEW.doctor_id OR v_sched_hosp IS DISTINCT FROM NEW.hospital_id THEN
            RAISE EXCEPTION 'Selected schedule_id % does not match doctor/hospital.', NEW.schedule_id;
        END IF;
    END IF;

    -- Non-admin patients can only cancel their own bookings, not change doctor/hospital/fee
    IF TG_OP = 'UPDATE'
       AND NOT public.is_platform_service_role()
       AND NOT public.is_hospital_admin(OLD.hospital_id, ARRAY['owner', 'admin', 'staff']) THEN
        IF NEW.hospital_id IS DISTINCT FROM OLD.hospital_id
           OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id
           OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
           OR NEW.booked_fee_snapshot IS DISTINCT FROM OLD.booked_fee_snapshot
           OR NEW.appointment_date IS DISTINCT FROM OLD.appointment_date
           OR NEW.appointment_time IS DISTINCT FROM OLD.appointment_time THEN
            RAISE EXCEPTION 'Patients cannot modify hospital, doctor, time slot, or fee snapshot directly.';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'cancelled_by_patient' THEN
            RAISE EXCEPTION 'Patients can only transition appointment status to cancelled_by_patient.';
        END IF;
    END IF;

    IF NEW.status IN ('cancelled_by_patient', 'cancelled_by_hospital')
       AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
        NEW.cancelled_at := COALESCE(NEW.cancelled_at, timezone('utc', now()));
        NEW.cancelled_by := COALESCE(NEW.cancelled_by, auth.uid());
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_appointments_validate ON public.appointments;
CREATE TRIGGER trg_appointments_validate
    BEFORE INSERT OR UPDATE ON public.appointments
    FOR EACH ROW EXECUTE FUNCTION public.validate_appointment_integrity();

DROP TRIGGER IF EXISTS trg_appointments_updated_at ON public.appointments;
CREATE TRIGGER trg_appointments_updated_at
    BEFORE UPDATE ON public.appointments
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. appointment_status_history (append-only audit timeline)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointment_status_history (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
    old_status     TEXT,
    new_status     TEXT NOT NULL,
    changed_by     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    reason         TEXT,
    changed_at     TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.appointment_status_history IS
    'Immutable timeline automatically recording every appointment creation and status transition.';

CREATE OR REPLACE FUNCTION public.log_appointment_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.appointment_status_history (appointment_id, old_status, new_status, changed_by, reason)
        VALUES (NEW.id, NULL, NEW.status, auth.uid(), 'Appointment created');
    ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO public.appointment_status_history (appointment_id, old_status, new_status, changed_by, reason)
        VALUES (NEW.id, OLD.status, NEW.status, auth.uid(), NEW.cancellation_reason);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_appointments_status_log ON public.appointments;
CREATE TRIGGER trg_appointments_status_log
    AFTER INSERT OR UPDATE ON public.appointments
    FOR EACH ROW EXECUTE FUNCTION public.log_appointment_status_change();

-- ----------------------------------------------------------------------------
-- Indexes (including double-booking guard!)
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_no_double_book
    ON public.appointments(doctor_id, appointment_date, appointment_time)
    WHERE status IN ('pending', 'confirmed', 'checked_in');
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON public.appointments(patient_id, appointment_date DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_hospital ON public.appointments(hospital_id, appointment_date DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON public.appointments(doctor_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointment_history_appt ON public.appointment_status_history(appointment_id, changed_at DESC);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS appointments_select_patient_or_admin ON public.appointments;
CREATE POLICY appointments_select_patient_or_admin ON public.appointments
    FOR SELECT TO authenticated
    USING (
        patient_id = public.current_patient_id()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff'])
    );

DROP POLICY IF EXISTS appointments_insert_patient ON public.appointments;
CREATE POLICY appointments_insert_patient ON public.appointments
    FOR INSERT TO authenticated
    WITH CHECK (
        patient_id = public.current_patient_id()
        AND status = 'pending'
    );

DROP POLICY IF EXISTS appointments_update_patient_or_admin ON public.appointments;
CREATE POLICY appointments_update_patient_or_admin ON public.appointments
    FOR UPDATE TO authenticated
    USING (
        patient_id = public.current_patient_id()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff'])
    )
    WITH CHECK (
        (patient_id = public.current_patient_id() AND status IN ('pending', 'cancelled_by_patient'))
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'staff'])
    );

-- appointment_status_history: read-only for owning patient or hospital admins
DROP POLICY IF EXISTS appointment_history_select_patient_or_admin ON public.appointment_status_history;
CREATE POLICY appointment_history_select_patient_or_admin ON public.appointment_status_history
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.appointments a
            WHERE a.id = appointment_id
              AND (
                  a.patient_id = public.current_patient_id()
                  OR public.is_hospital_admin(a.hospital_id, ARRAY['owner', 'admin', 'staff'])
              )
        )
    );
