-- ============================================================================
-- SehatSaarthi Data Trust Layer — Stage A Row-Level Security & Grants
-- Public read on reference/public tables; ZERO public write everywhere.
-- All mutations execute exclusively server-side via SUPABASE_SERVICE_ROLE_KEY.
-- ============================================================================

-- 1. Enable RLS across all tables
ALTER TABLE sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE states ENABLE ROW LEVEL SECURITY;
ALTER TABLE districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE facility_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_affiliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE accreditations ENABLE ROW LEVEL SECURITY;
ALTER TABLE pmjay_empanelment ENABLE ROW LEVEL SECURITY;
ALTER TABLE hbp_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE treatments ENABLE ROW LEVEL SECURITY;
ALTER TABLE treatment_hbp_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_assumptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE facility_procedure_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_ratings_demo ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE conditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE care_level_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;

-- 2. Revoke all direct write privileges from public roles
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- 3. Public read policies on reference/public tables (idempotent drop+create)
DO $$
DECLARE
  tbl TEXT;
  public_tables TEXT[] := ARRAY[
    'sources',
    'states',
    'districts',
    'cities',
    'facilities',
    'facility_services',
    'departments',
    'doctors',
    'doctor_affiliations',
    'accreditations',
    'pmjay_empanelment',
    'hbp_rates',
    'treatments',
    'treatment_hbp_map',
    'pricing_assumptions',
    'facility_procedure_prices',
    'price_history',
    'quality_scores',
    'patient_ratings_demo',
    'cost_records',
    'conditions',
    'care_level_capabilities'
  ];
BEGIN
  FOREACH tbl IN ARRAY public_tables LOOP
    EXECUTE format('GRANT SELECT ON TABLE %I TO anon, authenticated;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS public_read_%s ON %I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY public_read_%s ON %I FOR SELECT TO anon, authenticated USING (true);',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- 4. Lock down operational/admin tables (no anon/authenticated SELECT or INSERT/UPDATE/DELETE)
REVOKE ALL ON TABLE data_reports FROM anon, authenticated;
REVOKE ALL ON TABLE admin_audit_log FROM anon, authenticated;
DROP POLICY IF EXISTS public_read_data_reports ON data_reports;
DROP POLICY IF EXISTS public_read_admin_audit_log ON admin_audit_log;

-- 5. Allow anon & authenticated callers to execute read-only spatial/decision RPCs
GRANT EXECUTE ON FUNCTION nearby_facilities(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, service_type_enum, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION nearest_with_service(DOUBLE PRECISION, DOUBLE PRECISION, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION specialty_coverage_by_district() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION compare_facilities(TEXT[], TEXT, DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated;
