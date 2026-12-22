import { NextRequest, NextResponse } from "next/server";
import {
  getAllConditions,
  getAllHospitals,
  getAllTreatments,
  getHomeTowns,
} from "@/lib/data";
import { getServerFlags, queryDb } from "@/lib/db";
import { treatsPeopleSql } from "@/lib/facilityFilter";
import type { City, CityTier, Hospital, HospitalType, Treatment } from "@/lib/types";

function mapFacilityType(raw: string): HospitalType {
  if (
    raw === "medical_college" ||
    raw === "district_hospital" ||
    raw === "chc" ||
    raw === "phc"
  ) {
    return "government";
  }
  if (raw === "trust_hospital") return "trust";
  return "private";
}

function mapCityBucket(cityName: string | null): City {
  if (cityName === "Indore") return "Indore";
  if (cityName === "Jabalpur") return "Jabalpur";
  return "Bhopal";
}

function mapCityTier(tierLabel: string | null): CityTier {
  return tierLabel === "Y" || tierLabel === "X" ? "Tier 2" : "Tier 3";
}

const SERVICE_DISPLAY_LABELS: Record<string, string> = {
  emergency_24x7: "24x7 Emergency",
  icu: "ICU",
  nicu: "NICU",
  ot: "Modular OT",
  cath_lab: "Cath Lab",
  dialysis: "Dialysis Unit",
  mri: "MRI / CT Scan",
  ct: "MRI / CT Scan",
  xray: "X-Ray & Ultrasound",
  lab: "Pathology Lab",
  blood_bank: "Blood Bank",
  ambulance: "Ambulance",
  pharmacy: "Pharmacy",
  trauma: "Trauma Care",
  maternity: "Labour Room",
  dental: "Dental Unit",
  eye_ot: "Phaco Laser OT",
};

/**
 * Compact cached Data Trust Layer snapshot API (/api/data/snapshot).
 * Gracefully falls back to /data/*.json with mode: "offline" on missing env or any DB error.
 */
declare global {
  // eslint-disable-next-line no-var
  var __sehatSnapshot: { at: number; body: string; refreshing: boolean } | undefined;
}
const FRESH_MS = 60_000;
const STALE_MS = 10 * 60_000;

/** Building the full list takes seconds, so keep the last good one and renew it in the background. */
export async function GET(req: NextRequest) {
  if (!process.env.DATABASE_URL || req.nextUrl.searchParams.get("ids")) return buildSnapshot(req);
  const cached = globalThis.__sehatSnapshot;
  const age = cached ? Date.now() - cached.at : Infinity;
  const renew = async () => {
    const res = await buildSnapshot(req);
    const body = await res.text();
    if (body.startsWith('{"mode":"live"')) globalThis.__sehatSnapshot = { at: Date.now(), body, refreshing: false };
    return new NextResponse(body, { status: res.status, headers: res.headers });
  };
  if (!cached || age > STALE_MS) return renew();
  if (age > FRESH_MS && !cached.refreshing) {
    cached.refreshing = true;
    void renew()
      .catch(() => undefined)
      .finally(() => {
        cached.refreshing = false;
      });
  }
  return new NextResponse(cached.body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120, stale-while-revalidate=600" },
  });
}

async function buildSnapshot(req: NextRequest) {
  const flags = getServerFlags();
  // ?ids=a,b returns just those hospitals, for links to one that is not in the compact list.
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").map((s) => s.trim()).filter((s) => /^[\w.:-]{1,80}$/.test(s)).slice(0, 8);

  const facQuery = await queryDb<{
    id: string;
    name_display: string;
    district_id: string;
    district_name: string;
    city_id: string | null;
    city_name: string | null;
    tier_label: string | null;
    facility_type: string;
    care_level: number;
    lat: number;
    lng: number;
    phone: string | null;
    website: string | null;
    address: string | null;
    operator: string | null;
    beds: number | null;
    location_approximate: boolean;
    provenance: "official" | "osm" | "derived" | "modeled" | "demo" | "hospital_verified" | "hospital_reported";
    confidence: number;
    pmjay_empanelled: boolean | null;
    nabh_status: string | null;
    quality_index: string | null;
    quality_confidence: string | null;
    demo_rating: string | null;
    demo_rating_count: number | null;
    er_status: "open" | "busy" | "diverted" | null;
    icu_beds_free: number | null;
    general_beds_free: number | null;
    availability_updated_at: string | null;
    specialties: string[] | null;
    services_available: string[] | null;
    services_unknown: string[] | null;
  }>(`
    WITH ranked_fac AS (
      SELECT
        f.*,
        c.name AS city_name,
        c.tier_label::text AS tier_label,
        d.name AS district_name,
        ROW_NUMBER() OVER (
          PARTITION BY f.district_id
          ORDER BY f.care_level DESC,
                   CASE WHEN f.facility_type IN ('medical_college','district_hospital','trust_hospital') THEN 0 ELSE 1 END,
                   CASE WHEN f.phone IS NOT NULL THEN 0 ELSE 1 END,
                   f.id ASC
        ) AS rn
      FROM facilities f
      JOIN districts d ON d.id = f.district_id
      LEFT JOIN cities c ON c.id = f.city_id
      WHERE ${treatsPeopleSql("f.name_display")}
    )
    SELECT
      rf.id, rf.name_display, rf.district_id, rf.district_name,
      rf.city_id, rf.city_name, rf.tier_label, rf.facility_type::text,
      rf.care_level, rf.lat, rf.lng, rf.phone, rf.website, rf.address, rf.operator,
      rf.beds, rf.location_approximate, rf.provenance::text, rf.confidence,
      pe.empanelled AS pmjay_empanelled,
      acc.status AS nabh_status,
      qs.quality_index::text,
      qs.confidence::text AS quality_confidence,
      pr.rating::text AS demo_rating,
      pr.count AS demo_rating_count,
      fa.er_status::text AS er_status,
      fa.icu_beds_free,
      fa.general_beds_free,
      fa.updated_at::text AS availability_updated_at,
      (SELECT ARRAY_AGG(dep.specialty ORDER BY dep.specialty)
       FROM departments dep WHERE dep.facility_id = rf.id) AS specialties,
      (SELECT ARRAY_AGG(fs.service::text ORDER BY fs.service::text)
       FROM facility_services fs WHERE fs.facility_id = rf.id AND fs.available IS TRUE) AS services_available,
      (SELECT ARRAY_AGG(fs.service::text ORDER BY fs.service::text)
       FROM facility_services fs WHERE fs.facility_id = rf.id AND fs.available IS NULL) AS services_unknown
    FROM ranked_fac rf
    LEFT JOIN pmjay_empanelment pe ON pe.facility_id = rf.id
    LEFT JOIN accreditations acc ON acc.facility_id = rf.id AND acc.body = 'NABH'
    LEFT JOIN quality_scores qs ON qs.facility_id = rf.id
    LEFT JOIN patient_ratings_demo pr ON pr.facility_id = rf.id
    LEFT JOIN facility_availability fa ON fa.facility_id = rf.id
    WHERE CASE WHEN cardinality($1::text[]) > 0 THEN rf.id = ANY($1::text[])
               ELSE rf.rn <= 22 OR rf.facility_type IN ('medical_college','district_hospital','trust_hospital') END
    ORDER BY rf.care_level DESC, qs.quality_index DESC NULLS LAST
    LIMIT 1500;
  `, [ids]);

  if (!facQuery.ok && ids.length > 0) {
    return NextResponse.json({ mode: "offline", facilities: getAllHospitals().filter((h) => ids.includes(h.id)) });
  }

  if (!facQuery.ok) {
    // Graceful JSON fallback
    return NextResponse.json({
      mode: "offline",
      reason: facQuery.error,
      showDemoRatings: flags.showDemoRatings,
      facilities: getAllHospitals(),
      treatments: getAllTreatments(),
      towns: getHomeTowns(),
      districts: [],
      cities: [],
      sources: [],
      assumptions: [],
      trustCounts: {
        totalFacilities: getAllHospitals().length,
        totalDistricts: 3,
        totalTreatments: getAllTreatments().length,
        hbpOfficial: 0,
        hbpModeled: getAllTreatments().length,
        conditionsCount: getAllConditions().length,
      },
    });
  }

  // Query supporting metadata in parallel cleanly
  const [distRes, cityRes, trtRes, srcRes, assRes, statsRes, overridesRes] = await Promise.all([
    queryDb<{ id: string; name: string; hq_city_name: string }>(
      "SELECT id, name, hq_city_name FROM districts ORDER BY name;"
    ),
    queryDb<{
      id: string;
      district_id: string;
      name: string;
      tier_label: string;
      tier_basis: string;
      is_state_capital: boolean;
      is_district_hq: boolean;
      lat: number;
      lng: number;
    }>(
      "SELECT id, district_id, name, tier_label::text, tier_basis, is_state_capital, is_district_hq, lat, lng FROM cities ORDER BY name;"
    ),
    queryDb<{
      id: string;
      name: string;
      specialty: string;
      category: Treatment["category"] | null;
      sensitive: boolean | null;
      base_price: string;
      breakdown: Treatment["breakdown"];
      typical_stay_days: number;
      pmjay_covered: boolean | null;
      covered_share: string | null;
      provenance: Treatment["provenance"];
      hbp_procedure_codes: string[];
      is_core_20: boolean;
    }>(
      "SELECT id, name, specialty, category, sensitive, base_price::text, breakdown, typical_stay_days, pmjay_covered, covered_share::text, provenance::text, hbp_procedure_codes, is_core_20 FROM treatments ORDER BY is_core_20 DESC, id ASC;"
    ),
    queryDb<{
      id: string;
      name: string;
      url: string | null;
      license: string;
      version: string | null;
      provenance: string;
      notes: string | null;
    }>("SELECT id, name, url, license, version, provenance::text, notes FROM sources ORDER BY id;"),
    queryDb<{
      id: string;
      kind: string;
      key: string;
      low: string;
      high: string;
      rationale: string;
    }>("SELECT id, kind, key, low::text, high::text, rationale FROM pricing_assumptions ORDER BY kind, key;"),
    queryDb<{
      total_facilities: string;
      total_doctors: string;
      total_prices: string;
      total_cost_records: string;
      hbp_official: string;
      hbp_modeled: string;
      osm_facilities: string;
      derived_facilities: string;
      null_pmjay: string;
      verified_pmjay: string;
    }>(`
      SELECT
        (SELECT COUNT(*) FROM facilities)::text AS total_facilities,
        (SELECT COUNT(*) FROM doctors)::text AS total_doctors,
        (SELECT COUNT(*) FROM facility_procedure_prices)::text AS total_prices,
        (SELECT COUNT(*) FROM cost_records)::text AS total_cost_records,
        (SELECT COUNT(*) FROM hbp_rates WHERE provenance = 'official')::text AS hbp_official,
        (SELECT COUNT(*) FROM hbp_rates WHERE provenance <> 'official')::text AS hbp_modeled,
        (SELECT COUNT(*) FROM facilities WHERE provenance = 'osm')::text AS osm_facilities,
        (SELECT COUNT(*) FROM facilities WHERE provenance = 'derived')::text AS derived_facilities,
        (SELECT COUNT(*) FROM pmjay_empanelment WHERE empanelled IS NULL)::text AS null_pmjay,
        (SELECT COUNT(*) FROM pmjay_empanelment WHERE empanelled IS TRUE)::text AS verified_pmjay;
    `),
    queryDb<{
      facility_id: string;
      procedure_id: string;
      room_type: string;
      price_low: string;
      price_high: string;
      deviation_flag: boolean;
    }>(
      "SELECT facility_id, procedure_id, room_type, price_low::text, price_high::text, deviation_flag FROM public.facility_price_overrides;"
    ),
  ]);

  const overridesByFacility = new Map<
    string,
    Array<{
      procedureId: string;
      roomType: string;
      priceLow: number;
      priceHigh: number;
      deviationFlag: boolean;
    }>
  >();
  if (overridesRes.ok) {
    for (const ov of overridesRes.rows) {
      const list = overridesByFacility.get(ov.facility_id) ?? [];
      list.push({
        procedureId: ov.procedure_id,
        roomType: ov.room_type,
        priceLow: Number(ov.price_low),
        priceHigh: Number(ov.price_high),
        deviationFlag: ov.deviation_flag,
      });
      overridesByFacility.set(ov.facility_id, list);
    }
  }

  const facilities: Hospital[] = facQuery.rows.map((r) => {
    const mappedType = mapFacilityType(r.facility_type);
    const svcs = r.services_available ?? [];
    const displaySvcs = Array.from(
      new Set(svcs.map((s) => SERVICE_DISPLAY_LABELS[s] || s))
    );
    const costFactor =
      r.facility_type === "phc"
        ? 0.2
        : r.facility_type === "chc"
        ? 0.28
        : r.facility_type === "district_hospital"
        ? 0.36
        : r.facility_type === "medical_college"
        ? 0.5
        : r.facility_type === "trust_hospital"
        ? 0.8
        : 1.25;

    return {
      id: r.id,
      name: r.name_display,
      city: mapCityBucket(r.city_name),
      cityName: r.city_name ?? r.district_name,
      districtId: r.district_id,
      districtName: r.district_name,
      tier: mapCityTier(r.tier_label),
      type: mappedType,
      facilityTypeRaw: r.facility_type,
      careLevel: r.care_level,
      lat: r.lat,
      lng: r.lng,
      specialties: r.specialties ?? ["General Medicine"],
      facilities: displaySvcs,
      rating:
        flags.showDemoRatings && r.demo_rating
          ? Number(r.demo_rating)
          : r.quality_index
          ? Math.round((Number(r.quality_index) / 20) * 10) / 10
          : 3.5,
      beds: r.beds ?? (r.care_level >= 4 ? 350 : r.care_level === 3 ? 120 : 30),
      hasEmergency: svcs.includes("emergency_24x7"),
      phone: r.phone || "108",
      costFactor,
      pmjayEmpanelled: r.pmjay_empanelled === true,
      pmjayStatus: r.pmjay_empanelled,
      nabhStatus: r.nabh_status,
      qualityIndex: r.quality_index ? Number(r.quality_index) : undefined,
      qualityConfidence: r.quality_confidence
        ? Number(r.quality_confidence)
        : undefined,
      demoRating: flags.showDemoRatings && r.demo_rating ? Number(r.demo_rating) : null,
      demoRatingCount:
        flags.showDemoRatings && r.demo_rating_count ? r.demo_rating_count : null,
      provenance: r.provenance,
      confidence: r.confidence,
      locationApproximate: r.location_approximate,
      servicesAvailable: svcs,
      servicesUnknown: r.services_unknown ?? [],
      website: r.website,
      address: r.address,
      operator: r.operator,
      erStatus: r.er_status,
      icuBedsFree: r.icu_beds_free,
      generalBedsFree: r.general_beds_free,
      availabilityUpdatedAt: r.availability_updated_at,
      hospitalReportedOverrides: overridesByFacility.get(r.id) ?? [],
    };
  });

  if (ids.length > 0) return NextResponse.json({ mode: "live", facilities });

  const treatments: Treatment[] = trtRes.ok
    ? trtRes.rows.map((t) => ({
        id: t.id,
        name: t.name,
        specialty: t.specialty,
        category: t.category ?? undefined,
        sensitive: Boolean(t.sensitive),
        basePrice: Number(t.base_price),
        breakdown: t.breakdown,
        typicalStayDays: t.typical_stay_days,
        pmjayCovered: Boolean(t.pmjay_covered),
        coveredShare: t.covered_share ? Number(t.covered_share) : 0,
        provenance: t.provenance,
        hbpProcedureCodes: t.hbp_procedure_codes,
        isCore20: t.is_core_20,
      }))
    : getAllTreatments();

  const statsRow = statsRes.ok ? statsRes.rows[0] : undefined;

  return NextResponse.json(
    {
      mode: "live",
      showDemoRatings: flags.showDemoRatings,
      facilities,
      treatments,
      towns: getHomeTowns(),
      districts: distRes.ok ? distRes.rows : [],
      cities: cityRes.ok ? cityRes.rows : [],
      sources: srcRes.ok ? srcRes.rows : [],
      assumptions: assRes.ok
        ? assRes.rows.map((a) => ({
            ...a,
            low: Number(a.low),
            high: Number(a.high),
          }))
        : [],
      trustCounts: {
        totalFacilities: Number(statsRow?.total_facilities ?? facilities.length),
        snapshotFacilities: facilities.length,
        totalDistricts: distRes.ok ? distRes.rows.length : 55,
        totalTreatments: treatments.length,
        totalDoctors: Number(statsRow?.total_doctors ?? 0),
        totalPrices: Number(statsRow?.total_prices ?? 0),
        totalCostRecords: Number(statsRow?.total_cost_records ?? 0),
        hbpOfficial: Number(statsRow?.hbp_official ?? 0),
        hbpModeled: Number(statsRow?.hbp_modeled ?? 100),
        osmFacilities: Number(statsRow?.osm_facilities ?? 0),
        derivedFacilities: Number(statsRow?.derived_facilities ?? 0),
        nullPmjay: Number(statsRow?.null_pmjay ?? 0),
        verifiedPmjay: Number(statsRow?.verified_pmjay ?? 0),
        conditionsCount: 41,
      },
    },
    {
      headers: {
        "Cache-Control": "public, max-age=120, stale-while-revalidate=600",
      },
    }
  );
}
