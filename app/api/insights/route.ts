import { NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import {
  loadCityInsightsDirectory,
  loadInsightsSnapshot,
} from "@/lib/insightsServer";

/**
 * Unified City & District Insights API:
 * Returns precomputed City Insights views (cityStats, specialtyCoverage,
 * serviceDistances, priceIndex, completeness) plus legacy district coverage
 * and tierComparison aggregates. Uses PostgreSQL first with offline JSON fallback.
 */
export async function GET() {
  const dir = await loadCityInsightsDirectory();

  // Compute tierComparison directly from cityStats + priceIndex so it works in BOTH postgres & snapshot modes
  const bucketDefs = [
    {
      key: "bhopal",
      bucket: "Bhopal (Capital · Tier Y)",
      match: (tier: string, isCap: boolean) => isCap,
    },
    {
      key: "tier_y",
      bucket: "Other Tier Y Cities (Indore, Gwalior, Jabalpur)",
      match: (tier: string, isCap: boolean) => tier === "Y" && !isCap,
    },
    {
      key: "tier_z",
      bucket: "Tier Z Towns & District HQs",
      match: (tier: string, isCap: boolean) => tier !== "Y" && !isCap,
    },
  ];

  const tierComparison = bucketDefs
    .map((b) => {
      const cities = dir.cityStats.filter((c) => b.match(c.tier_label, c.is_state_capital));
      const facSum = cities.reduce((s, c) => s + c.total_facilities, 0);
      const qVals = cities
        .map((c) => c.avg_quality_index)
        .filter((v): v is number => v !== null && !Number.isNaN(v));
      const avgQ =
        qVals.length > 0
          ? Math.round((qVals.reduce((s, v) => s + v, 0) / qVals.length) * 10) / 10
          : 0;

      const cityIds = new Set(cities.map((c) => c.city_id));
      const prices = dir.priceIndex.filter((p) => cityIds.has(p.city_id));
      const avgMid =
        prices.length > 0
          ? Math.round(prices.reduce((s, p) => s + p.modeled_mid, 0) / prices.length)
          : 0;
      const avgHbp =
        prices.length > 0
          ? Math.round(prices.reduce((s, p) => s + p.hbp_reference, 0) / prices.length)
          : 0;

      return {
        bucket: b.bucket,
        cities: cities.length,
        facilities: facSum,
        avgQualityIndex: avgQ,
        avgModeledMid: avgMid,
        avgHbpRef: avgHbp,
      };
    })
    .filter((t) => t.cities > 0);

  // District coverage matrix (live query if DB up, else snapshot.districts)
  let districts: Record<string, unknown>[] = [];
  if (dir.mode === "postgres") {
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

    if (distRes.ok) {
      const keySpecialties = [
        "Cardiology",
        "Neurology",
        "Nephrology",
        "Orthopedics",
        "Gynecology & Obstetrics",
        "Pediatrics",
        "Ophthalmology",
      ];
      const cityByDistrict = new Map(
        dir.cityStats
          .filter((c) => c.is_district_hq)
          .map((c) => [c.district_id, c])
      );
      const distMap = new Map(
        dir.serviceDistances.map((d) => [d.city_id, d])
      );

      districts = distRes.rows.map((d) => {
        const hq = cityByDistrict.get(d.district_id);
        const gap = hq ? distMap.get(hq.city_id) : undefined;
        const specsSet = new Set(d.specialties ?? []);
        return {
          district_id: d.district_id,
          district_name: d.district_name,
          hq_city_name: d.hq_city_name,
          lat: hq?.lat ?? 23.25,
          lng: hq?.lng ?? 77.41,
          facility_count: Number(d.facility_count),
          medical_college_count: Number(d.medical_college_count),
          district_hospital_count: Number(d.district_hospital_count),
          emergency_24x7_count: Number(d.emergency_24x7_count),
          icu_count: Number(d.icu_count),
          blood_bank_count: Number(d.blood_bank_count),
          mri_or_ct_count: Number(d.mri_or_ct_count),
          avg_quality_index: d.avg_quality_index ? Number(d.avg_quality_index) : 0,
          specialties_count: (d.specialties ?? []).length,
          missing_specialties: keySpecialties.filter((s) => !specsSet.has(s)),
          nearest_medical_college_km: gap?.nearest_medical_college_km ?? null,
          nearest_mri_km: gap?.nearest_mri_km ?? null,
          nearest_cath_lab_km: gap?.nearest_cath_lab_km ?? null,
        };
      });
    }
  } else {
    const snap = loadInsightsSnapshot();
    districts = snap.districts ?? [];
  }

  return NextResponse.json(
    {
      mode: dir.mode === "postgres" ? "live" : "snapshot",
      exportedAt: dir.exportedAt,
      cityStats: dir.cityStats,
      specialtyCoverage: dir.specialtyCoverage,
      serviceDistances: dir.serviceDistances,
      priceIndex: dir.priceIndex,
      completeness: dir.completeness,
      tierComparison,
      districts,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=180, stale-while-revalidate=600",
      },
    }
  );
}
