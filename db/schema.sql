-- ============================================================================
-- SehatSaarthi Data Trust Layer — Stage A Schema
-- PostgreSQL + PostGIS (Supabase compatible, idempotent)
--
-- Ground Rules Enforced at Schema Level:
-- 1. Every data table carries: source_id (FK -> sources), provenance enum,
--    confidence [0,1], verified_at (nullable), and notes.
-- 2. Unknown is NULL (e.g., pmjay_empanelment.empanelled, facility_services.available),
--    never assumed FALSE when unverified.
-- 3. PostGIS geography(Point, 4326) with GiST spatial indexes.
-- ============================================================================

SET search_path TO public, extensions;

CREATE EXTENSION IF NOT EXISTS postgis;

-- ----------------------------------------------------------------------------
-- Enums (idempotent creation)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'provenance_type') THEN
    CREATE TYPE provenance_type AS ENUM ('official', 'osm', 'derived', 'modeled', 'demo');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'facility_type_enum') THEN
    CREATE TYPE facility_type_enum AS ENUM (
      'medical_college',
      'district_hospital',
      'chc',
      'phc',
      'private_multispecialty',
      'trust_hospital',
      'nursing_home',
      'clinic',
      'diagnostic_center'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'service_type_enum') THEN
    CREATE TYPE service_type_enum AS ENUM (
      'emergency_24x7',
      'icu',
      'nicu',
      'ot',
      'cath_lab',
      'dialysis',
      'mri',
      'ct',
      'xray',
      'lab',
      'blood_bank',
      'ambulance',
      'pharmacy',
      'trauma',
      'maternity',
      'dental',
      'eye_ot'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tier_label_enum') THEN
    CREATE TYPE tier_label_enum AS ENUM ('X', 'Y', 'Z');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'accreditation_body_enum') THEN
    CREATE TYPE accreditation_body_enum AS ENUM ('NABH', 'PMJAY_QUALITY');
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 1. Sources Registry
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT,
  license TEXT NOT NULL,
  retrieved_at TIMESTAMPTZ,
  version TEXT,
  provenance provenance_type NOT NULL DEFAULT 'official',
  confidence DOUBLE PRECISION NOT NULL DEFAULT 1.0 CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

-- ----------------------------------------------------------------------------
-- 2. Geography: States, Districts, Cities
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS states (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS districts (
  id TEXT PRIMARY KEY,
  state_id TEXT NOT NULL REFERENCES states(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  hq_city_name TEXT NOT NULL,
  population BIGINT,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  district_id TEXT NOT NULL REFERENCES districts(id) ON DELETE CASCADE,
  state_id TEXT NOT NULL REFERENCES states(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tier_label tier_label_enum NOT NULL,
  tier_basis TEXT NOT NULL,
  is_state_capital BOOLEAN NOT NULL DEFAULT FALSE,
  is_district_hq BOOLEAN NOT NULL DEFAULT FALSE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_districts_state_id ON districts(state_id);
CREATE INDEX IF NOT EXISTS idx_cities_district_id ON cities(district_id);
CREATE INDEX IF NOT EXISTS idx_cities_tier_label ON cities(tier_label);
CREATE INDEX IF NOT EXISTS idx_cities_geom ON cities USING GIST(geom);

-- ----------------------------------------------------------------------------
-- 3. Facilities & Capabilities
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS facilities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_display TEXT NOT NULL,
  district_id TEXT NOT NULL REFERENCES districts(id) ON DELETE CASCADE,
  city_id TEXT REFERENCES cities(id) ON DELETE SET NULL,
  facility_type facility_type_enum NOT NULL,
  care_level INTEGER NOT NULL CHECK (care_level BETWEEN 1 AND 4),
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  address TEXT,
  phone TEXT,
  website TEXT,
  operator TEXT,
  location_approximate BOOLEAN NOT NULL DEFAULT FALSE,
  osm_id TEXT,
  beds INTEGER,
  raw_tags JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_facilities_geom ON facilities USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_facilities_city_id ON facilities(city_id);
CREATE INDEX IF NOT EXISTS idx_facilities_district_id ON facilities(district_id);
CREATE INDEX IF NOT EXISTS idx_facilities_facility_type ON facilities(facility_type);
CREATE UNIQUE INDEX IF NOT EXISTS idx_facilities_osm_id_unique ON facilities(osm_id) WHERE osm_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS facility_services (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  service service_type_enum NOT NULL,
  available BOOLEAN, -- NULL means unknown / unverified
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (facility_id, service)
);

CREATE INDEX IF NOT EXISTS idx_facility_services_facility_id ON facility_services(facility_id);
CREATE INDEX IF NOT EXISTS idx_facility_services_service ON facility_services(service);

CREATE TABLE IF NOT EXISTS departments (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  specialty TEXT NOT NULL,
  opd_days TEXT[] NOT NULL DEFAULT ARRAY['Mon','Tue','Wed','Thu','Fri','Sat'],
  fee_min INTEGER,
  fee_max INTEGER,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (facility_id, specialty)
);

CREATE INDEX IF NOT EXISTS idx_departments_facility_id ON departments(facility_id);
CREATE INDEX IF NOT EXISTS idx_departments_specialty ON departments(specialty);

-- ----------------------------------------------------------------------------
-- 4. Doctors & Affiliations (Modeled / Demo)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS doctors (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  gender TEXT NOT NULL,
  specialty TEXT NOT NULL,
  qualification TEXT NOT NULL,
  experience_years INTEGER NOT NULL CHECK (experience_years >= 0),
  languages TEXT[] NOT NULL,
  consultation_fee INTEGER NOT NULL CHECK (consultation_fee >= 0),
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_doctors_specialty ON doctors(specialty);

CREATE TABLE IF NOT EXISTS doctor_affiliations (
  id BIGSERIAL PRIMARY KEY,
  doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'Visiting Consultant',
  opd_schedule TEXT,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (doctor_id, facility_id)
);

CREATE INDEX IF NOT EXISTS idx_doctor_affiliations_facility_id ON doctor_affiliations(facility_id);

-- ----------------------------------------------------------------------------
-- 5. Accreditations & PM-JAY Empanelment
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS accreditations (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  body accreditation_body_enum NOT NULL,
  level TEXT,
  status TEXT, -- NULL or 'unknown' when unverified
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (facility_id, body)
);

CREATE INDEX IF NOT EXISTS idx_accreditations_facility_id ON accreditations(facility_id);

CREATE TABLE IF NOT EXISTS pmjay_empanelment (
  facility_id TEXT PRIMARY KEY REFERENCES facilities(id) ON DELETE CASCADE,
  empanelled BOOLEAN, -- NULL = unknown, never FALSE unless verified un-empanelled
  specialties TEXT[] DEFAULT '{}',
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

-- ----------------------------------------------------------------------------
-- 6. HBP 2022 Rates, Treatments, Pricing Assumptions & Modeled Procedure Prices
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hbp_rates (
  id TEXT PRIMARY KEY,
  package_code TEXT NOT NULL,
  procedure_code TEXT NOT NULL,
  specialty TEXT NOT NULL,
  procedure_name TEXT NOT NULL,
  nrp NUMERIC(12, 2) NOT NULL,
  tier1_x NUMERIC(12, 2),
  tier2_y NUMERIC(12, 2),
  tier3_z NUMERIC(12, 2),
  implant_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  hbp_version TEXT NOT NULL,
  source_page INTEGER,
  inconsistent_tiers BOOLEAN NOT NULL DEFAULT FALSE,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_hbp_rates_specialty ON hbp_rates(specialty);
CREATE INDEX IF NOT EXISTS idx_hbp_rates_package_code ON hbp_rates(package_code);
CREATE INDEX IF NOT EXISTS idx_hbp_rates_procedure_code ON hbp_rates(procedure_code);

CREATE TABLE IF NOT EXISTS treatments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL,
  hbp_procedure_codes TEXT[] NOT NULL DEFAULT '{}',
  base_price NUMERIC(12, 2) NOT NULL,
  typical_stay_days INTEGER NOT NULL,
  breakdown JSONB NOT NULL,
  pmjay_covered BOOLEAN,
  covered_share NUMERIC(5, 3),
  is_core_20 BOOLEAN NOT NULL DEFAULT FALSE,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_treatments_specialty ON treatments(specialty);

CREATE TABLE IF NOT EXISTS treatment_hbp_map (
  id BIGSERIAL PRIMARY KEY,
  treatment_id TEXT NOT NULL REFERENCES treatments(id) ON DELETE CASCADE,
  hbp_rate_id TEXT NOT NULL REFERENCES hbp_rates(id) ON DELETE CASCADE,
  procedure_code TEXT NOT NULL,
  justification TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (treatment_id, hbp_rate_id)
);

CREATE INDEX IF NOT EXISTS idx_treatment_hbp_map_treatment_id ON treatment_hbp_map(treatment_id);

CREATE TABLE IF NOT EXISTS pricing_assumptions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  low NUMERIC(10, 4) NOT NULL,
  high NUMERIC(10, 4) NOT NULL,
  rationale TEXT NOT NULL,
  editable BOOLEAN NOT NULL DEFAULT TRUE,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (kind, key)
);

CREATE TABLE IF NOT EXISTS facility_procedure_prices (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  procedure_id TEXT NOT NULL REFERENCES treatments(id) ON DELETE CASCADE,
  room_type TEXT NOT NULL DEFAULT 'general',
  price_low NUMERIC(12, 2) NOT NULL,
  price_mid NUMERIC(12, 2) NOT NULL,
  price_high NUMERIC(12, 2) NOT NULL,
  consultation_fee NUMERIC(10, 2),
  diagnostics_fee NUMERIC(10, 2),
  hbp_reference NUMERIC(12, 2),
  basis JSONB NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (facility_id, procedure_id, room_type)
);

CREATE INDEX IF NOT EXISTS idx_fpp_facility_id ON facility_procedure_prices(facility_id);
CREATE INDEX IF NOT EXISTS idx_fpp_procedure_id ON facility_procedure_prices(procedure_id);

CREATE TABLE IF NOT EXISTS price_history (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  procedure_id TEXT NOT NULL REFERENCES treatments(id) ON DELETE CASCADE,
  room_type TEXT NOT NULL DEFAULT 'general',
  price_mid NUMERIC(12, 2) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_price_history_facility_proc ON price_history(facility_id, procedure_id);

-- ----------------------------------------------------------------------------
-- 7. Quality Scores, Demo Patient Ratings, Cost Records
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quality_scores (
  facility_id TEXT PRIMARY KEY REFERENCES facilities(id) ON DELETE CASCADE,
  quality_index NUMERIC(5, 2) NOT NULL CHECK (quality_index >= 0 AND quality_index <= 100),
  components JSONB NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT
);

CREATE TABLE IF NOT EXISTS patient_ratings_demo (
  facility_id TEXT PRIMARY KEY REFERENCES facilities(id) ON DELETE CASCADE,
  rating NUMERIC(3, 2) NOT NULL CHECK (rating >= 1 AND rating <= 5),
  count INTEGER NOT NULL CHECK (count >= 0),
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS cost_records (
  id BIGSERIAL PRIMARY KEY,
  treatment_id TEXT NOT NULL REFERENCES treatments(id) ON DELETE CASCADE,
  facility_id TEXT REFERENCES facilities(id) ON DELETE SET NULL,
  city_id TEXT REFERENCES cities(id) ON DELETE SET NULL,
  city TEXT NOT NULL,
  city_tier TEXT NOT NULL,
  hospital_type TEXT NOT NULL,
  room_type TEXT NOT NULL,
  stay_days INTEGER NOT NULL,
  patient_age_band TEXT NOT NULL,
  complication BOOLEAN NOT NULL DEFAULT FALSE,
  total_cost NUMERIC(12, 2) NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_cost_records_treatment_id ON cost_records(treatment_id);
CREATE INDEX IF NOT EXISTS idx_cost_records_city_id ON cost_records(city_id);

-- ----------------------------------------------------------------------------
-- 8. Health Library Conditions, Care Level Assumptions, User Reports & Audit
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS conditions (
  slug TEXT PRIMARY KEY,
  name JSONB NOT NULL,
  category TEXT NOT NULL,
  specialty TEXT NOT NULL,
  common_in_india BOOLEAN NOT NULL DEFAULT FALSE,
  summary JSONB NOT NULL,
  overview JSONB NOT NULL,
  symptoms JSONB NOT NULL,
  causes JSONB NOT NULL,
  treatment_approaches JSONB NOT NULL,
  when_to_see_doctor JSONB NOT NULL,
  red_flags JSONB NOT NULL,
  prevention JSONB NOT NULL,
  support_note JSONB,
  related_slugs TEXT[] NOT NULL DEFAULT '{}',
  treatment_ids TEXT[] NOT NULL DEFAULT '{}',
  content_status TEXT NOT NULL DEFAULT 'ai_drafted',
  last_updated DATE,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_conditions_specialty ON conditions(specialty);
CREATE INDEX IF NOT EXISTS idx_conditions_category ON conditions(category);

CREATE TABLE IF NOT EXISTS care_level_capabilities (
  id BIGSERIAL PRIMARY KEY,
  care_level INTEGER NOT NULL CHECK (care_level BETWEEN 1 AND 4),
  facility_type facility_type_enum NOT NULL,
  service service_type_enum NOT NULL,
  default_available BOOLEAN,
  probability NUMERIC(4, 2) NOT NULL DEFAULT 1.0 CHECK (probability >= 0 AND probability <= 1),
  rationale TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (care_level, facility_type, service)
);

CREATE INDEX IF NOT EXISTS idx_clc_care_level_service ON care_level_capabilities(care_level, service);

CREATE TABLE IF NOT EXISTS data_reports (
  id BIGSERIAL PRIMARY KEY,
  facility_id TEXT REFERENCES facilities(id) ON DELETE SET NULL,
  field TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL DEFAULT 'demo',
  confidence DOUBLE PRECISION NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_data_reports_facility_id ON data_reports(facility_id);
CREATE INDEX IF NOT EXISTS idx_data_reports_status ON data_reports(status);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT 'admin',
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id TEXT NOT NULL,
  changes JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  provenance provenance_type NOT NULL DEFAULT 'derived',
  confidence DOUBLE PRECISION NOT NULL DEFAULT 1.0 CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ DEFAULT now(),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 9. Spatial & Decision Support RPC Functions
-- ----------------------------------------------------------------------------

-- 9A. nearby_facilities
CREATE OR REPLACE FUNCTION nearby_facilities(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_radius_km DOUBLE PRECISION DEFAULT 25,
  p_specialty TEXT DEFAULT NULL,
  p_service service_type_enum DEFAULT NULL,
  p_limit INTEGER DEFAULT 30
)
RETURNS TABLE (
  id TEXT,
  name_display TEXT,
  facility_type facility_type_enum,
  care_level INTEGER,
  city_id TEXT,
  district_id TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  distance_km DOUBLE PRECISION,
  location_approximate BOOLEAN,
  phone TEXT,
  pmjay_empanelled BOOLEAN,
  quality_index NUMERIC,
  quality_confidence DOUBLE PRECISION,
  provenance provenance_type,
  confidence DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH origin AS (
    SELECT ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography AS pt
  )
  SELECT
    f.id,
    f.name_display,
    f.facility_type,
    f.care_level,
    f.city_id,
    f.district_id,
    f.lat,
    f.lng,
    ROUND((ST_Distance(f.geom, origin.pt) / 1000.0)::numeric, 2)::double precision AS distance_km,
    f.location_approximate,
    f.phone,
    pe.empanelled AS pmjay_empanelled,
    qs.quality_index,
    qs.confidence AS quality_confidence,
    f.provenance,
    f.confidence
  FROM facilities f
  CROSS JOIN origin
  LEFT JOIN pmjay_empanelment pe ON pe.facility_id = f.id
  LEFT JOIN quality_scores qs ON qs.facility_id = f.id
  WHERE ST_DWithin(f.geom, origin.pt, p_radius_km * 1000.0)
    AND (
      p_specialty IS NULL
      OR EXISTS (
        SELECT 1 FROM departments d
        WHERE d.facility_id = f.id
          AND LOWER(d.specialty) = LOWER(p_specialty)
      )
    )
    AND (
      p_service IS NULL
      OR EXISTS (
        SELECT 1 FROM facility_services fs
        WHERE fs.facility_id = f.id
          AND fs.service = p_service
          AND fs.available IS TRUE
      )
    )
  ORDER BY distance_km ASC, COALESCE(qs.quality_index, 0) DESC
  LIMIT GREATEST(1, LEAST(p_limit, 200));
$$;

-- 9B. nearest_with_service (matches either service_type_enum name or specialty)
CREATE OR REPLACE FUNCTION nearest_with_service(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_service_or_specialty TEXT
)
RETURNS TABLE (
  id TEXT,
  name_display TEXT,
  facility_type facility_type_enum,
  care_level INTEGER,
  city_id TEXT,
  district_id TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  distance_km DOUBLE PRECISION,
  approx_road_km DOUBLE PRECISION,
  matched_via TEXT,
  pmjay_empanelled BOOLEAN,
  quality_index NUMERIC,
  provenance provenance_type
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH origin AS (
    SELECT ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography AS pt
  )
  SELECT
    f.id,
    f.name_display,
    f.facility_type,
    f.care_level,
    f.city_id,
    f.district_id,
    f.lat,
    f.lng,
    ROUND((ST_Distance(f.geom, origin.pt) / 1000.0)::numeric, 2)::double precision AS distance_km,
    ROUND(((ST_Distance(f.geom, origin.pt) / 1000.0) * 1.3)::numeric, 2)::double precision AS approx_road_km,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM facility_services fs
        WHERE fs.facility_id = f.id
          AND fs.available IS TRUE
          AND LOWER(fs.service::text) = LOWER(p_service_or_specialty)
      ) THEN 'service'
      ELSE 'specialty'
    END AS matched_via,
    pe.empanelled AS pmjay_empanelled,
    qs.quality_index,
    f.provenance
  FROM facilities f
  CROSS JOIN origin
  LEFT JOIN pmjay_empanelment pe ON pe.facility_id = f.id
  LEFT JOIN quality_scores qs ON qs.facility_id = f.id
  WHERE EXISTS (
    SELECT 1 FROM facility_services fs
    WHERE fs.facility_id = f.id
      AND fs.available IS TRUE
      AND LOWER(fs.service::text) = LOWER(p_service_or_specialty)
  )
  OR EXISTS (
    SELECT 1 FROM departments d
    WHERE d.facility_id = f.id
      AND LOWER(d.specialty) = LOWER(p_service_or_specialty)
  )
  ORDER BY ST_Distance(f.geom, origin.pt) ASC
  LIMIT 5;
$$;

-- 9C. specialty_coverage_by_district
CREATE OR REPLACE FUNCTION specialty_coverage_by_district()
RETURNS TABLE (
  district_id TEXT,
  district_name TEXT,
  hq_city_name TEXT,
  facility_count BIGINT,
  medical_college_count BIGINT,
  district_hospital_count BIGINT,
  emergency_24x7_count BIGINT,
  icu_count BIGINT,
  blood_bank_count BIGINT,
  mri_or_ct_count BIGINT,
  avg_quality_index NUMERIC,
  specialties TEXT[]
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    d.id AS district_id,
    d.name AS district_name,
    d.hq_city_name,
    COUNT(DISTINCT f.id) AS facility_count,
    COUNT(DISTINCT f.id) FILTER (WHERE f.facility_type = 'medical_college') AS medical_college_count,
    COUNT(DISTINCT f.id) FILTER (WHERE f.facility_type = 'district_hospital') AS district_hospital_count,
    COUNT(DISTINCT f.id) FILTER (
      WHERE EXISTS (
        SELECT 1 FROM facility_services fs
        WHERE fs.facility_id = f.id AND fs.service = 'emergency_24x7' AND fs.available IS TRUE
      )
    ) AS emergency_24x7_count,
    COUNT(DISTINCT f.id) FILTER (
      WHERE EXISTS (
        SELECT 1 FROM facility_services fs
        WHERE fs.facility_id = f.id AND fs.service = 'icu' AND fs.available IS TRUE
      )
    ) AS icu_count,
    COUNT(DISTINCT f.id) FILTER (
      WHERE EXISTS (
        SELECT 1 FROM facility_services fs
        WHERE fs.facility_id = f.id AND fs.service = 'blood_bank' AND fs.available IS TRUE
      )
    ) AS blood_bank_count,
    COUNT(DISTINCT f.id) FILTER (
      WHERE EXISTS (
        SELECT 1 FROM facility_services fs
        WHERE fs.facility_id = f.id AND fs.service IN ('mri', 'ct') AND fs.available IS TRUE
      )
    ) AS mri_or_ct_count,
    ROUND(AVG(qs.quality_index), 1) AS avg_quality_index,
    COALESCE(
      ARRAY_AGG(DISTINCT dept.specialty) FILTER (WHERE dept.specialty IS NOT NULL),
      ARRAY[]::TEXT[]
    ) AS specialties
  FROM districts d
  LEFT JOIN facilities f ON f.district_id = d.id
  LEFT JOIN quality_scores qs ON qs.facility_id = f.id
  LEFT JOIN departments dept ON dept.facility_id = f.id
  GROUP BY d.id, d.name, d.hq_city_name
  ORDER BY d.name ASC;
$$;

-- 9D. compare_facilities
CREATE OR REPLACE FUNCTION compare_facilities(
  p_ids TEXT[],
  p_procedure_id TEXT DEFAULT NULL,
  p_origin_lat DOUBLE PRECISION DEFAULT NULL,
  p_origin_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS TABLE (
  facility_id TEXT,
  name_display TEXT,
  facility_type facility_type_enum,
  care_level INTEGER,
  city_name TEXT,
  tier_label tier_label_enum,
  district_name TEXT,
  distance_km DOUBLE PRECISION,
  approx_road_km DOUBLE PRECISION,
  pmjay_empanelled BOOLEAN,
  nabh_status TEXT,
  quality_index NUMERIC,
  quality_components JSONB,
  quality_confidence DOUBLE PRECISION,
  demo_rating NUMERIC,
  demo_rating_count INTEGER,
  price_low NUMERIC,
  price_mid NUMERIC,
  price_high NUMERIC,
  hbp_reference NUMERIC,
  price_basis JSONB,
  available_services TEXT[],
  unknown_services TEXT[],
  doctor_count BIGINT,
  provenance provenance_type,
  confidence DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    f.id AS facility_id,
    f.name_display,
    f.facility_type,
    f.care_level,
    c.name AS city_name,
    c.tier_label,
    d.name AS district_name,
    CASE
      WHEN p_origin_lat IS NOT NULL AND p_origin_lng IS NOT NULL THEN
        ROUND((ST_Distance(f.geom, ST_SetSRID(ST_MakePoint(p_origin_lng, p_origin_lat), 4326)::geography) / 1000.0)::numeric, 2)::double precision
      ELSE NULL
    END AS distance_km,
    CASE
      WHEN p_origin_lat IS NOT NULL AND p_origin_lng IS NOT NULL THEN
        ROUND(((ST_Distance(f.geom, ST_SetSRID(ST_MakePoint(p_origin_lng, p_origin_lat), 4326)::geography) / 1000.0) * 1.3)::numeric, 2)::double precision
      ELSE NULL
    END AS approx_road_km,
    pe.empanelled AS pmjay_empanelled,
    acc.status AS nabh_status,
    qs.quality_index,
    qs.components AS quality_components,
    qs.confidence AS quality_confidence,
    pr.rating AS demo_rating,
    pr.count AS demo_rating_count,
    fpp.price_low,
    fpp.price_mid,
    fpp.price_high,
    fpp.hbp_reference,
    fpp.basis AS price_basis,
    COALESCE(
      (SELECT ARRAY_AGG(fs.service::text ORDER BY fs.service::text)
       FROM facility_services fs WHERE fs.facility_id = f.id AND fs.available IS TRUE),
      ARRAY[]::TEXT[]
    ) AS available_services,
    COALESCE(
      (SELECT ARRAY_AGG(fs.service::text ORDER BY fs.service::text)
       FROM facility_services fs WHERE fs.facility_id = f.id AND fs.available IS NULL),
      ARRAY[]::TEXT[]
    ) AS unknown_services,
    (SELECT COUNT(*) FROM doctor_affiliations da WHERE da.facility_id = f.id) AS doctor_count,
    f.provenance,
    f.confidence
  FROM facilities f
  LEFT JOIN cities c ON c.id = f.city_id
  LEFT JOIN districts d ON d.id = f.district_id
  LEFT JOIN pmjay_empanelment pe ON pe.facility_id = f.id
  LEFT JOIN accreditations acc ON acc.facility_id = f.id AND acc.body = 'NABH'
  LEFT JOIN quality_scores qs ON qs.facility_id = f.id
  LEFT JOIN patient_ratings_demo pr ON pr.facility_id = f.id
  LEFT JOIN facility_procedure_prices fpp
    ON fpp.facility_id = f.id
   AND fpp.procedure_id = p_procedure_id
   AND fpp.room_type = 'general'
  WHERE f.id = ANY(p_ids)
  ORDER BY array_position(p_ids, f.id);
$$;
