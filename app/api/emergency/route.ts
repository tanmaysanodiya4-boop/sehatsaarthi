import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit, extractClientIp } from "@/lib/authSecurity";

const VALID_CONDITIONS = new Set([
  "cardiac",
  "stroke",
  "accident",
  "breathing",
  "pregnancy",
  "other",
]);

export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`em_alert:${ip}`, 6, 10 * 60_000)) {
    return NextResponse.json(
      {
        error:
          "Rate limit exceeded for prototype alerts. In a real emergency, call 108 immediately.",
      },
      { status: 429 }
    );
  }

  let body: {
    conditionType?: string;
    notesShort?: string;
    lat?: number;
    lng?: number;
    contactPhone?: string;
    consentLocation?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const conditionType = VALID_CONDITIONS.has(String(body.conditionType))
    ? String(body.conditionType)
    : "other";
  const notesShort =
    typeof body.notesShort === "string" ? body.notesShort.trim().slice(0, 240) : "";
  const contactPhone =
    typeof body.contactPhone === "string" ? body.contactPhone.trim().slice(0, 25) : "";
  const lat = Number(body.lat);
  const lng = Number(body.lng);

  if (!body.consentLocation) {
    return NextResponse.json(
      { error: "Explicit location consent is required before sending an alert." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || contactPhone.length < 6) {
    return NextResponse.json(
      { error: "Valid location coordinates and contact phone are required." },
      { status: 400 }
    );
  }

  const user = await getServerAuthUser();

  const res = await queryDb<{
    result: {
      alert_id: string;
      expires_at: string;
      targets: Array<{
        facility_id: string;
        name_display: string;
        distance_km: number;
        status: string;
      }>;
    };
  }>(
    `SELECT public.create_emergency_alert(
       $1::uuid,
       $2::emergency_condition_enum,
       $3::text,
       $4::double precision,
       $5::double precision,
       $6::text,
       $7::boolean
     ) AS result;`,
    [user?.id ?? null, conditionType, notesShort, lat, lng, contactPhone, true]
  );

  if (!res.ok || !res.rows[0]?.result) {
    return NextResponse.json(
      {
        error:
          "Prototype emergency alert service is unavailable right now. Please call 108 or 112 immediately.",
      },
      { status: 503 }
    );
  }

  const result = res.rows[0].result;
  return NextResponse.json({
    ok: true,
    alertId: result.alert_id,
    expiresAt: result.expires_at,
    targets: result.targets ?? [],
  });
}
