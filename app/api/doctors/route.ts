import { NextRequest, NextResponse } from "next/server";
import { queryDoctorsPaginated } from "@/lib/doctorsQuery";
import { isSharedDoctorQuery } from "@/lib/doctorsCache";
import type { HospitalType } from "@/lib/types";

/**
 * GET /api/doctors
 * Paginated server endpoint using PostGIS distance sorting + SQL LIMIT/OFFSET
 * with automatic bundled JSON fallback when DB is offline.
 * Query params: limit, offset, lat, lng, specialty, condition, maxDistanceKm,
 *               feeMin, feeMax, language, gender, availableDay (or day), hospitalType, city, search.
 * Coordinates are request-scoped only and never stored or logged. Only the answer for a city centre, which is
 * the same for everybody, may be kept for a few minutes near the visitor.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;

  const hasLat = sp.has("lat") && sp.get("lat") !== "";
  const hasLng = sp.has("lng") && sp.get("lng") !== "";
  const latParsed = hasLat ? Number(sp.get("lat")) : NaN;
  const lngParsed = hasLng ? Number(sp.get("lng")) : NaN;

  const result = await queryDoctorsPaginated({
    limit: sp.has("limit") ? Number(sp.get("limit")) : 3,
    offset: sp.has("offset") ? Number(sp.get("offset")) : 0,
    lat: Number.isFinite(latParsed) && Number.isFinite(lngParsed) ? latParsed : null,
    lng: Number.isFinite(latParsed) && Number.isFinite(lngParsed) ? lngParsed : null,
    specialty: sp.get("specialty")?.trim() || "All",
    condition: sp.get("condition")?.trim() || "",
    maxDistanceKm: sp.has("maxDistanceKm") ? Number(sp.get("maxDistanceKm")) : 500,
    feeMin: sp.has("feeMin") ? Number(sp.get("feeMin")) : 0,
    feeMax: sp.has("feeMax") ? Number(sp.get("feeMax")) : 10000,
    language: sp.get("language")?.trim() || "All",
    gender: sp.get("gender")?.trim() || "All",
    availableDay: (sp.get("availableDay") ?? sp.get("day"))?.trim() || "All",
    hospitalType: (sp.get("hospitalType")?.trim() || "All") as HospitalType | "All",
    city: sp.get("city")?.trim() || "All",
    search: sp.get("search") ?? "",
  });

  const shared = result.mode === "live" && isSharedDoctorQuery(sp);
  return NextResponse.json(result, {
    headers: { "Cache-Control": shared ? "public, max-age=60, s-maxage=300, stale-while-revalidate=3600" : "private, no-store" },
  });
}
