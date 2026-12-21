import { NextRequest, NextResponse } from "next/server";
import {
  getAllHospitals,
  getConditionBySlug,
  matchesSpecialty,
} from "@/lib/data";
import { queryDb } from "@/lib/db";
import { CITY_CENTERS, computeDistanceMetrics } from "@/lib/geo";
import type { DoctorListing, HospitalType } from "@/lib/types";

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
  const days: string[] = [];
  (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const).forEach((d) => {
    if (lower.includes(d.toLowerCase())) days.push(d);
  });
  return days.length > 0 ? days : ["Mon", "Wed", "Fri"];
}

function deterministicOfflineDoctors(
  lat: number,
  lng: number
): DoctorListing[] {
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

  const docs: DoctorListing[] = [];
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
        experienceYears: 5 + (seed % 18),
        languages: ["Hindi", "English"],
        consultationFee: fee,
        feeMin: fee === 20 ? 10 : Math.max(100, fee - 100),
        feeMax: fee === 20 ? 50 : fee + 150,
        role: seed % 4 === 0 ? "Senior Consultant" : "Consultant",
        opdSchedule: sched,
        availableDays: parseDaysFromSchedule(sched),
        isDemo: true,
        provenance: "demo",
        facilityId: h.id,
        facilityName: h.name,
        facilityType: h.type,
        cityName: h.city,
        lat: h.lat,
        lng: h.lng,
        distanceKm: dm.straightKm,
        approxRoadKm: dm.approxRoadKm,
        estimatedMinutes: dm.estimatedMinutes,
        hasPortal: false,
      });
    });
  });

  return docs;
}

/**
 * GET /api/doctors
 * Query params: lat, lng, specialty, condition, maxDistanceKm, feeMax, language,
 *               gender, availableDay, hospitalType, search, limit.
 * Coordinates stay request-scoped only and are never logged or stored.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const latRaw = Number(sp.get("lat"));
  const lngRaw = Number(sp.get("lng"));
  const origin =
    Number.isFinite(latRaw) && Number.isFinite(lngRaw)
      ? { lat: latRaw, lng: lngRaw }
      : CITY_CENTERS.Bhopal;

  const conditionSlug = sp.get("condition")?.trim() || "";
  const cond = conditionSlug ? getConditionBySlug(conditionSlug) : undefined;
  const specialty =
    sp.get("specialty")?.trim() || cond?.specialty || "All";
  const maxDistanceKm = Number(sp.get("maxDistanceKm") ?? 500);
  const feeMax = Number(sp.get("feeMax") ?? 10000);
  const language = sp.get("language")?.trim() || "All";
  const gender = sp.get("gender")?.trim() || "All";
  const availableDay = sp.get("availableDay")?.trim() || "All";
  const hospitalType = (sp.get("hospitalType")?.trim() || "All") as
    | HospitalType
    | "All";
  const search = (sp.get("search") ?? "").trim().toLowerCase();
  const limitRaw = Number(sp.get("limit") ?? 80);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(150, Math.round(limitRaw)))
    : 80;

  const dbRes = await queryDb<{
    doctor_id: string;
    display_name: string;
    gender: string;
    specialty: string;
    qualification: string;
    experience_years: number;
    languages: string[];
    consultation_fee: number;
    is_demo: boolean;
    provenance: string;
    role: string;
    opd_schedule: string;
    facility_id: string;
    facility_name: string;
    facility_type: string;
    facility_lat: number;
    facility_lng: number;
    city_name: string | null;
    district_name: string | null;
    has_portal: boolean;
  }>(
    `SELECT
       d.id AS doctor_id,
       d.display_name,
       d.gender,
       d.specialty,
       d.qualification,
       d.experience_years,
       d.languages,
       d.consultation_fee,
       d.is_demo,
       d.provenance::text,
       da.role,
       da.opd_schedule,
       f.id AS facility_id,
       f.name_display AS facility_name,
       f.facility_type::text,
       f.lat AS facility_lat,
       f.lng AS facility_lng,
       c.name AS city_name,
       dist.name AS district_name,
       EXISTS (
         SELECT 1 FROM public.profiles p
         WHERE p.facility_id = f.id AND p.role = 'hospital_staff'
       ) AS has_portal
     FROM public.doctors d
     JOIN public.doctor_affiliations da ON da.doctor_id = d.id
     JOIN public.facilities f ON f.id = da.facility_id
     LEFT JOIN public.cities c ON c.id = f.city_id
     LEFT JOIN public.districts dist ON dist.id = f.district_id
     WHERE ($1 = 'All' OR LOWER(d.specialty) = LOWER($1))
       AND ($2 = 'All' OR LOWER(d.gender) = LOWER($2))
       AND d.consultation_fee <= $3
     LIMIT 800;`,
    [specialty === "All" ? "All" : specialty, gender, Number.isFinite(feeMax) ? feeMax : 10000]
  );

  let rawDocs: DoctorListing[];
  let mode: "live" | "offline" = "offline";

  if (dbRes.ok && dbRes.rows.length > 0) {
    mode = "live";
    rawDocs = dbRes.rows.map((r) => {
      const dm = computeDistanceMetrics(
        origin.lat,
        origin.lng,
        r.facility_lat,
        r.facility_lng
      );
      return {
        doctorId: r.doctor_id,
        displayName: r.display_name,
        gender: r.gender,
        specialty: r.specialty,
        qualification: r.qualification,
        experienceYears: r.experience_years,
        languages: r.languages,
        consultationFee: r.consultation_fee,
        feeMin:
          r.consultation_fee <= 25
            ? 0
            : Math.max(100, r.consultation_fee - 100),
        feeMax:
          r.consultation_fee <= 25 ? 50 : r.consultation_fee + 150,
        role: r.role,
        opdSchedule: r.opd_schedule,
        availableDays: parseDaysFromSchedule(r.opd_schedule),
        isDemo: r.is_demo,
        provenance: r.provenance,
        facilityId: r.facility_id,
        facilityName: r.facility_name,
        facilityType: mapFacilityType(r.facility_type),
        facilityTypeRaw: r.facility_type,
        cityName: r.city_name ?? r.district_name ?? "MP",
        districtName: r.district_name ?? undefined,
        lat: r.facility_lat,
        lng: r.facility_lng,
        distanceKm: dm.straightKm,
        approxRoadKm: dm.approxRoadKm,
        estimatedMinutes: dm.estimatedMinutes,
        hasPortal: r.has_portal,
      };
    });
  } else {
    rawDocs = deterministicOfflineDoctors(origin.lat, origin.lng);
  }

  const filtered = rawDocs
    .filter((d) => {
      if (specialty !== "All" && !matchesSpecialty(d.specialty, specialty)) {
        return false;
      }
      if (gender !== "All" && d.gender.toLowerCase() !== gender.toLowerCase()) {
        return false;
      }
      if (
        hospitalType !== "All" &&
        d.facilityType !== hospitalType
      ) {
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
      if (Number.isFinite(feeMax) && d.consultationFee > feeMax) {
        return false;
      }
      if (
        Number.isFinite(maxDistanceKm) &&
        maxDistanceKm < 50 &&
        d.distanceKm > maxDistanceKm
      ) {
        return false;
      }
      if (search) {
        const hay = `${d.displayName} ${d.specialty} ${d.qualification} ${d.facilityName} ${d.cityName}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm || a.consultationFee - b.consultationFee)
    .slice(0, limit);

  return NextResponse.json({
    mode,
    resolvedSpecialty: specialty,
    count: filtered.length,
    feeNote: "Approximate OPD consultation fee (Modeled); confirm at hospital desk.",
    doctors: filtered,
  });
}
