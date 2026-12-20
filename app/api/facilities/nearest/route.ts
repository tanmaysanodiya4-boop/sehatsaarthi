import { NextRequest, NextResponse } from "next/server";
import { getAllHospitals } from "@/lib/data";
import { queryDb } from "@/lib/db";
import { haversineDistanceKm } from "@/lib/geo";

/**
 * Finds the nearest facilities capable of a given service or specialty using
 * PostGIS RPC `nearest_with_service`, falling back to local JSON haversine offline.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  const query = sp.get("q")?.trim() || "";

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !query) {
    return NextResponse.json(
      { error: "Provide numeric lat, lng, and non-empty q parameter." },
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
    matched_via: string;
    pmjay_empanelled: boolean | null;
    quality_index: string | null;
    provenance: string;
  }>("SELECT * FROM nearest_with_service($1, $2, $3);", [lat, lng, query]);

  if (rpcRes.ok) {
    return NextResponse.json({
      mode: "live",
      results: rpcRes.rows.map((r) => ({
        ...r,
        quality_index: r.quality_index ? Number(r.quality_index) : null,
        estimated_roundtrip_travel_inr: Math.round(r.approx_road_km * 2 * 6),
      })),
    });
  }

  // Offline JSON fallback
  const lower = query.toLowerCase();
  const hospitals = getAllHospitals()
    .filter(
      (h) =>
        h.specialties.some((s) => s.toLowerCase() === lower) ||
        h.facilities.some((f) => f.toLowerCase().includes(lower.replace(/_/g, " ")))
    )
    .map((h) => {
      const dist = Math.round(haversineDistanceKm(lat, lng, h.lat, h.lng) * 100) / 100;
      const road = Math.round(dist * 1.3 * 100) / 100;
      return {
        id: h.id,
        name_display: h.name,
        facility_type: h.type,
        care_level: h.type === "government" ? 3 : 3,
        lat: h.lat,
        lng: h.lng,
        distance_km: dist,
        approx_road_km: road,
        matched_via: "offline_json",
        pmjay_empanelled: h.pmjayEmpanelled ?? null,
        quality_index: Math.round(h.rating * 16),
        provenance: "demo",
        estimated_roundtrip_travel_inr: Math.round(road * 2 * 6),
      };
    })
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, 5);

  return NextResponse.json({ mode: "offline", results: hospitals });
}
