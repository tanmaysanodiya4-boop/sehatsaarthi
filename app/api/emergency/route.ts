import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit, extractClientIp } from "@/lib/authSecurity";
import { normalizeIndianMobile } from "@/lib/business";

const VALID_CONDITIONS = new Set([
  "cardiac",
  "stroke",
  "accident",
  "breathing",
  "pregnancy",
  "other",
]);

/** An alert to a hospital hours away only wastes time, so beyond this we say "call 108" instead. */
const MAX_ALERT_KM = 40;

/** The service that matters most for each emergency. A hospital that has it is preferred. */
const NEEDED_SERVICE: Record<string, string> = {
  cardiac: "cath_lab",
  stroke: "ct",
  accident: "trauma",
  breathing: "icu",
  pregnancy: "maternity",
};

/** Places that cannot treat a general emergency, judged by name. */
const NOT_FOR_EMERGENCY =
  "dental|dentist|\\mteeth|\\mtooth|\\meye|netra|netralaya|\\mskin|\\mhair|cosmetic|physio|ayurved|homoeo|homeo|unani|patholog|diagnos|\\mlab|laborator|sonograph|x-?ray|\\mscan|medical stores?|pharmac|chemist|fertility|\\mivf|de-?addiction|nasha|veterin|दंत|नेत्र|आयुर्वेद|होम्योपैथ";

interface AlertResult {
  alert_id: string;
  expires_at: string;
  targets: Array<{ facility_id: string; name_display: string; distance_km: number; status: string }>;
}

/**
 * Saves the alert and picks its hospitals in one statement: connected to the app, close enough,
 * able to handle an emergency, and preferably with the service this condition needs
 * (missing it counts as 15 km further away).
 */
const CREATE_ALERT_SQL = `
  WITH origin AS (
    SELECT ST_SetSRID(ST_MakePoint($5::double precision, $4::double precision), 4326)::geography AS g
  ), alert AS (
    INSERT INTO public.emergency_alerts
      (created_by, condition_type, notes_short, lat, lng, contact_phone, consent_location, status, expires_at)
    VALUES ($1::uuid, $2::emergency_condition_enum, $3::text, $4, $5, $6::text, TRUE, 'open', now() + interval '10 minutes')
    RETURNING id, expires_at
  ), picked AS (
    SELECT f.id AS facility_id, f.name_display,
           ROUND((ST_Distance(f.geom, o.g) / 1000.0)::numeric, 2)::double precision AS distance_km
      FROM public.facilities f CROSS JOIN origin o
     WHERE EXISTS (SELECT 1 FROM public.profiles p WHERE p.facility_id = f.id AND p.role = 'hospital_staff')
       AND ST_DWithin(f.geom, o.g, $8::double precision * 1000)
       AND (f.name_display !~* $9::text OR f.name_display ~* 'medical (college|science)')
       AND f.name_display !~* $10::text
       AND (f.care_level >= 3 OR EXISTS (
             SELECT 1 FROM public.facility_services s
              WHERE s.facility_id = f.id AND s.service::text = 'emergency_24x7' AND s.available IS TRUE))
     ORDER BY ST_Distance(f.geom, o.g) / 1000.0
              + CASE WHEN EXISTS (
                  SELECT 1 FROM public.facility_services s
                   WHERE s.facility_id = f.id AND s.service::text = $7::text AND s.available IS TRUE) THEN 0 ELSE 15 END
     LIMIT 3
  ), saved AS (
    INSERT INTO public.alert_targets (alert_id, facility_id, distance_km, status)
    SELECT alert.id, picked.facility_id, picked.distance_km, 'pending' FROM alert CROSS JOIN picked
    RETURNING facility_id
  ), logged AS (
    INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
    SELECT COALESCE($1::text, 'guest'), 'create_emergency_alert', 'emergency_alerts', alert.id::text,
           jsonb_build_object('condition', $2::text, 'target_count', (SELECT count(*) FROM picked)),
           'src-demo-seed', 'demo', 1.0
      FROM alert
  )
  SELECT jsonb_build_object(
    'alert_id', alert.id,
    'expires_at', alert.expires_at,
    'targets', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'facility_id', facility_id, 'name_display', name_display, 'distance_km', distance_km, 'status', 'pending')
        ORDER BY distance_km) FROM picked), '[]'::jsonb)
  ) AS result FROM alert;`;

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
    preferredFacilityIds?: unknown;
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
  // Optional: a missing or wrong number must never stop an emergency alert.
  const contactPhone = normalizeIndianMobile(String(body.contactPhone ?? "")) ?? "";
  const lat = Number(body.lat);
  const lng = Number(body.lng);

  if (!body.consentLocation) {
    return NextResponse.json(
      { error: "Explicit location consent is required before sending an alert." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(
      { error: "Valid location coordinates are required to dispatch an ambulance." },
      { status: 400 }
    );
  }

  const user = await getServerAuthUser();

  const res = await queryDb<{ result: AlertResult }>(CREATE_ALERT_SQL, [
    user?.id ?? null,
    conditionType,
    notesShort,
    lat,
    lng,
    contactPhone,
    NEEDED_SERVICE[conditionType] ?? "emergency_24x7",
    MAX_ALERT_KM,
    NOT_FOR_EMERGENCY,
    conditionType === "pregnancy" ? "^$" : "maternity|prasuti|प्रसूति",
  ]);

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

  // The user's saved emergency hospitals also receive the alert (in addition to the nearest ones).
  const preferredIds = Array.isArray(body.preferredFacilityIds)
    ? Array.from(
        new Set(
          body.preferredFacilityIds
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim().slice(0, 80))
            .filter((x) => /^[A-Za-z0-9._:-]+$/.test(x))
        )
      ).slice(0, 3)
    : [];
  if (preferredIds.length > 0) {
    await queryDb(
      `INSERT INTO public.alert_targets (alert_id, facility_id, distance_km, status)
       SELECT $1::uuid, f.id,
              ROUND((ST_Distance(f.geom, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography) / 1000.0)::numeric, 2)::double precision,
              'pending'
       FROM public.facilities f
       WHERE f.id = ANY($4::text[])
       ON CONFLICT (alert_id, facility_id) DO NOTHING;`,
      [result.alert_id, lat, lng, preferredIds]
    );
  }
  return NextResponse.json({
    ok: true,
    alertId: result.alert_id,
    expiresAt: result.expires_at,
    targets: result.targets ?? [],
  });
}
