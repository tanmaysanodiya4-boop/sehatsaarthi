-- ============================================================================
-- Migration 007: Medical Report Analyzer & Private Storage (Module E)
-- ============================================================================
-- Tables created:
--   1. public.medical_reports                 - Private storage metadata (NO public URLs)
--   2. public.report_analysis                 - Plain-language AI explanation + disclaimer
--   3. public.report_extracted_parameters     - Structured completed lab test values
--   4. public.report_recommended_pending_tests - Clinician-ordered pending tests only
--
-- Storage bucket & policies:
--   - Creates private bucket `medical-reports` (public = false, 10 MB, PDF/images)
--   - Only the owning patient (`auth.uid()`) can upload, view, or delete files
--     under their own folder: `{auth.uid()}/{report_uuid}.{ext}`
--
-- Responsible AI Guardrails:
--   - AI analysis requires `patient_consent_for_ai = TRUE` on the parent report
--   - `report_analysis.disclaimer` is mandatory (no definitive diagnoses)
--   - `report_recommended_pending_tests.is_prescribed_by_ai` MUST be FALSE
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. medical_reports (stores private storage paths, NEVER public URLs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.medical_reports (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id             UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    storage_bucket         TEXT NOT NULL DEFAULT 'medical-reports' CHECK (storage_bucket = 'medical-reports'),
    storage_path           TEXT NOT NULL UNIQUE CHECK (
        storage_path !~* '^https?://'
        AND storage_path NOT LIKE '%..%'
        AND storage_path ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+$'
    ),
    file_name              TEXT NOT NULL CHECK (char_length(trim(file_name)) >= 1),
    mime_type              TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
    file_size_bytes        BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760), -- 10 MB max
    report_type            TEXT NOT NULL DEFAULT 'lab_report' CHECK (report_type IN ('lab_report', 'imaging', 'prescription', 'discharge_summary', 'pathology', 'other')),
    report_date            DATE CHECK (report_date IS NULL OR report_date <= CURRENT_DATE),
    lab_or_hospital_name   TEXT,
    ordering_doctor_name   TEXT,
    patient_consent_for_ai BOOLEAN NOT NULL DEFAULT FALSE,
    consent_timestamp      TIMESTAMPTZ,
    upload_status          TEXT NOT NULL DEFAULT 'uploaded' CHECK (upload_status IN ('pending_upload', 'uploaded', 'processing', 'analyzed', 'failed', 'deleted')),
    is_demo                BOOLEAN NOT NULL DEFAULT FALSE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

COMMENT ON TABLE public.medical_reports IS
    'Metadata for patient-uploaded medical reports stored in private Supabase Storage. Never stores public URLs.';

CREATE OR REPLACE FUNCTION public.track_report_ai_consent()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.patient_consent_for_ai THEN
            NEW.consent_timestamp := COALESCE(NEW.consent_timestamp, timezone('utc', now()));
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.patient_consent_for_ai IS DISTINCT FROM OLD.patient_consent_for_ai THEN
            NEW.consent_timestamp := timezone('utc', now());
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_medical_reports_consent ON public.medical_reports;
CREATE TRIGGER trg_medical_reports_consent
    BEFORE INSERT OR UPDATE ON public.medical_reports
    FOR EACH ROW EXECUTE FUNCTION public.track_report_ai_consent();

DROP TRIGGER IF EXISTS trg_medical_reports_updated_at ON public.medical_reports;
CREATE TRIGGER trg_medical_reports_updated_at
    BEFORE UPDATE ON public.medical_reports
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. report_analysis
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.report_analysis (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id              UUID NOT NULL REFERENCES public.medical_reports(id) ON DELETE CASCADE,
    patient_id             UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    analysis_status        TEXT NOT NULL DEFAULT 'queued' CHECK (analysis_status IN ('queued', 'processing', 'completed', 'failed', 'needs_review')),
    model_version          TEXT,
    language               TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'bn', 'te', 'mr', 'ta', 'gu', 'kn', 'ml', 'pa', 'or', 'ur', 'other')),
    plain_language_summary TEXT,
    key_observations       TEXT[] NOT NULL DEFAULT '{}',
    disclaimer             TEXT NOT NULL DEFAULT 'This AI-generated explanation is for educational navigation only and is NOT a medical diagnosis or prescription. Always consult a qualified healthcare professional.',
    confidence_score       NUMERIC(4, 3) CHECK (confidence_score IS NULL OR (confidence_score >= 0 AND confidence_score <= 1)),
    ocr_text_redacted      TEXT,
    completed_at           TIMESTAMPTZ,
    error_message          TEXT,
    is_demo                BOOLEAN NOT NULL DEFAULT FALSE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_report_analysis_disclaimer_nonempty CHECK (char_length(trim(disclaimer)) >= 20)
);

COMMENT ON TABLE public.report_analysis IS
    'Simple-language AI explanations for uploaded medical reports. Requires explicit patient consent and always carries a non-diagnosis disclaimer.';

-- Enforce patient match & explicit AI consent before analysis rows are created
CREATE OR REPLACE FUNCTION public.validate_report_analysis_consent()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_patient_id UUID;
    v_consent BOOLEAN;
BEGIN
    SELECT mr.patient_id, mr.patient_consent_for_ai
    INTO v_patient_id, v_consent
    FROM public.medical_reports mr
    WHERE mr.id = NEW.report_id;

    IF v_patient_id IS NULL THEN
        RAISE EXCEPTION 'Referenced medical_report % does not exist.', NEW.report_id;
    END IF;

    IF NEW.patient_id <> v_patient_id THEN
        RAISE EXCEPTION 'report_analysis.patient_id (%) must match medical_reports.patient_id (%).',
            NEW.patient_id, v_patient_id;
    END IF;

    IF NOT v_consent THEN
        RAISE EXCEPTION 'Cannot create AI report analysis without patient_consent_for_ai = TRUE on medical_reports.';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_report_analysis_consent ON public.report_analysis;
CREATE TRIGGER trg_report_analysis_consent
    BEFORE INSERT OR UPDATE ON public.report_analysis
    FOR EACH ROW EXECUTE FUNCTION public.validate_report_analysis_consent();

DROP TRIGGER IF EXISTS trg_report_analysis_updated_at ON public.report_analysis;
CREATE TRIGGER trg_report_analysis_updated_at
    BEFORE UPDATE ON public.report_analysis
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. report_extracted_parameters (completed tests extracted from the report)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.report_extracted_parameters (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id          UUID NOT NULL REFERENCES public.report_analysis(id) ON DELETE CASCADE,
    report_id            UUID NOT NULL REFERENCES public.medical_reports(id) ON DELETE CASCADE,
    patient_id           UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    parameter_name       TEXT NOT NULL CHECK (char_length(trim(parameter_name)) >= 1),
    value_numeric        NUMERIC(14, 4),
    value_text           TEXT NOT NULL,
    unit                 TEXT,
    reference_range_text TEXT,
    reference_low        NUMERIC(14, 4),
    reference_high       NUMERIC(14, 4),
    abnormal_flag        TEXT NOT NULL DEFAULT 'unknown' CHECK (abnormal_flag IN ('normal', 'low', 'high', 'critical', 'unknown')),
    plain_explanation    TEXT,
    is_completed_test    BOOLEAN NOT NULL DEFAULT TRUE CHECK (is_completed_test = TRUE),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_extracted_ref_bounds CHECK (reference_low IS NULL OR reference_high IS NULL OR reference_high >= reference_low)
);

COMMENT ON TABLE public.report_extracted_parameters IS
    'Structured lab parameters extracted strictly from tests already completed in the uploaded report.';

CREATE OR REPLACE FUNCTION public.validate_report_child_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_report_id UUID;
    v_patient_id UUID;
BEGIN
    SELECT ra.report_id, ra.patient_id
    INTO v_report_id, v_patient_id
    FROM public.report_analysis ra
    WHERE ra.id = NEW.analysis_id;

    IF v_report_id IS NULL THEN
        RAISE EXCEPTION 'Referenced report_analysis % does not exist.', NEW.analysis_id;
    END IF;

    IF NEW.report_id <> v_report_id OR NEW.patient_id <> v_patient_id THEN
        RAISE EXCEPTION 'report_id and patient_id must match the parent report_analysis record.';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_extracted_params_validate_owner ON public.report_extracted_parameters;
CREATE TRIGGER trg_extracted_params_validate_owner
    BEFORE INSERT OR UPDATE ON public.report_extracted_parameters
    FOR EACH ROW EXECUTE FUNCTION public.validate_report_child_ownership();

DROP TRIGGER IF EXISTS trg_extracted_params_updated_at ON public.report_extracted_parameters;
CREATE TRIGGER trg_extracted_params_updated_at
    BEFORE UPDATE ON public.report_extracted_parameters
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. report_recommended_pending_tests (clinician-ordered pending vs completed)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.report_recommended_pending_tests (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id              UUID NOT NULL REFERENCES public.report_analysis(id) ON DELETE CASCADE,
    report_id                UUID NOT NULL REFERENCES public.medical_reports(id) ON DELETE CASCADE,
    patient_id               UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    test_name                TEXT NOT NULL CHECK (char_length(trim(test_name)) >= 2),
    source_type              TEXT NOT NULL CHECK (source_type IN ('clinician_ordered_pending', 'follow_up_discussion_note', 'already_completed_reference')),
    ordering_clinician_name  TEXT,
    clinician_order_evidence TEXT, -- excerpt from report/prescription confirming clinician order
    is_prescribed_by_ai      BOOLEAN NOT NULL DEFAULT FALSE CHECK (is_prescribed_by_ai = FALSE),
    status                   TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
    linked_diagnostic_id     UUID REFERENCES public.hospital_diagnostics(id) ON DELETE SET NULL,
    notes                    TEXT,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_pending_test_clinician_evidence CHECK (
        source_type <> 'clinician_ordered_pending'
        OR char_length(trim(COALESCE(clinician_order_evidence, ''))) >= 3
    )
);

COMMENT ON TABLE public.report_recommended_pending_tests IS
    'Clearly separates clinician-ordered pending tests from completed tests. CHECK (is_prescribed_by_ai = FALSE) blocks AI from prescribing tests.';

DROP TRIGGER IF EXISTS trg_pending_tests_validate_owner ON public.report_recommended_pending_tests;
CREATE TRIGGER trg_pending_tests_validate_owner
    BEFORE INSERT OR UPDATE ON public.report_recommended_pending_tests
    FOR EACH ROW EXECUTE FUNCTION public.validate_report_child_ownership();

DROP TRIGGER IF EXISTS trg_pending_tests_updated_at ON public.report_recommended_pending_tests;
CREATE TRIGGER trg_pending_tests_updated_at
    BEFORE UPDATE ON public.report_recommended_pending_tests
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_medical_reports_patient ON public.medical_reports(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_report_analysis_report ON public.report_analysis(report_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_report_analysis_patient ON public.report_analysis(patient_id);
CREATE INDEX IF NOT EXISTS idx_extracted_params_analysis ON public.report_extracted_parameters(analysis_id);
CREATE INDEX IF NOT EXISTS idx_extracted_params_abnormal ON public.report_extracted_parameters(patient_id, abnormal_flag) WHERE abnormal_flag <> 'normal';
CREATE INDEX IF NOT EXISTS idx_pending_tests_patient_status ON public.report_recommended_pending_tests(patient_id, status);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS) — STRICT PATIENT-ONLY ACCESS
-- ----------------------------------------------------------------------------
ALTER TABLE public.medical_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_extracted_parameters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_recommended_pending_tests ENABLE ROW LEVEL SECURITY;

-- medical_reports
DROP POLICY IF EXISTS medical_reports_select_own ON public.medical_reports;
CREATE POLICY medical_reports_select_own ON public.medical_reports
    FOR SELECT TO authenticated
    USING (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS medical_reports_insert_own ON public.medical_reports;
CREATE POLICY medical_reports_insert_own ON public.medical_reports
    FOR INSERT TO authenticated
    WITH CHECK (
        patient_id = public.current_patient_id()
        AND split_part(storage_path, '/', 1) = auth.uid()::text
    );

DROP POLICY IF EXISTS medical_reports_update_own ON public.medical_reports;
CREATE POLICY medical_reports_update_own ON public.medical_reports
    FOR UPDATE TO authenticated
    USING (patient_id = public.current_patient_id())
    WITH CHECK (
        patient_id = public.current_patient_id()
        AND split_part(storage_path, '/', 1) = auth.uid()::text
    );

DROP POLICY IF EXISTS medical_reports_delete_own ON public.medical_reports;
CREATE POLICY medical_reports_delete_own ON public.medical_reports
    FOR DELETE TO authenticated
    USING (patient_id = public.current_patient_id());

-- report_analysis (patients read/delete own; AI backend writes via service_role)
DROP POLICY IF EXISTS report_analysis_select_own ON public.report_analysis;
CREATE POLICY report_analysis_select_own ON public.report_analysis
    FOR SELECT TO authenticated
    USING (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS report_analysis_delete_own ON public.report_analysis;
CREATE POLICY report_analysis_delete_own ON public.report_analysis
    FOR DELETE TO authenticated
    USING (patient_id = public.current_patient_id());

-- report_extracted_parameters (patients read own; AI backend writes via service_role)
DROP POLICY IF EXISTS extracted_params_select_own ON public.report_extracted_parameters;
CREATE POLICY extracted_params_select_own ON public.report_extracted_parameters
    FOR SELECT TO authenticated
    USING (patient_id = public.current_patient_id());

-- report_recommended_pending_tests (patients read & update completion status only for own rows)
DROP POLICY IF EXISTS pending_tests_select_own ON public.report_recommended_pending_tests;
CREATE POLICY pending_tests_select_own ON public.report_recommended_pending_tests
    FOR SELECT TO authenticated
    USING (patient_id = public.current_patient_id());

DROP POLICY IF EXISTS pending_tests_update_own ON public.report_recommended_pending_tests;
CREATE POLICY pending_tests_update_own ON public.report_recommended_pending_tests
    FOR UPDATE TO authenticated
    USING (patient_id = public.current_patient_id())
    WITH CHECK (patient_id = public.current_patient_id());

-- ----------------------------------------------------------------------------
-- Private Supabase Storage Bucket & Access Policies
-- ----------------------------------------------------------------------------
-- Guarded with schema check so migrations stay safe even if tested outside Supabase.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES (
            'medical-reports',
            'medical-reports',
            FALSE,
            10485760, -- 10 MB
            ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
        )
        ON CONFLICT (id) DO UPDATE SET
            public = FALSE,
            file_size_limit = 10485760,
            allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
        DROP POLICY IF EXISTS medical_reports_storage_select_own ON storage.objects;
        CREATE POLICY medical_reports_storage_select_own ON storage.objects
            FOR SELECT TO authenticated
            USING (
                bucket_id = 'medical-reports'
                AND (storage.foldername(name))[1] = auth.uid()::text
                AND name NOT LIKE '%..%'
            );

        DROP POLICY IF EXISTS medical_reports_storage_insert_own ON storage.objects;
        CREATE POLICY medical_reports_storage_insert_own ON storage.objects
            FOR INSERT TO authenticated
            WITH CHECK (
                bucket_id = 'medical-reports'
                AND (storage.foldername(name))[1] = auth.uid()::text
                AND name NOT LIKE '%..%'
            );

        DROP POLICY IF EXISTS medical_reports_storage_update_own ON storage.objects;
        CREATE POLICY medical_reports_storage_update_own ON storage.objects
            FOR UPDATE TO authenticated
            USING (
                bucket_id = 'medical-reports'
                AND (storage.foldername(name))[1] = auth.uid()::text
                AND name NOT LIKE '%..%'
            )
            WITH CHECK (
                bucket_id = 'medical-reports'
                AND (storage.foldername(name))[1] = auth.uid()::text
                AND name NOT LIKE '%..%'
            );

        DROP POLICY IF EXISTS medical_reports_storage_delete_own ON storage.objects;
        CREATE POLICY medical_reports_storage_delete_own ON storage.objects
            FOR DELETE TO authenticated
            USING (
                bucket_id = 'medical-reports'
                AND (storage.foldername(name))[1] = auth.uid()::text
                AND name NOT LIKE '%..%'
            );
    END IF;
END $$;
