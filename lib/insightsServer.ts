/**
 * Server-side data loader for City Insights (/insights and /insights/city/[slug]).
 * Queries precomputed Postgres materialized views first, with seamless offline
 * fallback to /data/insights_snapshot.json and /lib/data.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { queryDb } from "@/lib/db";
import { getAllHospitals } from "@/lib/data";
import {
  type CityCompletenessRow,
  type CityPriceIndexRow,
  type CityServiceDistanceRow,
  type CitySpecialtyRow,
  type CityStatsRow,
  type InsightsSnapshot,
  findSimilarCities,
} from "@/lib/insights";

let cachedSnapshot: InsightsSnapshot | null = null;

export function loadInsightsSnapshot(): InsightsSnapshot {
  if (cachedSnapshot) return cachedSnapshot;
  const p = path.join(process.cwd(), "data", "insights_snapshot.json");
  if (fs.existsSync(p)) {
    const raw = fs.readFileSync(p, "utf8");
    const parsed = JSON.parse(raw) as InsightsSnapshot;
    cachedSnapshot = parsed;
    return parsed;
  }
  // Minimal emergency fallback synthesized from seeded hospitals.json if snapshot file absent
  const hospitals = getAllHospitals();
  const cityNames = Array.from(new Set(hospitals.map((h) => h.city)));
  const fallbackStats: CityStatsRow[] = cityNames.map((name, idx) => {
    const list = hospitals.filter((h) => h.city === name);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return {
      city_id: `fallback-${slug}`,
      slug,
      city_name: name,
      district_id: `dist-${slug}`,
      district_name: name,
      tier_label: "Y",
      tier_basis: "Fallback estimate from offline seeded hospital catalog",
      is_state_capital: name === "Bhopal",
      is_district_hq: true,
      lat: list[0]?.lat ?? 23.2599 + idx * 0.1,
      lng: list[0]?.lng ?? 77.4126,
      total_facilities: list.length,
      medical_college_count: 1,
      district_hospital_count: list.filter((h) => h.type === "government").length,
      chc_count: 0,
      phc_count: 0,
      private_multispecialty_count: list.filter((h) => h.type === "private").length,
      trust_hospital_count: list.filter((h) => h.type === "trust").length,
      nursing_home_count: 0,
      clinic_count: 0,
      diagnostic_center_count: 0,
      emergency_count: list.filter((h) => h.hasEmergency).length,
      icu_count: list.filter((h) => h.facilities.some((f) => /icu/i.test(f))).length,
      dialysis_count: list.filter((h) => h.facilities.some((f) => /dialysis/i.test(f))).length,
      ct_count: 0,
      mri_count: list.filter((h) => h.facilities.some((f) => /mri/i.test(f))).length,
      blood_bank_count: list.filter((h) => h.facilities.some((f) => /blood/i.test(f))).length,
      maternity_count: list.filter((h) => h.specialties.some((s) => /gyn/i.test(s))).length,
      pmjay_yes_count: list.filter((h) => h.pmjayEmpanelled === true).length,
      pmjay_no_count: 0,
      pmjay_unknown_count: list.filter((h) => h.pmjayEmpanelled !== true).length,
      avg_quality_index: 60,
      avg_quality_confidence: 0.5,
      total_doctors: list.length * 2,
      provenance: "derived",
    };
  });
  return {
    exportedAt: new Date().toISOString(),
    sourceNote: "Minimal offline fallback from /data/hospitals.json",
    counts: { city_stats: fallbackStats.length },
    city_stats: fallbackStats,
    city_specialty_coverage: [],
    city_service_distances: [],
    city_price_index: [],
    city_data_completeness: [],
    districts: [],
  };
}

export interface CityInsightsDirectory {
  mode: "postgres" | "snapshot";
  exportedAt: string | null;
  cityStats: CityStatsRow[];
  specialtyCoverage: CitySpecialtyRow[];
  serviceDistances: CityServiceDistanceRow[];
  priceIndex: CityPriceIndexRow[];
  completeness: CityCompletenessRow[];
}

export async function loadCityInsightsDirectory(): Promise<CityInsightsDirectory> {
  const [statsRes, specRes, distRes, priceRes, compRes] = await Promise.all([
    queryDb<CityStatsRow>(
      "SELECT * FROM public.city_stats ORDER BY total_facilities DESC, city_name ASC"
    ),
    queryDb<CitySpecialtyRow>(
      "SELECT * FROM public.city_specialty_coverage ORDER BY city_name ASC, facility_count DESC"
    ),
    queryDb<CityServiceDistanceRow>(
      "SELECT * FROM public.city_service_distances ORDER BY city_name ASC"
    ),
    queryDb<CityPriceIndexRow>(
      "SELECT * FROM public.city_price_index ORDER BY city_name ASC, procedure_name ASC"
    ),
    queryDb<CityCompletenessRow>(
      "SELECT * FROM public.city_data_completeness ORDER BY total_facilities DESC, city_name ASC"
    ),
  ]);

  if (
    statsRes.ok &&
    statsRes.rows.length > 0 &&
    distRes.ok &&
    compRes.ok
  ) {
    return {
      mode: "postgres",
      exportedAt: null,
      cityStats: statsRes.rows,
      specialtyCoverage: specRes.ok ? specRes.rows : [],
      serviceDistances: distRes.rows,
      priceIndex: priceRes.ok ? priceRes.rows : [],
      completeness: compRes.rows,
    };
  }

  const snap = loadInsightsSnapshot();
  return {
    mode: "snapshot",
    exportedAt: snap.exportedAt ?? null,
    cityStats: snap.city_stats,
    specialtyCoverage: snap.city_specialty_coverage,
    serviceDistances: snap.city_service_distances,
    priceIndex: snap.city_price_index,
    completeness: snap.city_data_completeness,
  };
}

export interface CityDeepFacilityRow {
  id: string;
  name: string;
  facility_type: string;
  care_level: number;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
  location_approximate: boolean;
  provenance: string;
  confidence: number;
  pmjay_empanelled: boolean | null;
  nabh_level: string | null;
  quality_index: number | null;
  services: string[];
}

export interface CityDeepDoctorRow {
  id: string;
  display_name: string;
  specialty: string;
  qualification: string | null;
  experience_years: number | null;
  languages: string[] | null;
  consultation_fee: number | null;
  facility_name: string;
  provenance: string;
}

export interface CityCareGapItem {
  serviceKey: string;
  labelEn: string;
  labelHi: string;
  distanceKm: number | null;
  isMissingLocally: boolean;
  nearestAlternativeCity: string | null;
  approxRoundTripTravelInr: number | null;
}

export interface CityDeepReportPayload {
  mode: "postgres" | "snapshot";
  city: CityStatsRow;
  distances: CityServiceDistanceRow | null;
  completeness: CityCompletenessRow | null;
  specialties: CitySpecialtyRow[];
  prices: CityPriceIndexRow[];
  facilities: CityDeepFacilityRow[];
  doctors: CityDeepDoctorRow[];
  careGaps: CityCareGapItem[];
  similarCities: CityStatsRow[];
  provenanceBreakdown: Array<{ provenance: string; count: number }>;
}

export async function loadCityDeepReport(
  slug: string
): Promise<CityDeepReportPayload | null> {
  const dir = await loadCityInsightsDirectory();
  const normalized = slug.trim().toLowerCase();
  const city = dir.cityStats.find(
    (c) => c.slug === normalized || c.city_id.toLowerCase() === normalized
  );
  if (!city) return null;

  const distances =
    dir.serviceDistances.find((d) => d.city_id === city.city_id) ?? null;
  const completeness =
    dir.completeness.find((d) => d.city_id === city.city_id) ?? null;
  const specialties = dir.specialtyCoverage.filter(
    (s) => s.city_id === city.city_id
  );
  const prices = dir.priceIndex.filter((p) => p.city_id === city.city_id);

  let facilities: CityDeepFacilityRow[] = [];
  let doctors: CityDeepDoctorRow[] = [];

  if (dir.mode === "postgres") {
    const [facRes, docRes] = await Promise.all([
      queryDb<{
        id: string;
        name: string;
        facility_type: string;
        care_level: number;
        lat: number;
        lng: number;
        address: string | null;
        phone: string | null;
        location_approximate: boolean;
        provenance: string;
        confidence: number;
        pmjay_empanelled: boolean | null;
        nabh_level: string | null;
        quality_index: number | null;
        services: string[] | null;
      }>(
        `
        SELECT
          f.id,
          COALESCE(f.name_display, f.name) AS name,
          f.facility_type::text AS facility_type,
          f.care_level,
          ST_Y(f.geom::geometry)::double precision AS lat,
          ST_X(f.geom::geometry)::double precision AS lng,
          f.address,
          f.phone,
          f.location_approximate,
          f.provenance::text AS provenance,
          f.confidence,
          (SELECT pe.empanelled FROM public.pmjay_empanelment pe WHERE pe.facility_id = f.id LIMIT 1) AS pmjay_empanelled,
          (SELECT a.level FROM public.accreditations a WHERE a.facility_id = f.id AND a.status = 'verified' LIMIT 1) AS nabh_level,
          qs.quality_index::double precision AS quality_index,
          ARRAY(
            SELECT fs.service::text FROM public.facility_services fs
            WHERE fs.facility_id = f.id AND fs.available IS TRUE
          ) AS services
        FROM public.facilities f
        LEFT JOIN public.quality_scores qs ON qs.facility_id = f.id
        WHERE f.city_id = $1 OR (f.city_id IS NULL AND f.district_id = $2 AND $3 IS TRUE)
        ORDER BY qs.quality_index DESC NULLS LAST, f.care_level DESC, f.name ASC
        LIMIT 250;
      `,
        [city.city_id, city.district_id, city.is_district_hq]
      ),
      queryDb<CityDeepDoctorRow>(
        `
        SELECT DISTINCT ON (d.id)
          d.id,
          d.display_name,
          d.specialty,
          d.qualification,
          d.experience_years,
          d.languages,
          d.consultation_fee,
          COALESCE(f.name_display, f.name) AS facility_name,
          d.provenance::text AS provenance
        FROM public.doctors d
        JOIN public.doctor_affiliations da ON da.doctor_id = d.id
        JOIN public.facilities f ON f.id = da.facility_id
        WHERE f.city_id = $1 OR (f.city_id IS NULL AND f.district_id = $2 AND $3 IS TRUE)
        ORDER BY d.id, d.specialty ASC
        LIMIT 120;
      `,
        [city.city_id, city.district_id, city.is_district_hq]
      ),
    ]);

    if (facRes.ok) {
      facilities = facRes.rows.map((r) => ({
        ...r,
        services: Array.isArray(r.services) ? r.services : [],
      }));
    }
    if (docRes.ok) {
      doctors = docRes.rows;
    }
  }

  // Fallback facility synthesis from seeded JSON if DB returned 0 (e.g. offline mode for Bhopal/Indore/Jabalpur)
  if (facilities.length === 0) {
    const local = getAllHospitals().filter(
      (h) => h.city.toLowerCase() === city.city_name.toLowerCase()
    );
    facilities = local.map((h) => ({
      id: h.id,
      name: h.name,
      facility_type:
        h.type === "government"
          ? "district_hospital"
          : h.type === "trust"
          ? "trust_hospital"
          : "private_multispecialty",
      care_level: 3,
      lat: h.lat,
      lng: h.lng,
      address: `${h.city}, Madhya Pradesh`,
      phone: h.phone,
      location_approximate: false,
      provenance: "demo",
      confidence: 0.5,
      pmjay_empanelled: typeof h.pmjayEmpanelled === "boolean" ? h.pmjayEmpanelled : null,
      nabh_level: null,
      quality_index: Math.round(h.rating * 18),
      services: h.facilities,
    }));
  }

  // Provenance breakdown
  const provMap = new Map<string, number>();
  for (const f of facilities) {
    provMap.set(f.provenance, (provMap.get(f.provenance) ?? 0) + 1);
  }
  const provenanceBreakdown = Array.from(provMap.entries()).map(
    ([provenance, count]) => ({ provenance, count })
  );

  // Care gaps with conservative round-trip Asli Kharcha travel cost estimate (INR ~12/km one-way = 24/km round-trip bus/auto/train blend for outer travel, ₹0 if <= 10km inside town)
  const gapSpecs: Array<{
    key: string;
    en: string;
    hi: string;
    dist: number | null;
    localCount: number;
  }> = [
    {
      key: "medical_college",
      en: "Medical College (Tertiary Care)",
      hi: "मेडिकल कॉलेज (तृतीयक देखभाल)",
      dist: distances?.nearest_medical_college_km ?? null,
      localCount: city.medical_college_count,
    },
    {
      key: "cath_lab",
      en: "Cardiac Cath Lab",
      hi: "हृदय कैथ लैब",
      dist: distances?.nearest_cath_lab_km ?? null,
      localCount:
        distances?.nearest_cath_lab_km !== null &&
        (distances?.nearest_cath_lab_km ?? 999) <= 15
          ? 1
          : 0,
    },
    {
      key: "mri",
      en: "MRI Diagnostics",
      hi: "एमआरआई (MRI) जांच",
      dist: distances?.nearest_mri_km ?? null,
      localCount: city.mri_count,
    },
    {
      key: "ct",
      en: "CT Scan",
      hi: "सीटी (CT) स्कैन",
      dist: distances?.nearest_ct_km ?? null,
      localCount: city.ct_count,
    },
    {
      key: "dialysis",
      en: "Dialysis Unit",
      hi: "डायलिसिस यूनिट",
      dist: distances?.nearest_dialysis_km ?? null,
      localCount: city.dialysis_count,
    },
    {
      key: "blood_bank",
      en: "Blood Bank",
      hi: "ब्लड बैंक",
      dist: distances?.nearest_blood_bank_km ?? null,
      localCount: city.blood_bank_count,
    },
    {
      key: "icu",
      en: "Intensive Care Unit (ICU)",
      hi: "आईसीयू (ICU)",
      dist: distances?.nearest_icu_km ?? null,
      localCount: city.icu_count,
    },
  ];

  // Nearest major tertiary hub among snapshot cities for naming alternative hub
  const medicalCollegeHubs = dir.cityStats.filter(
    (c) => c.medical_college_count > 0 && c.city_id !== city.city_id
  );
  const nearestHubName = (distKm: number | null) => {
    if (distKm === null || distKm <= 15) return null;
    if (medicalCollegeHubs.length === 0) return null;
    let best = medicalCollegeHubs[0];
    let bestD = Infinity;
    for (const h of medicalCollegeHubs) {
      const d = Math.hypot(h.lat - city.lat, h.lng - city.lng);
      if (d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best.city_name;
  };

  const careGaps: CityCareGapItem[] = gapSpecs.map((g) => {
    const isMissingLocally = g.localCount === 0;
    const dist = g.dist;
    const approxRoundTripTravelInr =
      dist !== null && dist > 10 ? Math.round(dist * 1.3 * 2 * 6) : null;
    return {
      serviceKey: g.key,
      labelEn: g.en,
      labelHi: g.hi,
      distanceKm: dist,
      isMissingLocally,
      nearestAlternativeCity: isMissingLocally ? nearestHubName(dist) : city.city_name,
      approxRoundTripTravelInr,
    };
  });

  const similarCities = findSimilarCities(city, dir.cityStats, 4);

  return {
    mode: dir.mode,
    city,
    distances,
    completeness,
    specialties,
    prices,
    facilities,
    doctors,
    careGaps,
    similarCities,
    provenanceBreakdown,
  };
}
