import { inMpSql } from "@/lib/mpFilter";
import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { CITY_CENTERS, haversineDistanceKm } from "@/lib/geo";
import { getAllHospitals } from "@/lib/data";

export async function GET(req: NextRequest) {
  const specialty = req.nextUrl.searchParams.get("specialty")?.trim() || "General Medicine";
  const city = req.nextUrl.searchParams.get("city")?.trim() || "Bhopal";
  const latParam = Number(req.nextUrl.searchParams.get("lat"));
  const lngParam = Number(req.nextUrl.searchParams.get("lng"));

  const origin =
    Number.isFinite(latParam) && Number.isFinite(lngParam)
      ? { lat: latParam, lng: lngParam }
      : CITY_CENTERS[city as keyof typeof CITY_CENTERS] ??
        (city === "Vidisha"
          ? { lat: 23.5251, lng: 77.8081 }
          : CITY_CENTERS.Bhopal);

  const dbRes = await queryDb<{
    doctor_id: string;
    display_name: string;
    specialty: string;
    qualification: string;
    experience_years: number;
    languages: string[];
    consultation_fee: number;
    is_demo: boolean;
    facility_id: string;
    facility_name: string;
    facility_lat: number;
    facility_lng: number;
    city_name: string | null;
    has_portal: boolean;
  }>(
    `SELECT
       d.id AS doctor_id,
       d.display_name,
       d.specialty,
       d.qualification,
       d.experience_years,
       d.languages,
       d.consultation_fee,
       d.is_demo,
       f.id AS facility_id,
       f.name_display AS facility_name,
       f.lat AS facility_lat,
       f.lng AS facility_lng,
       COALESCE(c.name, dist.hq_city_name) AS city_name,
       EXISTS (
         SELECT 1 FROM public.profiles p
         WHERE p.facility_id = f.id AND p.role = 'hospital_staff'
       ) AS has_portal
     FROM public.doctors d
     JOIN public.doctor_affiliations da ON da.doctor_id = d.id
     JOIN public.facilities f ON f.id = da.facility_id
     LEFT JOIN public.cities c ON c.id = f.city_id
     LEFT JOIN public.districts dist ON dist.id = f.district_id
     WHERE (LOWER(d.specialty) = LOWER($1) OR LOWER(d.specialty) = 'general medicine') AND ${inMpSql("f")}
     ORDER BY
       CASE WHEN LOWER(d.specialty) = LOWER($1) THEN 0 ELSE 1 END,
       CASE WHEN EXISTS (SELECT 1 FROM public.profiles p WHERE p.facility_id = f.id AND p.role = 'hospital_staff') THEN 0 ELSE 1 END,
       f.care_level DESC
     LIMIT 30;`,
    [specialty]
  );

  if (dbRes.ok && dbRes.rows.length > 0) {
    const items = dbRes.rows
      .map((r) => ({
        doctorId: r.doctor_id,
        displayName: r.display_name,
        specialty: r.specialty,
        qualification: r.qualification,
        experienceYears: r.experience_years,
        languages: r.languages,
        feeMin: Math.max(100, r.consultation_fee - 100),
        feeMax: r.consultation_fee + 150,
        isDemo: r.is_demo,
        facilityId: r.facility_id,
        facilityName: r.facility_name,
        cityName: r.city_name || city,
        distanceKm: Number(
          haversineDistanceKm(origin.lat, origin.lng, r.facility_lat, r.facility_lng).toFixed(1)
        ),
        hasPortal: r.has_portal,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 8);

    return NextResponse.json({
      mode: "live",
      feeNote: "Approximate fees, verify with the hospital.",
      doctors: items,
    });
  }

  // Offline / JSON fallback demo doctors near requested city
  const hospitals = getAllHospitals()
    .filter((h) => h.city.toLowerCase() === city.toLowerCase() || h.city === "Bhopal")
    .slice(0, 4);

  const fallbackDocs = hospitals.map((h, i) => ({
    doctorId: `doc-off-${i + 1}`,
    displayName: ["Dr. R. Sharma", "Dr. N. Tiwari", "Dr. P. Verma", "Dr. S. Patel"][i % 4],
    specialty,
    qualification: "MBBS, MD",
    experienceYears: 9 + i * 2,
    languages: ["Hindi", "English"],
    feeMin: h.type === "government" ? 50 : 300,
    feeMax: h.type === "government" ? 100 : 600,
    isDemo: true,
    facilityId: h.id,
    facilityName: h.name,
    cityName: h.city,
    distanceKm: Number(
      haversineDistanceKm(origin.lat, origin.lng, h.lat, h.lng).toFixed(1)
    ),
    hasPortal: false,
  }));

  return NextResponse.json({
    mode: "offline",
    feeNote: "Approximate fees, verify with the hospital.",
    doctors: fallbackDocs,
  });
}
