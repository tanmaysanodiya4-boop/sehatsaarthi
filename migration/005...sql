-- ============================================================================
-- Migration 005: Hospital Pricing & Price History (Module D - Part 1)
-- ============================================================================
-- Tables created:
--   1. public.hospital_prices        - Unified hospital-published tariff catalog
--   2. public.hospital_price_history - Immutable audit trail of price edits
--
-- View created:
--   - public.v_verified_current_prices - Safe public view filtering out stale
--     (> 90 days), expired, inactive, or unverified prices.
--
-- Note: `diagnostic_categories`, `hospital_diagnostics`, and `treatment_packages`
--       are added in Phase 2, which will also attach FK constraints to
--       `hospital_prices.diagnostic_id` and `hospital_prices.treatment_package_id`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. hospital_prices
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_prices (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id          UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    price_type           TEXT NOT NULL CHECK (price_type IN ('consultation', 'diagnostic', 'treatment_package', 'procedure', 'room_charge', 'additional_service')),
    item_name            TEXT NOT NULL CHECK (char_length(trim(item_name)) >= 2),
    item_code            TEXT,
    description          TEXT,
    doctor_id            UUID REFERENCES public.doctors(id) ON DELETE SET NULL,
    hospital_room_id     UUID REFERENCES public.hospital_rooms(id) ON DELETE SET NULL,
    diagnostic_id        UUID, -- FK added in Phase 2
    treatment_package_id UUID, -- FK added in Phase 2
    amount               NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    price_min            NUMERIC(12, 2) CHECK (price_min IS NULL OR price_min >= 0),
    price_max            NUMERIC(12, 2) CHECK (price_max IS NULL OR price_max >= 0),
    currency             TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    unit_label           TEXT NOT NULL DEFAULT 'per service',
    confidence_level     TEXT NOT NULL DEFAULT 'indicative' CHECK (confidence_level IN ('high', 'medium', 'low', 'indicative')),
    source_type          TEXT NOT NULL DEFAULT 'hospital_published' CHECK (source_type IN ('hospital_published', 'hospital_authorized', 'public_tariff', 'demo_synthetic')),
    verification_status  TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'stale', 'rejected')),
    verified_at          TIMESTAMPTZ,
    verified_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    valid_from           DATE,
    valid_until          DATE,
    last_updated_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_by           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo              BOOLEAN NOT NULL DEFAULT FALSE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_hospital_prices_range CHECK (price_min IS NULL OR price_max IS NULL OR price_max >= price_min),
    CONSTRAINT chk_hospital_prices_validity CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from)
);

COMMENT ON TABLE public.hospital_prices IS
    'Hospital-published tariff catalog supporting consultations, diagnostics, packages, procedures, rooms, and extra services.';

-- Ensure linked doctor/room belongs to the same hospital as the price row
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

    NEW.last_updated_at := timezone('utc', now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hospital_prices_validate_refs ON public.hospital_prices;
CREATE TRIGGER trg_hospital_prices_validate_refs
    BEFORE INSERT OR UPDATE ON public.hospital_prices
    FOR EACH ROW EXECUTE FUNCTION public.validate_hospital_price_refs();

DROP TRIGGER IF EXISTS trg_hospital_prices_guard_verification ON public.hospital_prices;
CREATE TRIGGER trg_hospital_prices_guard_verification
    BEFORE INSERT OR UPDATE ON public.hospital_prices
    FOR EACH ROW EXECUTE FUNCTION public.guard_verification_status();

DROP TRIGGER IF EXISTS trg_hospital_prices_updated_at ON public.hospital_prices;
CREATE TRIGGER trg_hospital_prices_updated_at
    BEFORE UPDATE ON public.hospital_prices
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. hospital_price_history (immutable audit trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospital_price_history (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_price_id       UUID NOT NULL REFERENCES public.hospital_prices(id) ON DELETE CASCADE,
    hospital_id             UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    old_amount              NUMERIC(12, 2),
    new_amount              NUMERIC(12, 2),
    old_price_min           NUMERIC(12, 2),
    new_price_min           NUMERIC(12, 2),
    old_price_max           NUMERIC(12, 2),
    new_price_max           NUMERIC(12, 2),
    old_verification_status TEXT,
    new_verification_status TEXT,
    change_type             TEXT NOT NULL CHECK (change_type IN ('insert', 'price_update', 'status_change', 'deactivated')),
    change_reason           TEXT,
    changed_by              UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    changed_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.hospital_price_history IS
    'Append-only history log populated automatically whenever a hospital price is created, changed, verified, or deactivated.';

-- Automatically log price inserts and edits (SECURITY DEFINER so RLS cannot block audit writes)
CREATE OR REPLACE FUNCTION public.log_hospital_price_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_change_type TEXT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.hospital_price_history (
            hospital_price_id, hospital_id,
            new_amount, new_price_min, new_price_max, new_verification_status,
            change_type, change_reason, changed_by
        ) VALUES (
            NEW.id, NEW.hospital_id,
            NEW.amount, NEW.price_min, NEW.price_max, NEW.verification_status,
            'insert', 'Initial tariff published', COALESCE(NEW.updated_by, auth.uid())
        );
    ELSIF TG_OP = 'UPDATE' THEN
        IF (NEW.amount IS DISTINCT FROM OLD.amount)
           OR (NEW.price_min IS DISTINCT FROM OLD.price_min)
           OR (NEW.price_max IS DISTINCT FROM OLD.price_max)
           OR (NEW.verification_status IS DISTINCT FROM OLD.verification_status)
           OR (NEW.is_active IS DISTINCT FROM OLD.is_active) THEN

            IF NEW.is_active = FALSE AND OLD.is_active = TRUE THEN
                v_change_type := 'deactivated';
            ELSIF NEW.amount IS DISTINCT FROM OLD.amount
                  OR NEW.price_min IS DISTINCT FROM OLD.price_min
                  OR NEW.price_max IS DISTINCT FROM OLD.price_max THEN
                v_change_type := 'price_update';
            ELSE
                v_change_type := 'status_change';
            END IF;

            INSERT INTO public.hospital_price_history (
                hospital_price_id, hospital_id,
                old_amount, new_amount,
                old_price_min, new_price_min,
                old_price_max, new_price_max,
                old_verification_status, new_verification_status,
                change_type, changed_by
            ) VALUES (
                NEW.id, NEW.hospital_id,
                OLD.amount, NEW.amount,
                OLD.price_min, NEW.price_min,
                OLD.price_max, NEW.price_max,
                OLD.verification_status, NEW.verification_status,
                v_change_type, COALESCE(NEW.updated_by, auth.uid())
            );
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hospital_prices_audit ON public.hospital_prices;
CREATE TRIGGER trg_hospital_prices_audit
    AFTER INSERT OR UPDATE ON public.hospital_prices
    FOR EACH ROW EXECUTE FUNCTION public.log_hospital_price_change();

-- ----------------------------------------------------------------------------
-- Public View: v_verified_current_prices (90-day freshness window)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_verified_current_prices
WITH (security_invoker = true)
AS
SELECT
    hp.id,
    hp.hospital_id,
    h.name AS hospital_name,
    h.city,
    h.state,
    h.tier_classification,
    hp.price_type,
    hp.item_name,
    hp.item_code,
    hp.description,
    hp.doctor_id,
    hp.hospital_room_id,
    hp.diagnostic_id,
    hp.treatment_package_id,
    hp.amount,
    hp.price_min,
    hp.price_max,
    hp.currency,
    hp.unit_label,
    hp.confidence_level,
    hp.source_type,
    hp.verification_status,
    hp.valid_from,
    hp.valid_until,
    hp.last_updated_at,
    floor(extract(epoch FROM (timezone('utc', now()) - hp.last_updated_at)) / 86400)::INT AS price_age_days,
    hp.is_demo
FROM public.hospital_prices hp
JOIN public.hospitals h ON h.id = hp.hospital_id
WHERE hp.is_active = TRUE
  AND hp.verification_status = 'verified'
  AND hp.last_updated_at >= timezone('utc', now()) - INTERVAL '90 days'
  AND (hp.valid_from IS NULL OR hp.valid_from <= CURRENT_DATE)
  AND (hp.valid_until IS NULL OR hp.valid_until >= CURRENT_DATE)
  AND h.is_active = TRUE
  AND h.verification_status = 'verified';

COMMENT ON VIEW public.v_verified_current_prices IS
    'Shows ONLY verified, active, non-expired prices updated within the last 90 days. Supports low-to-high comparison safely.';

-- ----------------------------------------------------------------------------
-- Indexes (optimized for low-to-high comparison queries)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_hospital_prices_compare
    ON public.hospital_prices(price_type, amount ASC)
    WHERE is_active = TRUE AND verification_status = 'verified';
CREATE INDEX IF NOT EXISTS idx_hospital_prices_hospital_type
    ON public.hospital_prices(hospital_id, price_type)
    WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_hospital_prices_freshness
    ON public.hospital_prices(last_updated_at DESC)
    WHERE is_active = TRUE AND verification_status = 'verified';
CREATE INDEX IF NOT EXISTS idx_hospital_price_history_price_id
    ON public.hospital_price_history(hospital_price_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_hospital_price_history_hospital_id
    ON public.hospital_price_history(hospital_id, changed_at DESC);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.hospital_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_price_history ENABLE ROW LEVEL SECURITY;

-- hospital_prices: public reads only verified/active prices from verified/active hospitals
DROP POLICY IF EXISTS hospital_prices_select_public_or_admin ON public.hospital_prices;
CREATE POLICY hospital_prices_select_public_or_admin ON public.hospital_prices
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

DROP POLICY IF EXISTS hospital_prices_insert_admin ON public.hospital_prices;
CREATE POLICY hospital_prices_insert_admin ON public.hospital_prices
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_prices_update_admin ON public.hospital_prices;
CREATE POLICY hospital_prices_update_admin ON public.hospital_prices
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS hospital_prices_delete_admin ON public.hospital_prices;
CREATE POLICY hospital_prices_delete_admin ON public.hospital_prices
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin']));

-- hospital_price_history: append-only (via trigger). Read-only for owning hospital admins!
DROP POLICY IF EXISTS hospital_price_history_select_admin ON public.hospital_price_history;
CREATE POLICY hospital_price_history_select_admin ON public.hospital_price_history
    FOR SELECT TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));
