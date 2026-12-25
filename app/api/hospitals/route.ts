import { NextRequest, NextResponse } from "next/server";
import { queryHospitals } from "@/lib/data";
import { queryDb } from "@/lib/db";
import { OTHER_MEDICINE } from "@/lib/facilityFilter";
import type { City, Hospital, HospitalType } from "@/lib/types";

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

/**
 * GET /api/hospitals
 * Supports optional query filters: city, type, specialty, emergency, search, limit.
 * Queries live Supabase Postgres first, gracefully falling back to /data/hospitals.json if offline.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const city = (searchParams.get("city") as City | "All" | null) ?? "All";
  const type =
    (searchParams.get("type") as HospitalType | "All" | null) ?? "All";
  const specialty = searchParams.get("specialty") ?? "All";
  const emergencyOnly = searchParams.get("emergency") === "true";
  const search = (searchParams.get("search") ?? "").trim();
  const limitRaw = Number(searchParams.get("limit") ?? 250);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(1000, Math.round(limitRaw)))
    : 250;

  const params: unknown[] = [];
  const clauses: string[] = [];

  if (city !== "All") {
    params.push(city);
    clauses.push(`LOWER(COALESCE(c.name, d.hq_city_name)) = LOWER($${params.length})`);
  }

  if (type === "government") {
    clauses.push(`f.facility_type IN ('medical_college','district_hospital','chc','phc')`);
  } else if (type === "trust") {
    clauses.push(`f.facility_type = 'trust_hospital'`);
  } else if (type === "private") {
    clauses.push(`f.facility_type IN ('private_multispecialty','nursing_home','clinic','diagnostic_center')`);
  }

  if (specialty !== "All") {
    // A homeopathy or Unani college is not where someone goes for dialysis or surgery.
    params.push(OTHER_MEDICINE.source);
    clauses.push(`f.name_display !~* $${params.length}`);
    params.push(specialty);
    clauses.push(
      `EXISTS (SELECT 1 FROM departments dep WHERE dep.facility_id = f.id AND LOWER(dep.specialty) = LOWER($${params.length}))`
    );
  }

  if (emergencyOnly) {
    clauses.push(
      `EXISTS (SELECT 1 FROM facility_services fs WHERE fs.facility_id = f.id AND fs.service = 'emergency_24x7' AND fs.available IS TRUE)`
    );
  }

  if (search) {
    params.push(`%${search}%`);
    clauses.push(
      `(f.name_display ILIKE $${params.length} OR COALESCE(c.name, d.name) ILIKE $${params.length})`
    );
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  params.push(limit);

  const dbRes = await queryDb<{
    id: string;
    name_display: string;
    district_id: string;
    district_name: string;
    city_name: string | null;
    tier_label: string | null;
    facility_type: string;
    care_level: number;
    lat: number;
    lng: number;
    phone: string | null;
    beds: number | null;
    provenance: Hospital["provenance"];
    confidence: number;
    pmjay_empanelled: boolean | null;
    quality_index: string | null;
    demo_rating: string | null;
    specialties: string[] | null;
  }>(
    `SELECT
       f.id, f.name_display, f.district_id, d.name AS district_name,
       c.name AS city_name, c.tier_label::text AS tier_label,
       f.facility_type::text, f.care_level, f.lat, f.lng, f.phone, f.beds,
       f.provenance::text, f.confidence,
       pe.empanelled AS pmjay_empanelled,
       qs.quality_index::text,
       pr.rating::text AS demo_rating,
       (SELECT ARRAY_AGG(dep.specialty ORDER BY dep.specialty)
        FROM departments dep WHERE dep.facility_id = f.id) AS specialties
     FROM facilities f
     JOIN districts d ON d.id = f.district_id
     LEFT JOIN cities c ON c.id = f.city_id
     LEFT JOIN pmjay_empanelment pe ON pe.facility_id = f.id
     LEFT JOIN quality_scores qs ON qs.facility_id = f.id
     LEFT JOIN patient_ratings_demo pr ON pr.facility_id = f.id
     ${whereSql}
     ORDER BY f.care_level DESC, qs.quality_index DESC NULLS LAST, f.id ASC
     LIMIT $${params.length};`,
    params
  );

  if (dbRes.ok) {
    const hospitals: Hospital[] = dbRes.rows.map((r) => {
      const hType = mapFacilityType(r.facility_type);
      return {
        id: r.id,
        name: r.name_display,
        city: mapCityBucket(r.city_name),
        tier: r.tier_label === "Y" || r.tier_label === "X" ? "Tier 2" : "Tier 3",
        type: hType,
        lat: r.lat,
        lng: r.lng,
        specialties:
          r.specialties && r.specialties.length > 0
            ? r.specialties
            : ["General Medicine"],
        facilities: [],
        rating: r.demo_rating ? Number(r.demo_rating) : 3.5,
        beds: r.beds ?? 30,
        hasEmergency: r.care_level >= 2,
        phone: r.phone ?? "Not recorded",
        costFactor: hType === "government" ? 0.55 : hType === "trust" ? 0.85 : 1.15,
        pmjayEmpanelled: r.pmjay_empanelled ?? undefined,
        districtId: r.district_id,
        districtName: r.district_name,
        cityName: r.city_name ?? r.district_name,
        careLevel: r.care_level,
        qualityIndex: r.quality_index ? Number(r.quality_index) : undefined,
        provenance: r.provenance,
        confidence: r.confidence,
      };
    });

    return NextResponse.json({
      count: hospitals.length,
      hospitals,
      source: "supabase-postgres",
    });
  }

  const data = queryHospitals({
    city,
    type,
    specialty,
    emergencyOnly,
    search,
  });

  return NextResponse.json({
    count: data.length,
    hospitals: data,
    source: "seeded-synthetic-json",
  });
}
