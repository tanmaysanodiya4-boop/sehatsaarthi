import { NextResponse } from "next/server";
import { getAllHospitals } from "@/lib/data";
import { queryDb } from "@/lib/db";

/**
 * D4 "Where Care Is Missing" analytics endpoint:
 * Combines PostGIS RPC `specialty_coverage_by_district()`, nearest tertiary/MRI
 * distance per district HQ, and Bhopal vs Tier Y vs Tier Z comparison benchmarks.
 */
export async function GET() {
  const distRes = await queryDb<{
    district_id: string;
    district_name: string;
    hq_city_name: string;
    facility_count: string;
    medical_college_count: string;
    district_hospital_count: string;
    emergency_24x7_count: string;
    icu_count: string;
    blood_bank_count: string;
    mri_or_ct_count: string;
    avg_quality_index: string | null;
    specialties: string[];
  }>("SELECT * FROM specialty_coverage_by_district();");

  if (!distRes.ok) {
    const offline = getAllHospitals();
    return NextResponse.json({
      mode: "offline",
      tierComparison: [
        {
          bucket: "Bhopal (Capital · Tier Y)",
          cities: 1,
          facilities: offline.filter((h) => h.city === "Bhopal").length,
          avgQualityIndex: 62,
          avgModeledMid: 42000,
          avgHbpRef: 33000,
        },
        {
          bucket: "Indore & Jabalpur (Tier Y)",
          cities: 2,
          facilities: offline.filter((h) => h.city !== "Bhopal").length,
          avgQualityIndex: 59,
          avgModeledMid: 44000,
          avgHbpRef: 33000,
        },
      ],
      districts: [],
    });
  }

  const [hqCoordsRes, nearestGapsRes, tierAggRes] = await Promise.all([
    queryDb<{
      district_id: string;
      lat: number;
      lng: number;
    }>(
      "SELECT district_id, lat, lng FROM cities WHERE is_district_hq IS TRUE;"
    ),
    queryDb<{
      district_id: string;
      nearest_medical_college_km: number | null;
      nearest_mri_km: number | null;
      nearest_cath_lab_km: number | null;
    }>(`
      SELECT
        c.district_id,
        (
          SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
          FROM facilities f
          WHERE f.facility_type = 'medical_college'
          ORDER BY f.geom <-> c.geom
          LIMIT 1
        ) AS nearest_medical_college_km,
        (
          SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
          FROM facilities f
          JOIN facility_services fs ON fs.facility_id = f.id AND fs.service = 'mri' AND fs.available IS TRUE
          ORDER BY f.geom <-> c.geom
          LIMIT 1
        ) AS nearest_mri_km,
        (
          SELECT ROUND((ST_Distance(f.geom, c.geom) / 1000.0)::numeric, 1)::double precision
          FROM facilities f
          JOIN facility_services fs ON fs.facility_id = f.id AND fs.service = 'cath_lab' AND fs.available IS TRUE
          ORDER BY f.geom <-> c.geom
          LIMIT 1
        ) AS nearest_cath_lab_km
      FROM cities c
      WHERE c.is_district_hq IS TRUE;
    `),
    queryDb<{
      bucket: string;
      cities: string;
      facilities: string;
      avg_quality_index: string | null;
      avg_modeled_mid: string | null;
      avg_hbp_ref: string | null;
    }>(`
      WITH scoped_fac AS (
        SELECT
          f.id,
          CASE
            WHEN c.is_state_capital THEN 'Bhopal (Capital · Tier Y)'
            WHEN c.tier_label = 'Y' THEN 'Other Tier Y Cities (Indore, Gwalior, Jabalpur)'
            ELSE 'Tier Z Towns & District HQs'
          END AS bucket,
          c.id AS city_id
        FROM facilities f
        JOIN cities c ON c.id = f.city_id
      )
      SELECT
        sf.bucket,
        COUNT(DISTINCT sf.city_id)::text AS cities,
        COUNT(DISTINCT sf.id)::text AS facilities,
        ROUND(AVG(qs.quality_index), 1)::text AS avg_quality_index,
        ROUND(AVG(fpp.price_mid))::text AS avg_modeled_mid,
        ROUND(AVG(fpp.hbp_reference))::text AS avg_hbp_ref
      FROM scoped_fac sf
      LEFT JOIN quality_scores qs ON qs.facility_id = sf.id
      LEFT JOIN facility_procedure_prices fpp ON fpp.facility_id = sf.id AND fpp.room_type = 'general'
      GROUP BY sf.bucket
      ORDER BY sf.bucket ASC;
    `),
  ]);

  const coordsMap = new Map(
    (hqCoordsRes.ok ? hqCoordsRes.rows : []).map((r) => [r.district_id, r])
  );
  const gapsMap = new Map(
    (nearestGapsRes.ok ? nearestGapsRes.rows : []).map((r) => [r.district_id, r])
  );

  const keySpecialties = [
    "Cardiology",
    "Neurology",
    "Nephrology",
    "Orthopedics",
    "Gynecology & Obstetrics",
    "Pediatrics",
    "Ophthalmology",
  ];

  const districts = distRes.rows.map((d) => {
    const coords = coordsMap.get(d.district_id);
    const gap = gapsMap.get(d.district_id);
    const specsSet = new Set(d.specialties ?? []);
    const missingSpecialties = keySpecialties.filter((s) => !specsSet.has(s));

    return {
      district_id: d.district_id,
      district_name: d.district_name,
      hq_city_name: d.hq_city_name,
      lat: coords?.lat ?? 23.25,
      lng: coords?.lng ?? 77.41,
      facility_count: Number(d.facility_count),
      medical_college_count: Number(d.medical_college_count),
      district_hospital_count: Number(d.district_hospital_count),
      emergency_24x7_count: Number(d.emergency_24x7_count),
      icu_count: Number(d.icu_count),
      blood_bank_count: Number(d.blood_bank_count),
      mri_or_ct_count: Number(d.mri_or_ct_count),
      avg_quality_index: d.avg_quality_index ? Number(d.avg_quality_index) : 0,
      specialties_count: (d.specialties ?? []).length,
      missing_specialties: missingSpecialties,
      nearest_medical_college_km: gap?.nearest_medical_college_km ?? null,
      nearest_mri_km: gap?.nearest_mri_km ?? null,
      nearest_cath_lab_km: gap?.nearest_cath_lab_km ?? null,
    };
  });

  const tierComparison = (tierAggRes.ok ? tierAggRes.rows : []).map((t) => ({
    bucket: t.bucket,
    cities: Number(t.cities),
    facilities: Number(t.facilities),
    avgQualityIndex: t.avg_quality_index ? Number(t.avg_quality_index) : 0,
    avgModeledMid: t.avg_modeled_mid ? Number(t.avg_modeled_mid) : 0,
    avgHbpRef: t.avg_hbp_ref ? Number(t.avg_hbp_ref) : 0,
  }));

  return NextResponse.json(
    {
      mode: "live",
      districts,
      tierComparison,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=180, stale-while-revalidate=600",
      },
    }
  );
}
