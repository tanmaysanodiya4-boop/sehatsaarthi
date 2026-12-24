import { inMpSql } from "@/lib/mpFilter";
import { getAllHospitals, getConditionBySlug, matchesSpecialty } from "@/lib/data";
import { queryDb } from "@/lib/db";
import { CITY_CENTERS, computeDistanceMetrics } from "@/lib/geo";
import { REAL_DOCTOR_HOSPITALS } from "@/lib/realDoctors";
import type { City, DoctorListItem, HospitalType } from "@/lib/types";

export interface DoctorsQueryParams {
  limit?: number;
  offset?: number;
  lat?: number | null;
  lng?: number | null;
  specialty?: string;
  condition?: string;
  maxDistanceKm?: number;
  feeMin?: number;
  feeMax?: number;
  language?: string;
  gender?: string;
  availableDay?: string;
  hospitalType?: HospitalType | "All";
  city?: string;
  search?: string;
}

export interface DoctorsPaginatedResponse {
  items: DoctorListItem[];
  total: number;
  nextOffset: number | null;
  limit: number;
  offset: number;
  mode: "live" | "offline";
  resolvedSpecialty: string;
  feeNote: string;
}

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

function parseDaysFromSchedule(sched: string): string[] {
  const lower = sched.toLowerCase();
  if (lower.includes("mon–sat") || lower.includes("mon-sat")) {
    return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  }
  if (lower.includes("mon–fri") || lower.includes("mon-fri")) {
    return ["Mon", "Tue", "Wed", "Thu", "Fri"];
  }
  const days: string[] = [];
  (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const).forEach((d) => {
    if (lower.includes(d.toLowerCase())) days.push(d);
  });
  return days.length > 0 ? days : ["Mon", "Wed", "Fri"];
}

function expandSpecialtyList(specialty: string): string[] {
  const q = specialty.trim().toLowerCase();
  if (!q || q === "all") return [];
  const map: Record<string, string[]> = {
    "obstetrics and gynecology": ["gynecology & obstetrics", "obstetrics and gynecology"],
    "gynecology & obstetrics": ["gynecology & obstetrics", "obstetrics and gynecology"],
    "orthopedics and physiotherapy": ["orthopedics", "physiotherapy", "orthopedics and physiotherapy"],
    "plastic and burns": ["plastic & burns", "plastic and burns"],
    "plastic & burns": ["plastic & burns", "plastic and burns"],
    radiology: ["radiology & diagnostics", "radiology"],
    "pathology (lab packages)": ["pathology"],
    "clinical psychology": ["clinical psychology/counselling"],
    psychology: ["clinical psychology/counselling", "psychiatry"],
  };
  return map[q] ?? [q];
}

function sqlScheduleDayPattern(day: string): string | null {
  const d = day.trim().toLowerCase();
  if (!d || d === "all") return null;
  if (["mon", "tue", "wed", "thu", "fri"].includes(d)) {
    return `(${d}|mon.{1,3}sat|mon.{1,3}fri|daily)`;
  }
  if (d === "sat") {
    return `(sat|mon.{1,3}sat|daily)`;
  }
  return `(${d}|daily)`;
}

function buildDeterministicOfflinePool(lat: number, lng: number) {
  const hospitals = getAllHospitals();
  const surnames = [
    "Sharma",
    "Verma",
    "Tiwari",
    "Patel",
    "Dubey",
    "Shrivastava",
    "Mishra",
    "Jain",
    "Chouhan",
    "Kulkarni",
  ];
  const initials = ["A", "R", "S", "P", "N", "M", "K", "V"];
  const quals: Record<string, string> = {
    Psychiatry: "MBBS, MD (Psychiatry)",
    "Clinical Psychology/Counselling": "M.Phil (Clinical Psychology), RCI Reg.",
    Dermatology: "MBBS, MD (Dermatology)",
    Gastroenterology: "MBBS, MD, DM (Gastroenterology)",
    Endocrinology: "MBBS, MD, DM (Endocrinology)",
    Oncology: "MBBS, MD (Oncology)",
    Physiotherapy: "BPT, MPT (Rehab)",
    "Plastic & Burns": "MBBS, MS, MCh (Plastic Surgery)",
    "Neonatology (NICU)": "MBBS, MD, DM (Neonatology)",
    Pathology: "MBBS, MD (Pathology)",
    "Emergency/Trauma": "MBBS, MD (Emergency Medicine)",
    Cardiology: "MBBS, MD, DM (Cardiology)",
    Orthopedics: "MBBS, MS (Orthopedics)",
    Neurology: "MBBS, MD, DM (Neurology)",
    Pediatrics: "MBBS, MD (Pediatrics)",
    "Gynecology & Obstetrics": "MBBS, MS (OBG)",
    Ophthalmology: "MBBS, MS (Ophthalmology)",
    ENT: "MBBS, MS (ENT)",
    Dental: "BDS, MDS",
    Pulmonology: "MBBS, MD (Pulmonary Medicine)",
    Nephrology: "MBBS, MD, DM (Nephrology)",
    Urology: "MBBS, MS, MCh (Urology)",
    "Radiology & Diagnostics": "MBBS, MD (Radiodiagnosis)",
    "General Surgery": "MBBS, MS (General Surgery)",
    "General Medicine": "MBBS, MD (General Medicine)",
  };

  const docs: Array<DoctorListItem & { availableDays: string[] }> = [];
  hospitals.forEach((h, hIdx) => {
    const dm = computeDistanceMetrics(lat, lng, h.lat, h.lng);
    h.specialties.forEach((sp, sIdx) => {
      const seed = hIdx * 17 + sIdx * 7;
      const surname = surnames[seed % surnames.length];
      const init = initials[(seed + 3) % initials.length];
      const gender = seed % 2 === 0 ? "Female" : "Male";
      const fee =
        h.type === "government"
          ? 20
          : h.type === "trust"
          ? 250 + (seed % 3) * 50
          : 500 + (seed % 4) * 100;
      const sched =
        seed % 3 === 0
          ? "Mon/Wed/Fri · 5:00 PM–8:00 PM"
          : "Mon–Sat · 10:00 AM–2:00 PM";

      docs.push({
        doctorId: `doc-off-${h.id}-${sIdx}`,
        displayName: `Dr. ${init}. ${surname}`,
        gender,
        specialty: sp,
        qualification: quals[sp] ?? "MBBS, MD",
        languages: ["Hindi", "English"],
        consultationFee: fee,
        feeMin: fee <= 25 ? 10 : Math.max(100, fee - 100),
        feeMax: fee <= 25 ? 50 : fee + 150,
        role: seed % 4 === 0 ? "Senior Consultant" : "Consultant",
        opdSchedule: sched,
        availableDays: parseDaysFromSchedule(sched),
        isDemo: true,
        provenance: "demo",
        facilityId: h.id,
        facilityName: h.name,
        facilityType: h.type,
        cityName: h.city,
        distanceKm: dm.straightKm,
      });
    });
  });

  return docs;
}

/**
 * Pure offline server-side filter + sort + slice fallback matching the SQL contract.
 */
export function queryOfflineDoctorsPaginated(
  params: DoctorsQueryParams
): DoctorsPaginatedResponse {
  const limitRaw = Number(params.limit ?? 3);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(50, Math.round(limitRaw)))
    : 3;
  const offsetRaw = Number(params.offset ?? 0);
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.round(offsetRaw)) : 0;

  const hasCoords =
    typeof params.lat === "number" &&
    Number.isFinite(params.lat) &&
    typeof params.lng === "number" &&
    Number.isFinite(params.lng);

  const cityParam = (params.city ?? "All").trim();
  const cityCenter =
    cityParam !== "All" && cityParam in CITY_CENTERS
      ? CITY_CENTERS[cityParam as City]
      : CITY_CENTERS.Bhopal;
  const refCoords = hasCoords
    ? { lat: params.lat as number, lng: params.lng as number }
    : cityCenter;

  const conditionSlug = params.condition?.trim() || "";
  const cond = conditionSlug ? getConditionBySlug(conditionSlug) : undefined;
  const specialty = params.specialty?.trim() || cond?.specialty || "All";
  const maxDistanceKm = Number(params.maxDistanceKm ?? 500);
  const feeMin = Number(params.feeMin ?? 0);
  const feeMax = Number(params.feeMax ?? 10000);
  const language = params.language?.trim() || "All";
  const gender = params.gender?.trim() || "All";
  const availableDay = params.availableDay?.trim() || "All";
  const hospitalType = params.hospitalType ?? "All";
  const search = (params.search ?? "").trim().toLowerCase();

  const pool = buildDeterministicOfflinePool(refCoords.lat, refCoords.lng);

  const filtered = pool.filter((d) => {
    if (specialty !== "All" && !matchesSpecialty(d.specialty, specialty)) return false;
    if (gender !== "All" && d.gender.toLowerCase() !== gender.toLowerCase()) return false;
    if (hospitalType !== "All" && d.facilityType !== hospitalType) return false;
    if (cityParam !== "All" && d.cityName.toLowerCase() !== cityParam.toLowerCase()) {
      return false;
    }
    if (
      language !== "All" &&
      !d.languages.some((l) => l.toLowerCase().includes(language.toLowerCase()))
    ) {
      return false;
    }
    if (
      availableDay !== "All" &&
      !d.availableDays.some((day) => day.toLowerCase() === availableDay.toLowerCase())
    ) {
      return false;
    }
    if (Number.isFinite(feeMin) && d.consultationFee < feeMin) return false;
    if (Number.isFinite(feeMax) && d.consultationFee > feeMax) return false;
    if (
      hasCoords &&
      Number.isFinite(maxDistanceKm) &&
      maxDistanceKm < 500 &&
      d.distanceKm > maxDistanceKm
    ) {
      return false;
    }
    if (search) {
      const hay = `${d.displayName} ${d.specialty} ${d.qualification} ${d.facilityName} ${d.cityName}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (hasCoords) {
      return (
        a.distanceKm - b.distanceKm ||
        a.consultationFee - b.consultationFee ||
        a.displayName.localeCompare(b.displayName)
      );
    }
    // Relevance then name when no coordinates are sent
    const relScore = (row: (typeof filtered)[number]) => {
      if (search) {
        if (row.displayName.toLowerCase().startsWith(search)) return 0;
        if (row.specialty.toLowerCase().startsWith(search)) return 1;
      } else if (specialty !== "All" && row.specialty.toLowerCase() === specialty.toLowerCase()) {
        return 0;
      } else if (row.role.toLowerCase().includes("senior")) {
        return 1;
      }
      return 2;
    };
    const diff = relScore(a) - relScore(b);
    return diff !== 0
      ? diff
      : a.displayName.localeCompare(b.displayName) || a.doctorId.localeCompare(b.doctorId);
  });

  const total = filtered.length;
  const page = filtered.slice(offset, offset + limit).map((item) => ({
    doctorId: item.doctorId,
    displayName: item.displayName,
    gender: item.gender,
    specialty: item.specialty,
    qualification: item.qualification,
    languages: item.languages,
    consultationFee: item.consultationFee,
    feeMin: item.feeMin,
    feeMax: item.feeMax,
    role: item.role,
    opdSchedule: item.opdSchedule,
    isDemo: item.isDemo,
    provenance: item.provenance,
    facilityId: item.facilityId,
    facilityName: item.facilityName,
    facilityType: item.facilityType,
    cityName: item.cityName,
    distanceKm: item.distanceKm,
  }));

  const nextOffset = offset + page.length < total ? offset + page.length : null;

  return {
    items: page,
    total,
    nextOffset,
    limit,
    offset,
    mode: "offline",
    resolvedSpecialty: specialty,
    feeNote: "Approximate OPD consultation fee (Modeled); confirm at hospital desk.",
  };
}

/**
 * Primary server query: pushes filters, PostGIS ST_Distance sort, COUNT(*), and LIMIT/OFFSET into SQL,
 * falling back seamlessly to `queryOfflineDoctorsPaginated` when DB is unavailable.
 */
export async function queryDoctorsPaginated(
  params: DoctorsQueryParams
): Promise<DoctorsPaginatedResponse> {
  const limitRaw = Number(params.limit ?? 3);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(50, Math.round(limitRaw)))
    : 3;
  const offsetRaw = Number(params.offset ?? 0);
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.round(offsetRaw)) : 0;

  const hasCoords =
    typeof params.lat === "number" &&
    Number.isFinite(params.lat) &&
    typeof params.lng === "number" &&
    Number.isFinite(params.lng);

  const cityParam = (params.city ?? "All").trim();
  const cityCenter =
    cityParam !== "All" && cityParam in CITY_CENTERS
      ? CITY_CENTERS[cityParam as City]
      : CITY_CENTERS.Bhopal;
  const refCoords = hasCoords
    ? { lat: params.lat as number, lng: params.lng as number }
    : cityCenter;

  const conditionSlug = params.condition?.trim() || "";
  const cond = conditionSlug ? getConditionBySlug(conditionSlug) : undefined;
  const resolvedSpecialty = params.specialty?.trim() || cond?.specialty || "All";
  const specialtyList = expandSpecialtyList(resolvedSpecialty);

  const maxDistanceKm = Number(params.maxDistanceKm ?? 500);
  const applyDistFilter =
    hasCoords && Number.isFinite(maxDistanceKm) && maxDistanceKm > 0 && maxDistanceKm < 500;
  const maxDistMeters = applyDistFilter ? maxDistanceKm * 1000 : 50000000;

  const feeMin = Number.isFinite(params.feeMin) ? Math.max(0, Number(params.feeMin)) : 0;
  const feeMax = Number.isFinite(params.feeMax) ? Math.max(feeMin, Number(params.feeMax)) : 10000;
  const language = params.language?.trim() || "All";
  const gender = params.gender?.trim() || "All";
  const dayRegex = sqlScheduleDayPattern(params.availableDay ?? "All");
  const hospitalType = params.hospitalType ?? "All";
  const search = (params.search ?? "").trim();

  interface SqlPageRow {
    doctor_id: string;
    display_name: string;
    gender: string;
    specialty: string;
    qualification: string;
    languages: string[];
    consultation_fee: number;
    role: string;
    opd_schedule: string | null;
    is_demo: boolean;
    provenance: string;
    facility_id: string;
    facility_name: string;
    facility_type: string;
    city_name: string;
    distance_km: number;
  }

  const sql = `
    WITH filtered AS (
      SELECT
        d.id AS doctor_id,
        d.display_name,
        d.gender,
        d.specialty,
        d.qualification,
        d.languages,
        d.consultation_fee,
        da.role,
        COALESCE(da.opd_schedule, 'Mon–Sat · 10:00 AM–2:00 PM') AS opd_schedule,
        d.is_demo,
        d.provenance::text AS provenance,
        f.id AS facility_id,
        f.name_display AS facility_name,
        f.facility_type::text AS facility_type,
        COALESCE(c.name, dist.name, 'MP') AS city_name,
        ROUND((ST_Distance(f.geom, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) / 1000.0)::numeric, 1)::double precision AS distance_km,
        CASE
          WHEN $14 THEN ST_Distance(f.geom, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography)
          ELSE 0
        END AS sort_dist,
        CASE
          WHEN $13 <> '' AND LOWER(d.display_name) LIKE LOWER($13 || '%') THEN 0
          WHEN $13 <> '' AND LOWER(d.specialty) LIKE LOWER($13 || '%') THEN 1
          WHEN $4 <> 'All' AND LOWER(d.specialty) = LOWER($4) THEN 0
          WHEN da.role ILIKE '%Senior%' THEN 1
          ELSE 2
        END AS rel_rank
      FROM public.doctors d
      JOIN public.doctor_affiliations da ON da.doctor_id = d.id
      JOIN public.facilities f ON f.id = da.facility_id
      LEFT JOIN public.cities c ON c.id = f.city_id
      LEFT JOIN public.districts dist ON dist.id = f.district_id
      WHERE ${inMpSql("f")}
        -- Village sub-centres are run by health workers, not specialists.
        AND f.name_display !~* '\\ysub[ -]?cent(re|er)'
        -- These hospitals show their real doctors (lib/realDoctors.ts), so no made-up names there.
        AND f.id NOT IN (${REAL_DOCTOR_HOSPITALS.map((h) => `'${h.facilityId}'`).join(", ")})
        AND ($3::text[] = '{}'::text[] OR LOWER(d.specialty) = ANY($3::text[]))
        AND ($5 = 'All' OR LOWER(d.gender) = LOWER($5))
        AND d.consultation_fee BETWEEN $6 AND $7
        AND ($8 = 'All' OR EXISTS (
          SELECT 1 FROM unnest(d.languages) AS l WHERE LOWER(l) LIKE '%' || LOWER($8) || '%'
        ))
        AND ($9::text IS NULL OR COALESCE(da.opd_schedule, '') ~* $9)
        AND (
          $10 = 'All'
          OR ($10 = 'government' AND f.facility_type::text IN ('medical_college', 'district_hospital', 'chc', 'phc'))
          OR ($10 = 'trust' AND f.facility_type::text = 'trust_hospital')
          OR ($10 = 'private' AND f.facility_type::text NOT IN ('medical_college', 'district_hospital', 'chc', 'phc', 'trust_hospital'))
        )
        AND ($11 = 'All' OR LOWER(COALESCE(c.name, dist.name, '')) = LOWER($11))
        AND (NOT $12 OR ST_DWithin(f.geom, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $15))
        AND (
          $13 = ''
          OR (d.display_name || ' ' || d.specialty || ' ' || d.qualification || ' ' || f.name_display || ' ' || COALESCE(c.name, '')) ILIKE '%' || $13 || '%'
        )
    ),
    counted AS (
      SELECT COUNT(*)::int AS total_count FROM filtered
    ),
    paged AS (
      SELECT
        doctor_id, display_name, gender, specialty, qualification, languages,
        consultation_fee, role, opd_schedule, is_demo, provenance,
        facility_id, facility_name, facility_type, city_name, distance_km
      FROM filtered
      ORDER BY
        CASE WHEN $14 THEN sort_dist ELSE rel_rank::double precision END ASC,
        display_name ASC,
        doctor_id ASC
      LIMIT $16 OFFSET $17
    )
    SELECT
      (SELECT total_count FROM counted) AS total_count,
      COALESCE((SELECT json_agg(paged) FROM paged), '[]'::json) AS page_items;
  `;

  const dbRes = await queryDb<{
    total_count: number;
    page_items: SqlPageRow[];
  }>(sql, [
    refCoords.lat, // $1
    refCoords.lng, // $2
    specialtyList, // $3
    resolvedSpecialty, // $4
    gender, // $5
    feeMin, // $6
    feeMax, // $7
    language, // $8
    dayRegex, // $9
    hospitalType, // $10
    cityParam, // $11
    applyDistFilter, // $12
    search, // $13
    hasCoords, // $14
    maxDistMeters, // $15
    limit, // $16
    offset, // $17
  ]);

  if (dbRes.ok && dbRes.rows.length > 0) {
    const total = Number(dbRes.rows[0].total_count ?? 0);
    const rawRows = Array.isArray(dbRes.rows[0].page_items) ? dbRes.rows[0].page_items : [];
    const items: DoctorListItem[] = rawRows.map((r) => ({
      doctorId: r.doctor_id,
      displayName: r.display_name,
      gender: r.gender,
      specialty: r.specialty,
      qualification: r.qualification,
      languages: r.languages,
      consultationFee: r.consultation_fee,
      feeMin: r.consultation_fee <= 25 ? 0 : Math.max(100, r.consultation_fee - 100),
      feeMax: r.consultation_fee <= 25 ? 50 : r.consultation_fee + 150,
      role: r.role,
      opdSchedule: r.opd_schedule ?? "Mon–Sat · 10:00 AM–2:00 PM",
      isDemo: r.is_demo,
      provenance: r.provenance,
      facilityId: r.facility_id,
      facilityName: r.facility_name,
      facilityType: mapFacilityType(r.facility_type),
      cityName: r.city_name,
      distanceKm: Number(r.distance_km ?? 0),
    }));

    const nextOffset = offset + items.length < total ? offset + items.length : null;

    return {
      items,
      total,
      nextOffset,
      limit,
      offset,
      mode: "live",
      resolvedSpecialty,
      feeNote: "Approximate OPD consultation fee (Modeled); confirm at hospital desk.",
    };
  }

  return queryOfflineDoctorsPaginated(params);
}
