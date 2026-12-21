-- ============================================================================
-- SehatSaarthi Patient Appointments Table + Owner RLS
-- Run via: npm run db:migrate
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.appointments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  treatment_id      TEXT NOT NULL,
  treatment_name    TEXT,
  hospital_id       TEXT,
  hospital_name     TEXT NOT NULL,
  city              TEXT NOT NULL,
  department        TEXT,
  doctor_name       TEXT,
  budget            INTEGER NOT NULL DEFAULT 0,
  estimate_low      INTEGER,
  estimate_high     INTEGER,
  appointment_date  TEXT NOT NULL DEFAULT '',
  appointment_time  TEXT,
  note              TEXT,
  status            TEXT NOT NULL DEFAULT 'planned'
                    CHECK (status IN ('planned', 'requested', 'confirmed', 'cancelled')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_user_date
  ON public.appointments(user_id, appointment_date ASC);

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS appointments_owner_all ON public.appointments;
CREATE POLICY appointments_owner_all ON public.appointments
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointments TO authenticated;
