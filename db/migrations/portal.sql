-- ============================================================================
-- SehatSaarthi Hospital Portal & Emergency Alert Migration (/db/migrations/portal.sql)
-- Prototype Only. Atomic PostGIS emergency routing, live ER/bed availability,
-- hospital-reported price overrides, appointment requests, and non-personal analytics.
-- ============================================================================

SET search_path TO public, extensions;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'emergency_condition_enum') THEN
    CREATE TYPE emergency_condition_enum AS ENUM (
      'cardiac',
      'stroke',
      'accident',
      'breathing',
      'pregnancy',
      'other'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'alert_status_enum') THEN
    CREATE TYPE alert_status_enum AS ENUM ('open', 'accepted', 'expired', 'cancelled');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'alert_target_status_enum') THEN
    CREATE TYPE alert_target_status_enum AS ENUM ('pending', 'accepted', 'declined', 'expired');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'er_status_enum') THEN
    CREATE TYPE er_status_enum AS ENUM ('open', 'busy', 'diverted');
  END IF;
END $$;

-- 1. Emergency Alerts
CREATE TABLE IF NOT EXISTS public.emergency_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  condition_type emergency_condition_enum NOT NULL DEFAULT 'other',
  notes_short TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  contact_phone TEXT NOT NULL,
  consent_location BOOLEAN NOT NULL DEFAULT FALSE,
  status alert_status_enum NOT NULL DEFAULT 'open',
  accepted_facility_id TEXT REFERENCES public.facilities(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '10 minutes')
);

CREATE INDEX IF NOT EXISTS idx_emergency_alerts_created_by ON public.emergency_alerts(created_by);
CREATE INDEX IF NOT EXISTS idx_emergency_alerts_status_exp ON public.emergency_alerts(status, expires_at);

-- 2. Emergency Alert Targets (up to 3 nearest staff-enabled emergency facilities)
CREATE TABLE IF NOT EXISTS public.alert_targets (
  id BIGSERIAL PRIMARY KEY,
  alert_id UUID NOT NULL REFERENCES public.emergency_alerts(id) ON DELETE CASCADE,
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  distance_km DOUBLE PRECISION NOT NULL,
  status alert_target_status_enum NOT NULL DEFAULT 'pending',
  reason TEXT,
  responded_at TIMESTAMPTZ,
  responded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (alert_id, facility_id)
);

CREATE INDEX IF NOT EXISTS idx_alert_targets_facility_status ON public.alert_targets(facility_id, status);
CREATE INDEX IF NOT EXISTS idx_alert_targets_alert_id ON public.alert_targets(alert_id);

-- 3. Live ER & Bed Availability (freshness tracked via updated_at)
CREATE TABLE IF NOT EXISTS public.facility_availability (
  facility_id TEXT PRIMARY KEY REFERENCES public.facilities(id) ON DELETE CASCADE,
  icu_beds_free INTEGER NOT NULL DEFAULT 0 CHECK (icu_beds_free >= 0),
  general_beds_free INTEGER NOT NULL DEFAULT 0 CHECK (general_beds_free >= 0),
  er_status er_status_enum NOT NULL DEFAULT 'open',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

-- 4. Appointment Requests (booked from /report doctors or facility profiles)
CREATE TABLE IF NOT EXISTS public.appointment_requests (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  patient_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  specialty TEXT NOT NULL,
  preferred_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'declined', 'completed')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_appt_req_facility_id ON public.appointment_requests(facility_id);
CREATE INDEX IF NOT EXISTS idx_appt_req_patient_id ON public.appointment_requests(patient_user_id);

-- 5. Hospital-Reported Procedure Price Overrides
CREATE TABLE IF NOT EXISTS public.facility_price_overrides (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  procedure_id TEXT NOT NULL REFERENCES public.treatments(id) ON DELETE CASCADE,
  room_type TEXT NOT NULL DEFAULT 'general',
  price_low NUMERIC(12, 2) NOT NULL CHECK (price_low >= 0),
  price_high NUMERIC(12, 2) NOT NULL CHECK (price_high >= price_low),
  hbp_reference NUMERIC(12, 2),
  deviation_flag BOOLEAN NOT NULL DEFAULT FALSE,
  provenance TEXT NOT NULL DEFAULT 'hospital_reported',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (facility_id, procedure_id, room_type)
);

CREATE INDEX IF NOT EXISTS idx_fpo_facility_id ON public.facility_price_overrides(facility_id);
CREATE INDEX IF NOT EXISTS idx_fpo_procedure_id ON public.facility_price_overrides(procedure_id);

-- 6. Aggregated Non-Personal Analytics Events (no PII stored)
CREATE TABLE IF NOT EXISTS public.facility_events (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('profile_view', 'search_impression', 'compare_select', 'appointment_request')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_facility_events_fac_type ON public.facility_events(facility_id, event_type, created_at);

-- ----------------------------------------------------------------------------
-- Realtime Publication (idempotent)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.emergency_alerts;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.alert_targets;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.facility_availability;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- RPC Functions: expire_stale_alerts, create_emergency_alert, accept_alert, decline_alert
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_stale_alerts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  UPDATE public.emergency_alerts
     SET status = 'expired'
   WHERE status = 'open'
     AND expires_at <= now();
  GET DIAGNOSTICS v_count = ROW_COUNT;

  UPDATE public.alert_targets t
     SET status = 'expired',
         responded_at = COALESCE(t.responded_at, now())
    FROM public.emergency_alerts a
   WHERE t.alert_id = a.id
     AND a.status = 'expired'
     AND t.status = 'pending';

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_emergency_alert(
  p_created_by UUID,
  p_condition emergency_condition_enum,
  p_notes_short TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_contact_phone TEXT,
  p_consent_location BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_alert_id UUID;
  v_expires_at TIMESTAMPTZ := now() + interval '10 minutes';
  v_origin GEOGRAPHY := ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography;
  v_targets JSONB := '[]'::jsonb;
  v_rec RECORD;
BEGIN
  IF NOT COALESCE(p_consent_location, FALSE) THEN
    RAISE EXCEPTION 'Location consent is required to broadcast an emergency alert.';
  END IF;

  INSERT INTO public.emergency_alerts (
    created_by, condition_type, notes_short, lat, lng,
    contact_phone, consent_location, status, expires_at
  )
  VALUES (
    p_created_by, p_condition, LEFT(COALESCE(p_notes_short, ''), 240), p_lat, p_lng,
    LEFT(COALESCE(p_contact_phone, ''), 30), TRUE, 'open', v_expires_at
  )
  RETURNING id INTO v_alert_id;

  -- Select the 3 nearest emergency-capable facilities that have an approved staff account
  FOR v_rec IN
    SELECT
      f.id AS facility_id,
      f.name_display,
      ROUND((ST_Distance(f.geom, v_origin) / 1000.0)::numeric, 2)::double precision AS distance_km
    FROM public.facilities f
    WHERE EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.facility_id = f.id
        AND p.role = 'hospital_staff'
    )
    AND (
      EXISTS (
        SELECT 1 FROM public.facility_services fs
        WHERE fs.facility_id = f.id
          AND fs.service = 'emergency_24x7'
          AND fs.available IS TRUE
      )
      OR f.care_level >= 2
    )
    ORDER BY ST_Distance(f.geom, v_origin) ASC
    LIMIT 3
  LOOP
    INSERT INTO public.alert_targets (alert_id, facility_id, distance_km, status)
    VALUES (v_alert_id, v_rec.facility_id, v_rec.distance_km, 'pending');

    v_targets := v_targets || jsonb_build_object(
      'facility_id', v_rec.facility_id,
      'name_display', v_rec.name_display,
      'distance_km', v_rec.distance_km,
      'status', 'pending'
    );
  END LOOP;

  INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
  VALUES (
    COALESCE(p_created_by::text, 'guest'),
    'create_emergency_alert',
    'emergency_alerts',
    v_alert_id::text,
    jsonb_build_object('condition', p_condition, 'target_count', jsonb_array_length(v_targets)),
    'src-demo-seed',
    'demo',
    1.0
  );

  RETURN jsonb_build_object(
    'alert_id', v_alert_id,
    'expires_at', v_expires_at,
    'targets', v_targets
  );
END;
$$;

-- Atomic First-Accept-Wins RPC with FOR UPDATE lock on emergency_alerts row
CREATE OR REPLACE FUNCTION public.accept_alert(
  p_alert_id UUID,
  p_facility_id TEXT,
  p_staff_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alert public.emergency_alerts%ROWTYPE;
  v_target public.alert_targets%ROWTYPE;
BEGIN
  SELECT * INTO v_alert
    FROM public.emergency_alerts
   WHERE id = p_alert_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'alert_not_found');
  END IF;

  IF v_alert.status = 'open' AND v_alert.expires_at <= now() THEN
    UPDATE public.emergency_alerts SET status = 'expired' WHERE id = p_alert_id;
    UPDATE public.alert_targets
       SET status = 'expired', responded_at = COALESCE(responded_at, now())
     WHERE alert_id = p_alert_id AND status = 'pending';
    RETURN jsonb_build_object('ok', false, 'error', 'expired');
  END IF;

  IF v_alert.status <> 'open' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'already_closed',
      'status', v_alert.status,
      'accepted_facility_id', v_alert.accepted_facility_id
    );
  END IF;

  SELECT * INTO v_target
    FROM public.alert_targets
   WHERE alert_id = p_alert_id
     AND facility_id = p_facility_id
   FOR UPDATE;

  IF NOT FOUND OR v_target.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'target_not_pending');
  END IF;

  UPDATE public.emergency_alerts
     SET status = 'accepted',
         accepted_facility_id = p_facility_id
   WHERE id = p_alert_id;

  UPDATE public.alert_targets
     SET status = 'accepted',
         responded_at = now(),
         responded_by = p_staff_user_id
   WHERE alert_id = p_alert_id
     AND facility_id = p_facility_id;

  UPDATE public.alert_targets
     SET status = 'expired',
         responded_at = now()
   WHERE alert_id = p_alert_id
     AND facility_id <> p_facility_id
     AND status = 'pending';

  INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
  VALUES (
    COALESCE(p_staff_user_id::text, 'hospital_staff'),
    'accept_emergency_alert',
    'emergency_alerts',
    p_alert_id::text,
    jsonb_build_object('facility_id', p_facility_id),
    'src-demo-seed',
    'hospital_verified',
    1.0
  );

  RETURN jsonb_build_object(
    'ok', true,
    'alert_id', p_alert_id,
    'accepted_facility_id', p_facility_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.decline_alert(
  p_alert_id UUID,
  p_facility_id TEXT,
  p_staff_user_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_reason TEXT := TRIM(COALESCE(p_reason, ''));
  v_updated INTEGER := 0;
BEGIN
  IF v_clean_reason = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'reason_required');
  END IF;

  UPDATE public.alert_targets
     SET status = 'declined',
         reason = LEFT(v_clean_reason, 120),
         responded_at = now(),
         responded_by = p_staff_user_id
   WHERE alert_id = p_alert_id
     AND facility_id = p_facility_id
     AND status = 'pending';
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'target_not_pending');
  END IF;

  INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
  VALUES (
    COALESCE(p_staff_user_id::text, 'hospital_staff'),
    'decline_emergency_alert',
    'alert_targets',
    p_alert_id::text,
    jsonb_build_object('facility_id', p_facility_id, 'reason', v_clean_reason),
    'src-demo-seed',
    'hospital_verified',
    1.0
  );

  RETURN jsonb_build_object('ok', true, 'alert_id', p_alert_id, 'facility_id', p_facility_id);
END;
$$;

-- ----------------------------------------------------------------------------
-- RLS Policies for Portal & Emergency Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.emergency_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_price_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.emergency_alerts FROM anon, authenticated;
REVOKE ALL ON TABLE public.alert_targets FROM anon, authenticated;
REVOKE ALL ON TABLE public.facility_availability FROM anon, authenticated;
REVOKE ALL ON TABLE public.appointment_requests FROM anon, authenticated;
REVOKE ALL ON TABLE public.facility_price_overrides FROM anon, authenticated;
REVOKE ALL ON TABLE public.facility_events FROM anon, authenticated;

-- Public read for live availability and hospital-reported price overrides
GRANT SELECT ON TABLE public.facility_availability TO anon, authenticated;
GRANT SELECT ON TABLE public.facility_price_overrides TO anon, authenticated;

GRANT INSERT, UPDATE ON TABLE public.facility_availability TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.facility_price_overrides TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.emergency_alerts TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.alert_targets TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.appointment_requests TO authenticated;
GRANT SELECT ON TABLE public.facility_events TO authenticated;

-- Non-recursive SECURITY DEFINER helpers so emergency_alerts <-> alert_targets RLS never loops
CREATE OR REPLACE FUNCTION public.is_alert_target_for_facility(p_alert_id UUID, p_facility_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.alert_targets t
    WHERE t.alert_id = p_alert_id AND t.facility_id = p_facility_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_alert_creator(p_alert_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.emergency_alerts a
    WHERE a.id = p_alert_id AND a.created_by = p_user_id
  );
$$;

-- emergency_alerts: patient sees own; admin sees all; staff sees ONLY alerts targeted to their own facility_id
DROP POLICY IF EXISTS alerts_select_scoped ON public.emergency_alerts;
CREATE POLICY alerts_select_scoped
  ON public.emergency_alerts FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR public.current_role() = 'admin'
    OR (
      public.current_role() = 'hospital_staff'
      AND public.is_alert_target_for_facility(id, public.current_facility_id())
    )
  );

DROP POLICY IF EXISTS alerts_cancel_owner ON public.emergency_alerts;
CREATE POLICY alerts_cancel_owner
  ON public.emergency_alerts FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR public.current_role() = 'admin')
  WITH CHECK (created_by = auth.uid() OR public.current_role() = 'admin');

-- alert_targets: strictly scoped to own facility_id or admin or creator of parent alert
DROP POLICY IF EXISTS alert_targets_select_scoped ON public.alert_targets;
CREATE POLICY alert_targets_select_scoped
  ON public.alert_targets FOR SELECT TO authenticated
  USING (
    public.current_role() = 'admin'
    OR (
      public.current_role() = 'hospital_staff'
      AND facility_id = public.current_facility_id()
    )
    OR public.is_alert_creator(alert_id, auth.uid())
  );

-- facility_availability: public read; own hospital_staff or admin write
DROP POLICY IF EXISTS availability_public_read ON public.facility_availability;
CREATE POLICY availability_public_read
  ON public.facility_availability FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS availability_staff_write ON public.facility_availability;
CREATE POLICY availability_staff_write
  ON public.facility_availability FOR ALL TO authenticated
  USING (
    public.current_role() = 'admin'
    OR (public.current_role() = 'hospital_staff' AND facility_id = public.current_facility_id())
  )
  WITH CHECK (
    public.current_role() = 'admin'
    OR (public.current_role() = 'hospital_staff' AND facility_id = public.current_facility_id())
  );

-- facility_price_overrides: public read; own hospital_staff or admin write
DROP POLICY IF EXISTS fpo_public_read ON public.facility_price_overrides;
CREATE POLICY fpo_public_read
  ON public.facility_price_overrides FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS fpo_staff_write ON public.facility_price_overrides;
CREATE POLICY fpo_staff_write
  ON public.facility_price_overrides FOR ALL TO authenticated
  USING (
    public.current_role() = 'admin'
    OR (public.current_role() = 'hospital_staff' AND facility_id = public.current_facility_id())
  )
  WITH CHECK (
    public.current_role() = 'admin'
    OR (public.current_role() = 'hospital_staff' AND facility_id = public.current_facility_id())
  );

-- appointment_requests: own patient or target facility staff or admin
DROP POLICY IF EXISTS appt_req_select_scoped ON public.appointment_requests;
CREATE POLICY appt_req_select_scoped
  ON public.appointment_requests FOR SELECT TO authenticated
  USING (
    patient_user_id = auth.uid()
    OR public.current_role() = 'admin'
    OR (public.current_role() = 'hospital_staff' AND facility_id = public.current_facility_id())
  );

DROP POLICY IF EXISTS appt_req_staff_update ON public.appointment_requests;
CREATE POLICY appt_req_staff_update
  ON public.appointment_requests FOR UPDATE TO authenticated
  USING (
    public.current_role() = 'admin'
    OR (public.current_role() = 'hospital_staff' AND facility_id = public.current_facility_id())
  )
  WITH CHECK (
    public.current_role() = 'admin'
    OR (public.current_role() = 'hospital_staff' AND facility_id = public.current_facility_id())
  );

-- facility_events: own staff or admin read (aggregated non-personal counts)
DROP POLICY IF EXISTS events_staff_read ON public.facility_events;
CREATE POLICY events_staff_read
  ON public.facility_events FOR SELECT TO authenticated
  USING (
    public.current_role() = 'admin'
    OR (public.current_role() = 'hospital_staff' AND facility_id = public.current_facility_id())
  );

GRANT EXECUTE ON FUNCTION public.expire_stale_alerts() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_emergency_alert(UUID, emergency_condition_enum, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_alert(UUID, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_alert(UUID, TEXT, UUID, TEXT) TO authenticated;
