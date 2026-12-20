-- ============================================================================
-- Migration 012: Audit Logs, Security Hardening & Discovery Functions
-- ============================================================================
-- Table created:
--   1. public.audit_logs - Immutable security/compliance log for critical edits
--
-- Triggers attached to:
--   - hospital_prices, bills, additional_bill_charges, emergency_responses,
--     insurance_verifications
--
-- Helper query functions:
--   - public.find_nearby_hospitals(...)    - Location + specialty + bed search
--   - public.compare_hospital_prices(...)  - Verified low-to-high comparison
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. audit_logs (immutable append-only log; table #40)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    actor_role    TEXT,
    hospital_id   UUID REFERENCES public.hospitals(id) ON DELETE SET NULL,
    entity_table  TEXT NOT NULL,
    entity_id     UUID NOT NULL,
    action        TEXT NOT NULL CHECK (action IN ('insert', 'update', 'delete', 'status_change', 'verify', 'access')),
    old_summary   JSONB,
    new_summary   JSONB,
    notes         TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.audit_logs IS
    'Append-only audit trail tracking critical administrative changes to prices, bills, extra charges, emergency responses, and insurance verifications.';

CREATE INDEX IF NOT EXISTS idx_audit_logs_hospital ON public.audit_logs(hospital_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_table, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_user_id, created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Only owning hospital owner/admin can read their own hospital's audit logs.
-- No INSERT/UPDATE/DELETE policies for regular users (writes happen via triggers/service_role).
DROP POLICY IF EXISTS audit_logs_select_admin ON public.audit_logs;
CREATE POLICY audit_logs_select_admin ON public.audit_logs
    FOR SELECT TO authenticated
    USING (
        hospital_id IS NOT NULL
        AND public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin'])
    );

-- Generic minimal-PII audit writer
CREATE OR REPLACE FUNCTION public.write_critical_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_action TEXT := lower(TG_OP);
    v_hospital_id UUID;
    v_entity_id UUID;
    v_old JSONB := NULL;
    v_new JSONB := NULL;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_entity_id := OLD.id;
        v_hospital_id := OLD.hospital_id;
    ELSE
        v_entity_id := NEW.id;
        v_hospital_id := NEW.hospital_id;
    END IF;

    IF TG_TABLE_NAME = 'hospital_prices' THEN
        IF TG_OP IN ('UPDATE', 'DELETE') THEN
            v_old := jsonb_build_object('amount', OLD.amount, 'verification_status', OLD.verification_status, 'is_active', OLD.is_active);
        END IF;
        IF TG_OP IN ('INSERT', 'UPDATE') THEN
            v_new := jsonb_build_object('amount', NEW.amount, 'verification_status', NEW.verification_status, 'is_active', NEW.is_active);
        END IF;
    ELSIF TG_TABLE_NAME = 'bills' THEN
        IF TG_OP IN ('UPDATE', 'DELETE') THEN
            v_old := jsonb_build_object('bill_status', OLD.bill_status, 'subtotal', OLD.subtotal_amount, 'extras', OLD.additional_charges_total, 'payable', OLD.patient_payable_amount);
        END IF;
        IF TG_OP IN ('INSERT', 'UPDATE') THEN
            v_new := jsonb_build_object('bill_status', NEW.bill_status, 'subtotal', NEW.subtotal_amount, 'extras', NEW.additional_charges_total, 'payable', NEW.patient_payable_amount);
        END IF;
    ELSIF TG_TABLE_NAME = 'additional_bill_charges' THEN
        IF TG_OP IN ('UPDATE', 'DELETE') THEN
            v_old := jsonb_build_object('amount', OLD.amount, 'patient_acknowledged', OLD.patient_acknowledged);
        END IF;
        IF TG_OP IN ('INSERT', 'UPDATE') THEN
            v_new := jsonb_build_object('amount', NEW.amount, 'reason', NEW.reason, 'patient_acknowledged', NEW.patient_acknowledged);
        END IF;
    ELSIF TG_TABLE_NAME = 'emergency_responses' THEN
        IF TG_OP IN ('INSERT', 'UPDATE') THEN
            v_new := jsonb_build_object('emergency_request_id', NEW.emergency_request_id, 'decision', NEW.decision, 'eta_mins', NEW.estimated_arrival_wait_mins);
        END IF;
    ELSIF TG_TABLE_NAME = 'insurance_verifications' THEN
        IF TG_OP IN ('UPDATE', 'DELETE') THEN
            v_old := jsonb_build_object('eligibility_status', OLD.eligibility_status, 'pre_auth_status', OLD.pre_auth_status, 'approved_amount', OLD.approved_amount);
        END IF;
        IF TG_OP IN ('INSERT', 'UPDATE') THEN
            v_new := jsonb_build_object('eligibility_status', NEW.eligibility_status, 'pre_auth_status', NEW.pre_auth_status, 'approved_amount', NEW.approved_amount);
        END IF;
    END IF;

    INSERT INTO public.audit_logs (
        actor_user_id, actor_role, hospital_id, entity_table, entity_id, action, old_summary, new_summary
    ) VALUES (
        auth.uid(), COALESCE(auth.role(), current_user), v_hospital_id, TG_TABLE_NAME, v_entity_id, v_action, v_old, v_new
    );

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_hospital_prices ON public.hospital_prices;
CREATE TRIGGER trg_audit_hospital_prices
    AFTER INSERT OR UPDATE OR DELETE ON public.hospital_prices
    FOR EACH ROW EXECUTE FUNCTION public.write_critical_audit_log();

DROP TRIGGER IF EXISTS trg_audit_bills ON public.bills;
CREATE TRIGGER trg_audit_bills
    AFTER INSERT OR UPDATE OR DELETE ON public.bills
    FOR EACH ROW EXECUTE FUNCTION public.write_critical_audit_log();

DROP TRIGGER IF EXISTS trg_audit_additional_charges ON public.additional_bill_charges;
CREATE TRIGGER trg_audit_additional_charges
    AFTER INSERT OR UPDATE OR DELETE ON public.additional_bill_charges
    FOR EACH ROW EXECUTE FUNCTION public.write_critical_audit_log();

DROP TRIGGER IF EXISTS trg_audit_emergency_responses ON public.emergency_responses;
CREATE TRIGGER trg_audit_emergency_responses
    AFTER INSERT ON public.emergency_responses
    FOR EACH ROW EXECUTE FUNCTION public.write_critical_audit_log();

DROP TRIGGER IF EXISTS trg_audit_insurance_verifications ON public.insurance_verifications;
CREATE TRIGGER trg_audit_insurance_verifications
    AFTER INSERT OR UPDATE ON public.insurance_verifications
    FOR EACH ROW EXECUTE FUNCTION public.write_critical_audit_log();

-- ----------------------------------------------------------------------------
-- 2. Discovery & Comparison Functions (SECURITY INVOKER — always respects RLS)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.find_nearby_hospitals(
    user_lat DOUBLE PRECISION,
    user_lng DOUBLE PRECISION,
    max_km DOUBLE PRECISION DEFAULT 25.0,
    only_emergency BOOLEAN DEFAULT FALSE,
    specialty_filter_code TEXT DEFAULT NULL
)
RETURNS TABLE (
    hospital_id UUID,
    hospital_name TEXT,
    city TEXT,
    state TEXT,
    tier_classification TEXT,
    emergency_available BOOLEAN,
    distance_km DOUBLE PRECISION,
    total_available_beds BIGINT,
    is_demo BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    SELECT
        h.id AS hospital_id,
        h.name AS hospital_name,
        h.city,
        h.state,
        h.tier_classification,
        h.emergency_available,
        round(public.haversine_distance_km(user_lat, user_lng, h.latitude, h.longitude)::numeric, 2)::DOUBLE PRECISION AS distance_km,
        COALESCE(SUM(ri.available_beds), 0)::BIGINT AS total_available_beds,
        h.is_demo
    FROM public.hospitals h
    LEFT JOIN public.room_inventory ri ON ri.hospital_id = h.id
    WHERE h.is_active = TRUE
      AND h.verification_status = 'verified'
      AND h.latitude IS NOT NULL
      AND h.longitude IS NOT NULL
      AND (NOT only_emergency OR h.emergency_available = TRUE)
      AND public.haversine_distance_km(user_lat, user_lng, h.latitude, h.longitude) <= max_km
      AND (
          specialty_filter_code IS NULL
          OR EXISTS (
              SELECT 1
              FROM public.hospital_services hs
              JOIN public.specialties s ON s.id = hs.specialty_id
              WHERE hs.hospital_id = h.id
                AND hs.is_available = TRUE
                AND s.specialty_code = specialty_filter_code
          )
          OR EXISTS (
              SELECT 1
              FROM public.doctors d
              JOIN public.doctor_specialties ds ON ds.doctor_id = d.id
              JOIN public.specialties s ON s.id = ds.specialty_id
              WHERE d.hospital_id = h.id
                AND d.is_active = TRUE
                AND d.verification_status = 'verified'
                AND s.specialty_code = specialty_filter_code
          )
      )
    GROUP BY h.id
    ORDER BY distance_km ASC;
$$;

COMMENT ON FUNCTION public.find_nearby_hospitals(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, BOOLEAN, TEXT) IS
    'Finds verified active hospitals within max_km, optionally filtered by emergency availability and specialty code, sorted nearest first.';

CREATE OR REPLACE FUNCTION public.compare_hospital_prices(
    p_price_type TEXT,
    p_search TEXT DEFAULT NULL,
    p_city TEXT DEFAULT NULL
)
RETURNS TABLE (
    price_id UUID,
    hospital_id UUID,
    hospital_name TEXT,
    city TEXT,
    state TEXT,
    item_name TEXT,
    amount NUMERIC(12, 2),
    currency TEXT,
    confidence_level TEXT,
    source_type TEXT,
    price_age_days INT,
    is_demo BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    SELECT
        v.id AS price_id,
        v.hospital_id,
        v.hospital_name,
        v.city,
        v.state,
        v.item_name,
        v.amount,
        v.currency,
        v.confidence_level,
        v.source_type,
        v.price_age_days,
        v.is_demo
    FROM public.v_verified_current_prices v
    WHERE v.price_type = p_price_type
      AND (p_search IS NULL OR v.item_name ILIKE '%' || p_search || '%')
      AND (p_city IS NULL OR lower(v.city) = lower(p_city))
    ORDER BY v.amount ASC, v.last_updated_at DESC;
$$;

COMMENT ON FUNCTION public.compare_hospital_prices(TEXT, TEXT, TEXT) IS
    'Compares ONLY fresh verified prices (<= 90 days) from lowest to highest INR amount.';

-- Additional composite indexes for common filter queries
CREATE INDEX IF NOT EXISTS idx_hospitals_city_verified
    ON public.hospitals(lower(city), verification_status)
    WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_hospital_prices_item_search
    ON public.hospital_prices(price_type, lower(item_name), amount ASC)
    WHERE is_active = TRUE AND verification_status = 'verified';
