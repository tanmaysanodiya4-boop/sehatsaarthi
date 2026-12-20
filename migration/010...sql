-- ============================================================================
-- Migration 010: Billing & Cost Estimation (Module H)
-- ============================================================================
-- Tables created:
--   1. public.cost_estimates          - Pre-treatment itemized estimate header
--   2. public.cost_estimate_items     - Estimate lines linked to hospital tariffs
--   3. public.bills                   - Actual hospital bill (separate from estimate)
--   4. public.bill_items              - Actual billed line items
--   5. public.additional_bill_charges - Transparent extra charges with reasons
--
-- Transparency & AI Guardrails:
--   - `cost_estimate_items.price_source_type` forbids AI-invented sources.
--   - Estimates always carry `is_indicative = TRUE` and a mandatory disclaimer.
--   - Bills store `estimated_amount_snapshot` separately from actual totals.
--   - Triggers automatically recalculate totals whenever line items change.
--   - Extra charges require a written `reason` and support patient acknowledgment.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. cost_estimates
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cost_estimates (
    id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id                 UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    hospital_id                UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    budget_id                  UUID REFERENCES public.patient_budgets(id) ON DELETE SET NULL,
    treatment_package_id       UUID REFERENCES public.treatment_packages(id) ON DELETE SET NULL,
    room_category_id           UUID REFERENCES public.hospital_rooms(id) ON DELETE SET NULL,
    estimate_title             TEXT NOT NULL CHECK (char_length(trim(estimate_title)) >= 2),
    estimated_stay_days        SMALLINT CHECK (estimated_stay_days IS NULL OR estimated_stay_days >= 0),
    estimated_total_min        NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (estimated_total_min >= 0),
    estimated_total_max        NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (estimated_total_max >= 0),
    currency                   TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    confidence_level           TEXT NOT NULL DEFAULT 'indicative' CHECK (confidence_level IN ('high', 'medium', 'low', 'indicative')),
    data_source_summary        TEXT NOT NULL DEFAULT 'Hospital-published tariffs (indicative)',
    exclusions_notes           TEXT,
    possible_extra_costs_notes TEXT,
    disclaimer                 TEXT NOT NULL DEFAULT 'This is an indicative pre-treatment cost estimate based on available published tariffs. Final hospital charges may vary depending on clinical findings, stay duration, consumables, and medicines.',
    is_indicative              BOOLEAN NOT NULL DEFAULT TRUE,
    status                     TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'shared', 'converted_to_bill', 'archived')),
    created_by                 UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_demo                    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at                 TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_cost_estimate_totals CHECK (estimated_total_max >= estimated_total_min)
);

COMMENT ON TABLE public.cost_estimates IS
    'Itemized pre-treatment medical cost estimates. Always labeled indicative with exclusions and possible extra costs.';

DROP TRIGGER IF EXISTS trg_cost_estimates_updated_at ON public.cost_estimates;
CREATE TRIGGER trg_cost_estimates_updated_at
    BEFORE UPDATE ON public.cost_estimates
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. cost_estimate_items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cost_estimate_items (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cost_estimate_id         UUID NOT NULL REFERENCES public.cost_estimates(id) ON DELETE CASCADE,
    hospital_id              UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    item_category            TEXT NOT NULL CHECK (item_category IN ('consultation', 'diagnostic', 'room', 'treatment_package', 'procedure', 'medicine', 'consumable', 'additional_service')),
    source_hospital_price_id UUID REFERENCES public.hospital_prices(id) ON DELETE SET NULL,
    item_name                TEXT NOT NULL CHECK (char_length(trim(item_name)) >= 2),
    quantity                 NUMERIC(8, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price_min           NUMERIC(12, 2) NOT NULL CHECK (unit_price_min >= 0),
    unit_price_max           NUMERIC(12, 2) NOT NULL CHECK (unit_price_max >= 0),
    line_total_min           NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (line_total_min >= 0),
    line_total_max           NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (line_total_max >= 0),
    price_source_type        TEXT NOT NULL CHECK (price_source_type IN ('hospital_published', 'hospital_authorized', 'public_tariff', 'demo_synthetic')),
    is_optional              BOOLEAN NOT NULL DEFAULT FALSE,
    notes                    TEXT,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_estimate_item_unit_range CHECK (unit_price_max >= unit_price_min)
);

COMMENT ON TABLE public.cost_estimate_items IS
    'Line items inside a cost estimate. Sourced strictly from hospital tariffs or authorized entries — never AI-invented prices.';

CREATE OR REPLACE FUNCTION public.prepare_cost_estimate_item()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_est_hosp UUID;
    v_price_hosp UUID;
BEGIN
    SELECT ce.hospital_id INTO v_est_hosp FROM public.cost_estimates ce WHERE ce.id = NEW.cost_estimate_id;
    IF v_est_hosp IS DISTINCT FROM NEW.hospital_id THEN
        RAISE EXCEPTION 'cost_estimate_items.hospital_id must match parent cost_estimates.hospital_id.';
    END IF;

    IF NEW.source_hospital_price_id IS NOT NULL THEN
        SELECT hp.hospital_id INTO v_price_hosp FROM public.hospital_prices hp WHERE hp.id = NEW.source_hospital_price_id;
        IF v_price_hosp IS DISTINCT FROM NEW.hospital_id THEN
            RAISE EXCEPTION 'source_hospital_price_id must belong to hospital_id %.', NEW.hospital_id;
        END IF;
    END IF;

    NEW.line_total_min := round(NEW.quantity * NEW.unit_price_min, 2);
    NEW.line_total_max := round(NEW.quantity * NEW.unit_price_max, 2);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cost_estimate_items_prepare ON public.cost_estimate_items;
CREATE TRIGGER trg_cost_estimate_items_prepare
    BEFORE INSERT OR UPDATE ON public.cost_estimate_items
    FOR EACH ROW EXECUTE FUNCTION public.prepare_cost_estimate_item();

CREATE OR REPLACE FUNCTION public.recalc_cost_estimate_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_est_id UUID := COALESCE(NEW.cost_estimate_id, OLD.cost_estimate_id);
BEGIN
    UPDATE public.cost_estimates ce
    SET estimated_total_min = COALESCE(s.min_sum, 0),
        estimated_total_max = COALESCE(s.max_sum, 0)
    FROM (
        SELECT
            SUM(line_total_min) AS min_sum,
            SUM(line_total_max) AS max_sum
        FROM public.cost_estimate_items
        WHERE cost_estimate_id = v_est_id
    ) s
    WHERE ce.id = v_est_id;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_cost_estimate_items_recalc ON public.cost_estimate_items;
CREATE TRIGGER trg_cost_estimate_items_recalc
    AFTER INSERT OR UPDATE OR DELETE ON public.cost_estimate_items
    FOR EACH ROW EXECUTE FUNCTION public.recalc_cost_estimate_totals();

DROP TRIGGER IF EXISTS trg_cost_estimate_items_updated_at ON public.cost_estimate_items;
CREATE TRIGGER trg_cost_estimate_items_updated_at
    BEFORE UPDATE ON public.cost_estimate_items
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. bills (actual amounts stored separately from estimated_amount_snapshot)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bills (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id                UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
    hospital_id               UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    appointment_id            UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
    cost_estimate_id          UUID REFERENCES public.cost_estimates(id) ON DELETE SET NULL,
    bill_number               TEXT NOT NULL UNIQUE CHECK (char_length(trim(bill_number)) >= 3),
    bill_status               TEXT NOT NULL DEFAULT 'draft' CHECK (bill_status IN ('draft', 'issued', 'partially_paid', 'paid', 'disputed', 'cancelled')),
    estimated_amount_snapshot NUMERIC(12, 2) CHECK (estimated_amount_snapshot IS NULL OR estimated_amount_snapshot >= 0),
    subtotal_amount           NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
    additional_charges_total  NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (additional_charges_total >= 0),
    discount_amount           NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    tax_amount                NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    insurance_covered_amount  NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (insurance_covered_amount >= 0),
    patient_payable_amount    NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (patient_payable_amount >= 0),
    currency                  TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    notes                     TEXT,
    issued_at                 TIMESTAMPTZ,
    created_by                UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    updated_by                UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    is_demo                   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.bills IS
    'Actual patient hospital bills. Keeps estimated_amount_snapshot separate from live subtotal, additional charges, discounts, tax, and insurance share.';

CREATE OR REPLACE FUNCTION public.compute_bill_payable()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.patient_payable_amount := GREATEST(
        0,
        round(
            NEW.subtotal_amount
            + NEW.additional_charges_total
            - NEW.discount_amount
            + NEW.tax_amount
            - NEW.insurance_covered_amount,
            2
        )
    );
    IF NEW.bill_status = 'issued' AND (TG_OP = 'INSERT' OR OLD.bill_status IS DISTINCT FROM 'issued') THEN
        NEW.issued_at := COALESCE(NEW.issued_at, timezone('utc', now()));
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bills_compute_payable ON public.bills;
CREATE TRIGGER trg_bills_compute_payable
    BEFORE INSERT OR UPDATE ON public.bills
    FOR EACH ROW EXECUTE FUNCTION public.compute_bill_payable();

DROP TRIGGER IF EXISTS trg_bills_updated_at ON public.bills;
CREATE TRIGGER trg_bills_updated_at
    BEFORE UPDATE ON public.bills
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. bill_items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bill_items (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id                  UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
    hospital_id              UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    item_category            TEXT NOT NULL CHECK (item_category IN ('consultation', 'diagnostic', 'room', 'treatment_package', 'procedure', 'medicine', 'consumable', 'additional_service')),
    source_hospital_price_id UUID REFERENCES public.hospital_prices(id) ON DELETE SET NULL,
    item_name                TEXT NOT NULL CHECK (char_length(trim(item_name)) >= 2),
    quantity                 NUMERIC(8, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price               NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    estimated_unit_price     NUMERIC(12, 2) CHECK (estimated_unit_price IS NULL OR estimated_unit_price >= 0),
    line_total               NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
    authorized_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    notes                    TEXT,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.bill_items IS
    'Itemized actual charges on a hospital bill, optionally showing estimated_unit_price for side-by-side transparency.';

CREATE OR REPLACE FUNCTION public.prepare_bill_item()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_bill_hosp UUID;
    v_price_hosp UUID;
BEGIN
    SELECT b.hospital_id INTO v_bill_hosp FROM public.bills b WHERE b.id = NEW.bill_id;
    IF v_bill_hosp IS DISTINCT FROM NEW.hospital_id THEN
        RAISE EXCEPTION 'bill_items.hospital_id must match parent bills.hospital_id.';
    END IF;

    IF NEW.source_hospital_price_id IS NOT NULL THEN
        SELECT hp.hospital_id INTO v_price_hosp FROM public.hospital_prices hp WHERE hp.id = NEW.source_hospital_price_id;
        IF v_price_hosp IS DISTINCT FROM NEW.hospital_id THEN
            RAISE EXCEPTION 'source_hospital_price_id must belong to hospital_id %.', NEW.hospital_id;
        END IF;
    END IF;

    NEW.line_total := round(NEW.quantity * NEW.unit_price, 2);
    NEW.authorized_by := COALESCE(NEW.authorized_by, auth.uid());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bill_items_prepare ON public.bill_items;
CREATE TRIGGER trg_bill_items_prepare
    BEFORE INSERT OR UPDATE ON public.bill_items
    FOR EACH ROW EXECUTE FUNCTION public.prepare_bill_item();

CREATE OR REPLACE FUNCTION public.recalc_bill_subtotal()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_bill_id UUID := COALESCE(NEW.bill_id, OLD.bill_id);
BEGIN
    UPDATE public.bills b
    SET subtotal_amount = COALESCE((
        SELECT SUM(bi.line_total) FROM public.bill_items bi WHERE bi.bill_id = v_bill_id
    ), 0)
    WHERE b.id = v_bill_id;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_bill_items_recalc ON public.bill_items;
CREATE TRIGGER trg_bill_items_recalc
    AFTER INSERT OR UPDATE OR DELETE ON public.bill_items
    FOR EACH ROW EXECUTE FUNCTION public.recalc_bill_subtotal();

DROP TRIGGER IF EXISTS trg_bill_items_updated_at ON public.bill_items;
CREATE TRIGGER trg_bill_items_updated_at
    BEFORE UPDATE ON public.bill_items
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. additional_bill_charges (post-estimate extras with mandatory reason)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.additional_bill_charges (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id                 UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
    hospital_id             UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    charge_category         TEXT NOT NULL CHECK (charge_category IN ('extra_diagnostic', 'medication', 'consumable', 'extended_stay', 'emergency_intervention', 'equipment', 'other')),
    description             TEXT NOT NULL CHECK (char_length(trim(description)) >= 3),
    reason                  TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
    amount                  NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    approved_by             UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    patient_acknowledged    BOOLEAN NOT NULL DEFAULT FALSE,
    patient_acknowledged_at TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.additional_bill_charges IS
    'Tracks unexpected/additional charges added after initial estimate with mandatory written reason and patient acknowledgment.';

CREATE OR REPLACE FUNCTION public.validate_additional_charge()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
    v_bill_hosp UUID;
BEGIN
    SELECT b.hospital_id INTO v_bill_hosp FROM public.bills b WHERE b.id = NEW.bill_id;
    IF v_bill_hosp IS DISTINCT FROM NEW.hospital_id THEN
        RAISE EXCEPTION 'additional_bill_charges.hospital_id must match parent bills.hospital_id.';
    END IF;

    -- Patients may ONLY toggle patient_acknowledged on their own extra charge
    IF TG_OP = 'UPDATE'
       AND NOT public.is_platform_service_role()
       AND NOT public.is_hospital_admin(OLD.hospital_id, ARRAY['owner', 'admin', 'billing_staff']) THEN
        IF NEW.amount IS DISTINCT FROM OLD.amount
           OR NEW.reason IS DISTINCT FROM OLD.reason
           OR NEW.description IS DISTINCT FROM OLD.description
           OR NEW.charge_category IS DISTINCT FROM OLD.charge_category THEN
            RAISE EXCEPTION 'Patients may only acknowledge additional bill charges, not modify amounts or reasons.';
        END IF;
    END IF;

    IF NEW.patient_acknowledged = TRUE AND (TG_OP = 'INSERT' OR OLD.patient_acknowledged = FALSE) THEN
        NEW.patient_acknowledged_at := COALESCE(NEW.patient_acknowledged_at, timezone('utc', now()));
    END IF;

    IF TG_OP = 'INSERT' THEN
        NEW.approved_by := COALESCE(NEW.approved_by, auth.uid());
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_additional_charges_validate ON public.additional_bill_charges;
CREATE TRIGGER trg_additional_charges_validate
    BEFORE INSERT OR UPDATE ON public.additional_bill_charges
    FOR EACH ROW EXECUTE FUNCTION public.validate_additional_charge();

CREATE OR REPLACE FUNCTION public.recalc_bill_additional_total()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_bill_id UUID := COALESCE(NEW.bill_id, OLD.bill_id);
BEGIN
    UPDATE public.bills b
    SET additional_charges_total = COALESCE((
        SELECT SUM(abc.amount) FROM public.additional_bill_charges abc WHERE abc.bill_id = v_bill_id
    ), 0)
    WHERE b.id = v_bill_id;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_additional_charges_recalc ON public.additional_bill_charges;
CREATE TRIGGER trg_additional_charges_recalc
    AFTER INSERT OR UPDATE OR DELETE ON public.additional_bill_charges
    FOR EACH ROW EXECUTE FUNCTION public.recalc_bill_additional_total();

DROP TRIGGER IF EXISTS trg_additional_charges_updated_at ON public.additional_bill_charges;
CREATE TRIGGER trg_additional_charges_updated_at
    BEFORE UPDATE ON public.additional_bill_charges
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_cost_estimates_patient ON public.cost_estimates(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cost_estimates_hospital ON public.cost_estimates(hospital_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cost_estimate_items_est ON public.cost_estimate_items(cost_estimate_id);
CREATE INDEX IF NOT EXISTS idx_bills_patient ON public.bills(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bills_hospital ON public.bills(hospital_id, bill_status);
CREATE INDEX IF NOT EXISTS idx_bill_items_bill ON public.bill_items(bill_id);
CREATE INDEX IF NOT EXISTS idx_additional_charges_bill ON public.additional_bill_charges(bill_id);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.cost_estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_estimate_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.additional_bill_charges ENABLE ROW LEVEL SECURITY;

-- cost_estimates
DROP POLICY IF EXISTS cost_estimates_select_patient_or_admin ON public.cost_estimates;
CREATE POLICY cost_estimates_select_patient_or_admin ON public.cost_estimates
    FOR SELECT TO authenticated
    USING (
        patient_id = public.current_patient_id()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
    );

DROP POLICY IF EXISTS cost_estimates_insert_patient_or_admin ON public.cost_estimates;
CREATE POLICY cost_estimates_insert_patient_or_admin ON public.cost_estimates
    FOR INSERT TO authenticated
    WITH CHECK (
        patient_id = public.current_patient_id()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
    );

DROP POLICY IF EXISTS cost_estimates_update_patient_or_admin ON public.cost_estimates;
CREATE POLICY cost_estimates_update_patient_or_admin ON public.cost_estimates
    FOR UPDATE TO authenticated
    USING (
        patient_id = public.current_patient_id()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
    )
    WITH CHECK (
        patient_id = public.current_patient_id()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
    );

-- cost_estimate_items
DROP POLICY IF EXISTS cost_estimate_items_select_patient_or_admin ON public.cost_estimate_items;
CREATE POLICY cost_estimate_items_select_patient_or_admin ON public.cost_estimate_items
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.cost_estimates ce
            WHERE ce.id = cost_estimate_id
              AND (
                  ce.patient_id = public.current_patient_id()
                  OR public.is_hospital_admin(ce.hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
              )
        )
    );

DROP POLICY IF EXISTS cost_estimate_items_insert_patient_or_admin ON public.cost_estimate_items;
CREATE POLICY cost_estimate_items_insert_patient_or_admin ON public.cost_estimate_items
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.cost_estimates ce
            WHERE ce.id = cost_estimate_id
              AND ce.hospital_id = cost_estimate_items.hospital_id
              AND (
                  ce.patient_id = public.current_patient_id()
                  OR public.is_hospital_admin(ce.hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
              )
        )
    );

DROP POLICY IF EXISTS cost_estimate_items_delete_patient_or_admin ON public.cost_estimate_items;
CREATE POLICY cost_estimate_items_delete_patient_or_admin ON public.cost_estimate_items
    FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.cost_estimates ce
            WHERE ce.id = cost_estimate_id
              AND (
                  ce.patient_id = public.current_patient_id()
                  OR public.is_hospital_admin(ce.hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
              )
        )
    );

-- bills (patients read own; hospital billing staff/admin/owner create & update)
DROP POLICY IF EXISTS bills_select_patient_or_admin ON public.bills;
CREATE POLICY bills_select_patient_or_admin ON public.bills
    FOR SELECT TO authenticated
    USING (
        patient_id = public.current_patient_id()
        OR public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
    );

DROP POLICY IF EXISTS bills_insert_admin ON public.bills;
CREATE POLICY bills_insert_admin ON public.bills
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS bills_update_admin ON public.bills;
CREATE POLICY bills_update_admin ON public.bills
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

-- bill_items (patients read own; hospital billing staff/admin/owner manage)
DROP POLICY IF EXISTS bill_items_select_patient_or_admin ON public.bill_items;
CREATE POLICY bill_items_select_patient_or_admin ON public.bill_items
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.bills b
            WHERE b.id = bill_id
              AND (
                  b.patient_id = public.current_patient_id()
                  OR public.is_hospital_admin(b.hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
              )
        )
    );

DROP POLICY IF EXISTS bill_items_insert_admin ON public.bill_items;
CREATE POLICY bill_items_insert_admin ON public.bill_items
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS bill_items_update_admin ON public.bill_items;
CREATE POLICY bill_items_update_admin ON public.bill_items
    FOR UPDATE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']))
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS bill_items_delete_admin ON public.bill_items;
CREATE POLICY bill_items_delete_admin ON public.bill_items
    FOR DELETE TO authenticated
    USING (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

-- additional_bill_charges (patients read & acknowledge; hospital billing staff insert/update)
DROP POLICY IF EXISTS additional_charges_select_patient_or_admin ON public.additional_bill_charges;
CREATE POLICY additional_charges_select_patient_or_admin ON public.additional_bill_charges
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.bills b
            WHERE b.id = bill_id
              AND (
                  b.patient_id = public.current_patient_id()
                  OR public.is_hospital_admin(b.hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
              )
        )
    );

DROP POLICY IF EXISTS additional_charges_insert_admin ON public.additional_bill_charges;
CREATE POLICY additional_charges_insert_admin ON public.additional_bill_charges
    FOR INSERT TO authenticated
    WITH CHECK (public.is_hospital_admin(hospital_id, ARRAY['owner', 'admin', 'billing_staff']));

DROP POLICY IF EXISTS additional_charges_update_patient_or_admin ON public.additional_bill_charges;
CREATE POLICY additional_charges_update_patient_or_admin ON public.additional_bill_charges
    FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.bills b
            WHERE b.id = bill_id
              AND (
                  b.patient_id = public.current_patient_id()
                  OR public.is_hospital_admin(b.hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
              )
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.bills b
            WHERE b.id = bill_id
              AND (
                  b.patient_id = public.current_patient_id()
                  OR public.is_hospital_admin(b.hospital_id, ARRAY['owner', 'admin', 'billing_staff'])
              )
        )
    );
