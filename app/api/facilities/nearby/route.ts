import { NextRequest, NextResponse } from "next/server";
import { getAllHospitals, matchesSpecialty } from "@/lib/data";
import { queryDb } from "@/lib/db";
import { computeDistanceMetrics } from "@/lib/geo";
import type { Hospital } from "@/lib/types";

/**
 * GET /api/facilities/nearby?lat=...&lng=...&radiusKm=...&specialty=...&service=...&limit=...
 * Uses PostGIS `nearby_facilities` RPC across seeded MP facilities with
 * clean haversine fallback over /data/hospitals.json when offline.
 * Coordinates are strictly request-scoped and never persisted or logged.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  const radiusRaw = Number(sp.get("radiusKm") ?? 25);
  const radiusKm = Number.isFinite(radiusRaw)
    ? Math.max(1, Math.min(200, radiusRaw))
    : 25;
  const specialty = sp.get("specialty")?.trim() || null;
  const service = sp.get("service")?.trim() || null;
  const limitRaw = Number(sp.get("limit") ?? 120);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(200, Math.round(limitRaw)))
    : 120;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(
      { error: "Provide numeric lat and lng query parameters." },
      { status: 400 }
    );
  }

  const rpcRes = await queryDb<{
    id: string;
    name_display: string;
    facility_type: string;
    care_level: number;
    city_id: string | null;
    district_id: string;
    lat: number;
    lng: number;
    distance_km: number;
    approx_road_km: number;
    pmjay_empanelled: boolean | null;
    quality_index: string | null;
    provenance: string;
    confidence: number;
  }>("SELECT * FROM nearby_facilities($1, $2, $3, $4, $5::service_type_enum, $6);", [
    lat,
    lng,
    radiusKm,
    specialty && specialty !== "All" ? specialty : null,
    service && service !== "All" ? service : null,
    limit,
  ]);

  if (rpcRes.ok) {
    return NextResponse.json({
      mode: "live",
      radiusKm,
      results: rpcRes.rows.map((r) => {
        const metrics = computeDistanceMetrics(lat, lng, r.lat, r.lng);
        return {
          ...r,
          quality_index: r.quality_index ? Number(r.quality_index) : null,
          approx_road_km: metrics.approxRoadKm,
          estimated_minutes: metrics.estimatedMinutes,
          estimated_roundtrip_travel_inr: Math.round(metrics.approxRoadKm * 2 * 6),
        };
      }),
    });
  }

  // Offline JSON haversine fallback
  const hospitals: Hospital[] = getAllHospitals();
  const filtered = hospitals
    .filter((h) => {
      if (specialty && specialty !== "All") {
        if (!h.specialties.some((s) => matchesSpecialty(s, specialty))) {
          return false;
        }
      }
      if (service && service !== "All") {
        const term = service.toLowerCase().replace(/_/g, " ");
        if (!h.facilities.some((f) => f.toLowerCase().includes(term))) {
          return false;
        }
      }
      return true;
    })
    .map((h) => {
      const m = computeDistanceMetrics(lat, lng, h.lat, h.lng);
      return {
        id: h.id,
        name_display: h.name,
        facility_type: h.type,
        care_level: h.type === "government" ? 3 : 3,
        city_id: null,
        district_id: h.city.toLowerCase(),
        lat: h.lat,
        lng: h.lng,
        distance_km: m.straightKm,
        approx_road_km: m.approxRoadKm,
        estimated_minutes: m.estimatedMinutes,
        estimated_roundtrip_travel_inr: Math.round(m.approxRoadKm * 2 * 6),
        pmjay_empanelled: h.pmjayEmpanelled ?? null,
        quality_index: Math.round(h.rating * 16),
        provenance: "demo",
        confidence: 0.45,
      };
    })
    .filter((r) => r.distance_km <= radiusKm)
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, limit);

  return NextResponse.json({
    mode: "offline",
    radiusKm,
    results: filtered,
  });
}
