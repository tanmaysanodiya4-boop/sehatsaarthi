import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";

/**
 * GET /api/cost-trends?procedureId=trt-07&hospitalType=private&roomType=general
 * Reads real monthly prices recorded in `public.price_history` for the selected procedure,
 * hospital type and room, so a city is never compared on a different basis. Modeled and demo
 * rows are left out: the chart already models those months itself. Returns an empty map cleanly when unavailable so client code
 * generates deterministic modeled trajectories from /lib/costEstimator.ts.
 */
export async function GET(req: NextRequest) {
  const procedureId = req.nextUrl.searchParams.get("procedureId") ?? "";
  const hospitalType = req.nextUrl.searchParams.get("hospitalType") ?? "";
  const roomType = req.nextUrl.searchParams.get("roomType") ?? "";
  if (!procedureId || !hospitalType || !roomType) {
    return NextResponse.json({ source: "modeled", overrides: {} });
  }

  const res = await queryDb<{
    city_slug: string;
    month_key: string;
    avg_mid: number;
  }>(
    `SELECT
       TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(c.name, '[^a-zA-Z0-9]+', '-', 'g'))) AS city_slug,
       TO_CHAR(ph.recorded_at, 'YYYY-MM') AS month_key,
       ROUND(AVG(ph.price_mid))::int AS avg_mid
     FROM public.price_history ph
     JOIN public.facilities f ON f.id = ph.facility_id
     JOIN public.cities c ON c.id = f.city_id
     WHERE ph.procedure_id = $1
       AND ph.provenance::text NOT IN ('modeled', 'demo')
       AND ph.room_type = $2
       AND CASE
             WHEN f.facility_type::text IN ('medical_college', 'district_hospital', 'chc', 'phc') THEN 'government'
             WHEN f.facility_type::text = 'trust_hospital' THEN 'trust'
             ELSE 'private'
           END = $3
     GROUP BY city_slug, month_key
     ORDER BY month_key ASC
     LIMIT 300;`,
    [procedureId, roomType, hospitalType]
  );

  if (!res.ok || res.rows.length === 0) {
    return NextResponse.json({ source: "modeled", overrides: {} });
  }

  const overrides: Record<string, Record<string, number>> = {};
  for (const r of res.rows) {
    if (!overrides[r.city_slug]) overrides[r.city_slug] = {};
    overrides[r.city_slug][r.month_key] = Number(r.avg_mid);
  }

  return NextResponse.json({
    source: "price_history",
    overrides,
  });
}
