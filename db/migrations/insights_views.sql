-- ============================================================================
-- SehatSaarthi City Insights Precomputed Materialized Views (Stage E)
-- 5 views:
--   1. city_stats
--   2. city_specialty_coverage
--   3. city_service_distances
--   4. city_price_index
--   5. city_data_completeness
-- Every row carries provenance metadata; NULL remains unknown (never FALSE).
-- ============================================================================

DROP MATERIALIZED VIEW IF EXISTS public.city_data_completeness CASCADE;
DROP MATERIALIZED VIEW IF EXISTS public.city_price_index CASCADE;
DROP MATERIALIZED VIEW IF EXISTS public.city_service_distances CASCADE;
DROP MATERIALIZED VIEW IF EXISTS public.city_specialty_coverage CASCADE;
DROP MATERIALIZED VIEW IF EXISTS public.city_stats CASCADE;

-- Helper immutable slugifier
CREATE OR REPLACE FUNCTION public.sehat_slugify(txt TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(COALESCE(txt, ''), '[^a-zA-Z0-9]+', '-', 'g')));
$$;

-- 1. city_stats
CREATE MATERIALIZED VIEW public.city_stats AS
WITH city_fac AS (
  SELECT
    c.id AS city_id,
    public.sehat_slugify(c.name) AS slug,
    c.name AS city_name,
    c.district_id,
    d.name AS district_name,
    c.tier_label::text AS tier_label,
    c.tier_basis,
    c.is_state_capital,
    c.is_district_hq,
    c.lat,
    c.lng,
    c.geom AS city_geom,
    f.id AS facility_id,
    f.facility_type::text AS facility_type,
    f.care_level,
    f.location_approximate,
    f.provenance::text AS facility_provenance
  FROM public.cities c
  JOIN public.districts d ON d.id = c.district_id
  LEFT JOIN public.facilities f ON (
    f.city_id = c.id
    OR (f.city_id IS NULL AND f.district_id = c.district_id AND c.is_district_hq IS TRUE)
  )
)
SELECT
  cf.city_id,
  cf.slug,
  cf.city_name,
  cf.district_id,
  cf.district_name,
  cf.tier_label,
  cf.tier_basis,
  cf.is_state_capital,
  cf.is_district_hq,
  cf.lat,
  cf.lng,
  COUNT(DISTINCT cf.facility_id)::int AS total_facilities,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'medical_college')::int AS medical_college_count,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'district_hospital')::int AS district_hospital_count,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'chc')::int AS chc_count,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'phc')::int AS phc_count,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'private_multispecialty')::int AS private_multispecialty_count,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'trust_hospital')::int AS trust_hospital_count,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'nursing_home')::int AS nursing_home_count,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'clinic')::int AS clinic_count,
  COUNT(DISTINCT cf.facility_id) FILTER (WHERE cf.facility_type = 'diagnostic_center')::int AS diagnostic_center_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.facility_services fs WHERE fs.facility_id = cf.facility_id AND fs.service = 'emergency_24x7' AND fs.available IS TRUE)
  )::int AS emergency_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.facility_services fs WHERE fs.facility_id = cf.facility_id AND fs.service = 'icu' AND fs.available IS TRUE)
  )::int AS icu_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.facility_services fs WHERE fs.facility_id = cf.facility_id AND fs.service = 'dialysis' AND fs.available IS TRUE)
  )::int AS dialysis_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.facility_services fs WHERE fs.facility_id = cf.facility_id AND fs.service = 'ct' AND fs.available IS TRUE)
  )::int AS ct_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.facility_services fs WHERE fs.facility_id = cf.facility_id AND fs.service = 'mri' AND fs.available IS TRUE)
  )::int AS mri_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.facility_services fs WHERE fs.facility_id = cf.facility_id AND fs.service = 'blood_bank' AND fs.available IS TRUE)
  )::int AS blood_bank_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.facility_services fs WHERE fs.facility_id = cf.facility_id AND fs.service = 'maternity' AND fs.available IS TRUE)
  )::int AS maternity_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.pmjay_empanelment pe WHERE pe.facility_id = cf.facility_id AND pe.empanelled IS TRUE)
  )::int AS pmjay_yes_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE EXISTS (SELECT 1 FROM public.pmjay_empanelment pe WHERE pe.facility_id = cf.facility_id AND pe.empanelled IS FALSE)
  )::int AS pmjay_no_count,
  COUNT(DISTINCT cf.facility_id) FILTER (
    WHERE NOT EXISTS (SELECT 1 FROM public.pmjay_empanelment pe WHERE pe.facility_id = cf.facility_id AND pe.empanelled IS NOT NULL)
  )::int AS pmjay_unknown_count,
  ROUND(AVG(qs.quality_index), 1)::double precision AS avg_quality_index,
  ROUND(AVG(qs.confidence)::numeric, 2)::double precision AS avg_quality_confidence,
  (SELECT COUNT(DISTINCT da.doctor_id)::int
   FROM public.doctor_affiliations da
   WHERE da.facility_id IN (
     SELECT DISTINCT cf2.id FROM public.facilities cf2
     WHERE cf2.city_id = cf.city_id OR (cf2.city_id IS NULL AND cf2.district_id = cf.district_id AND cf.is_district_hq IS TRUE)
   )) AS total_doctors,
  'derived'::text AS provenance
FROM city_fac cf
LEFT JOIN public.quality_scores qs ON qs.facility_id = cf.facility_id
GROUP BY
  cf.city_id, cf.slug, cf.city_name, cf.district_id, cf.district_name,
  cf.tier_label, cf.tier_basis, cf.is_state_capital, cf.is_district_hq,
  cf.lat, cf.lng;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_city_stats_id ON public.city_stats(city_id);

-- 2. city_specialty_coverage
CREATE MATERIALIZED VIEW public.city_specialty_coverage AS
WITH city_fac AS (
  SELECT
    c.id AS city_id,
    public.sehat_slugify(c.name) AS slug,
    c.name AS city_name,
    f.id AS facility_id
  FROM public.cities c
  JOIN public.facilities f ON (
    f.city_id = c.id
    OR (f.city_id IS NULL AND f.district_id = c.district_id AND c.is_district_hq IS TRUE)
  )
)
SELECT
  cf.city_id,
  cf.slug,
  cf.city_name,
  dep.specialty,
  COUNT(DISTINCT cf.facility_id)::int AS facility_count,
  COUNT(DISTINCT d.id)::int AS doctor_count,
  'modeled'::text AS provenance
FROM city_fac cf
JOIN public.departments dep ON dep.facility_id = cf.facility_id
LEFT JOIN public.doctor_affiliations da ON da.facility_id = cf.facility_id
LEFT JOIN public.doctors d ON d.id = da.doctor_id AND d.specialty = dep.specialty
GROUP BY cf.city_id, cf.slug, cf.city_name, dep.specialty;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_city_spec_pk ON public.city_specialty_coverage(city_id, specialty);

-- 3. city_service_distances
CREATE MATERIALIZED VIEW public.city_service_distances AS
SELECT
  c.id AS city_id,
  public.sehat_slugify(c.name) AS slug,
  c.name AS city_name,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f WHERE f.facility_type = 'medical_college' ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_medical_college_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f WHERE f.facility_type = 'district_hospital' ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_district_hospital_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f JOIN public.facility_services fs ON fs.facility_id = f.id AND fs.service = 'emergency_24x7' AND fs.available IS TRUE
   ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_emergency_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f JOIN public.facility_services fs ON fs.facility_id = f.id AND fs.service = 'icu' AND fs.available IS TRUE
   ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_icu_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f JOIN public.facility_services fs ON fs.facility_id = f.id AND fs.service = 'dialysis' AND fs.available IS TRUE
   ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_dialysis_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f JOIN public.facility_services fs ON fs.facility_id = f.id AND fs.service = 'ct' AND fs.available IS TRUE
   ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_ct_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f JOIN public.facility_services fs ON fs.facility_id = f.id AND fs.service = 'mri' AND fs.available IS TRUE
   ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_mri_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f JOIN public.facility_services fs ON fs.facility_id = f.id AND fs.service = 'blood_bank' AND fs.available IS TRUE
   ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_blood_bank_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f JOIN public.facility_services fs ON fs.facility_id = f.id AND fs.service = 'maternity' AND fs.available IS TRUE
   ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_maternity_km,
  (SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
   FROM public.facilities f JOIN public.facility_services fs ON fs.facility_id = f.id AND fs.service = 'cath_lab' AND fs.available IS TRUE
   ORDER BY f.geom <-> c.geom LIMIT 1) AS nearest_cath_lab_km,
  'derived'::text AS provenance
FROM public.cities c;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_city_dist_id ON public.city_service_distances(city_id);

-- 4. city_price_index (key tracked procedures per city vs HBP tier reference)
CREATE MATERIALIZED VIEW public.city_price_index AS
WITH scoped_fac AS (
  SELECT
    c.id AS city_id,
    public.sehat_slugify(c.name) AS slug,
    c.name AS city_name,
    c.tier_label::text AS tier_label,
    f.id AS facility_id
  FROM public.cities c
  JOIN public.facilities f ON (
    f.city_id = c.id
    OR (f.city_id IS NULL AND f.district_id = c.district_id AND c.is_district_hq IS TRUE)
  )
)
SELECT
  sf.city_id,
  sf.slug,
  sf.city_name,
  sf.tier_label,
  t.id AS procedure_id,
  t.name AS procedure_name,
  t.specialty,
  ROUND(AVG(fpp.hbp_reference))::int AS hbp_reference,
  ROUND(AVG(fpp.price_low))::int AS modeled_low,
  ROUND(AVG(fpp.price_mid))::int AS modeled_mid,
  ROUND(AVG(fpp.price_high))::int AS modeled_high,
  COUNT(DISTINCT sf.facility_id)::int AS facility_sample_count,
  'modeled'::text AS provenance
FROM scoped_fac sf
JOIN public.facility_procedure_prices fpp ON fpp.facility_id = sf.facility_id AND fpp.room_type = 'general'
JOIN public.treatments t ON t.id = fpp.procedure_id
WHERE t.id IN ('trt-01','trt-02','trt-04','trt-05','trt-06','trt-07','trt-08','trt-09','trt-10','trt-14','trt-16','trt-19')
GROUP BY sf.city_id, sf.slug, sf.city_name, sf.tier_label, t.id, t.name, t.specialty;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_city_price_pk ON public.city_price_index(city_id, procedure_id);

-- 5. city_data_completeness
CREATE MATERIALIZED VIEW public.city_data_completeness AS
WITH city_fac AS (
  SELECT
    c.id AS city_id,
    public.sehat_slugify(c.name) AS slug,
    c.name AS city_name,
    c.tier_label::text AS tier_label,
    c.tier_basis,
    f.id AS facility_id,
    f.provenance::text AS fac_prov,
    f.location_approximate
  FROM public.cities c
  LEFT JOIN public.facilities f ON (
    f.city_id = c.id
    OR (f.city_id IS NULL AND f.district_id = c.district_id AND c.is_district_hq IS TRUE)
  )
)
SELECT
  city_id,
  slug,
  city_name,
  tier_label,
  tier_basis,
  COUNT(DISTINCT facility_id)::int AS total_facilities,
  COUNT(DISTINCT facility_id) FILTER (WHERE fac_prov = 'osm')::int AS osm_count,
  COUNT(DISTINCT facility_id) FILTER (WHERE fac_prov = 'derived')::int AS derived_count,
  COUNT(DISTINCT facility_id) FILTER (WHERE location_approximate IS TRUE)::int AS approximate_location_count,
  CASE
    WHEN COUNT(DISTINCT facility_id) = 0 THEN 100.0
    ELSE ROUND((COUNT(DISTINCT facility_id) FILTER (WHERE location_approximate IS TRUE)::numeric * 100.0 / COUNT(DISTINCT facility_id)), 1)::double precision
  END AS approximate_share_pct,
  CASE
    WHEN COUNT(DISTINCT facility_id) >= 40 AND (COUNT(DISTINCT facility_id) FILTER (WHERE location_approximate IS TRUE)::numeric / GREATEST(1, COUNT(DISTINCT facility_id))) <= 0.15 THEN 'high'
    WHEN COUNT(DISTINCT facility_id) >= 12 THEN 'moderate'
    ELSE 'low'
  END AS completeness_level,
  (COUNT(DISTINCT facility_id) < 12 OR (COUNT(DISTINCT facility_id) FILTER (WHERE location_approximate IS TRUE)::numeric / GREATEST(1, COUNT(DISTINCT facility_id))) > 0.35) AS limited_map_data,
  'derived'::text AS provenance
FROM city_fac
GROUP BY city_id, slug, city_name, tier_label, tier_basis;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_city_comp_id ON public.city_data_completeness(city_id);

-- Refresh helper & public read grants
CREATE OR REPLACE FUNCTION public.refresh_insights_views()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW public.city_stats;
  REFRESH MATERIALIZED VIEW public.city_specialty_coverage;
  REFRESH MATERIALIZED VIEW public.city_service_distances;
  REFRESH MATERIALIZED VIEW public.city_price_index;
  REFRESH MATERIALIZED VIEW public.city_data_completeness;
END;
$$;

GRANT SELECT ON public.city_stats TO anon, authenticated;
GRANT SELECT ON public.city_specialty_coverage TO anon, authenticated;
GRANT SELECT ON public.city_service_distances TO anon, authenticated;
GRANT SELECT ON public.city_price_index TO anon, authenticated;
GRANT SELECT ON public.city_data_completeness TO anon, authenticated;
