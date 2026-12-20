import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid alert ID." }, { status: 400 });
  }

  await queryDb("SELECT public.expire_stale_alerts();");

  const alertRes = await queryDb<{
    id: string;
    condition_type: string;
    notes_short: string;
    lat: number;
    lng: number;
    status: string;
    accepted_facility_id: string | null;
    accepted_facility_name: string | null;
    accepted_facility_phone: string | null;
    accepted_facility_lat: number | null;
    accepted_facility_lng: number | null;
    accepted_facility_address: string | null;
    created_at: string;
    expires_at: string;
  }>(
    `SELECT
       a.id::text,
       a.condition_type::text,
       a.notes_short,
       a.lat,
       a.lng,
       a.status::text,
       a.accepted_facility_id,
       f.name_display AS accepted_facility_name,
       f.phone AS accepted_facility_phone,
       f.lat AS accepted_facility_lat,
       f.lng AS accepted_facility_lng,
       f.address AS accepted_facility_address,
       a.created_at,
       a.expires_at
     FROM public.emergency_alerts a
     LEFT JOIN public.facilities f ON f.id = a.accepted_facility_id
     WHERE a.id = $1::uuid
     LIMIT 1;`,
    [id]
  );

  const alert = alertRes.ok ? alertRes.rows[0] : undefined;
  if (!alert) {
    return NextResponse.json({ error: "Emergency alert not found." }, { status: 404 });
  }

  const targetsRes = await queryDb<{
    facility_id: string;
    facility_name: string;
    distance_km: number;
    status: string;
    reason: string | null;
    responded_at: string | null;
  }>(
    `SELECT
       t.facility_id,
       f.name_display AS facility_name,
       t.distance_km,
       t.status::text,
       t.reason,
       t.responded_at
     FROM public.alert_targets t
     JOIN public.facilities f ON f.id = t.facility_id
     WHERE t.alert_id = $1::uuid
     ORDER BY t.distance_km ASC;`,
    [id]
  );

  return NextResponse.json({
    alert,
    targets: targetsRes.ok ? targetsRes.rows : [],
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid alert ID." }, { status: 400 });
  }

  let body: { action?: string };
  try {
    body = (await req.json()) as { action?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.action !== "cancel") {
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  }

  const user = await getServerAuthUser();
  const check = await queryDb<{ created_by: string | null; status: string }>(
    "SELECT created_by::text, status::text FROM public.emergency_alerts WHERE id = $1::uuid;",
    [id]
  );
  const existing = check.ok ? check.rows[0] : undefined;
  if (!existing) {
    return NextResponse.json({ error: "Alert not found." }, { status: 404 });
  }
  if (
    existing.created_by &&
    user?.id !== existing.created_by &&
    user?.role !== "admin"
  ) {
    return NextResponse.json({ error: "Unauthorized to cancel alert." }, { status: 403 });
  }

  await queryDb(
    `UPDATE public.emergency_alerts SET status = 'cancelled' WHERE id = $1::uuid AND status = 'open';`,
    [id]
  );
  await queryDb(
    `UPDATE public.alert_targets SET status = 'expired', responded_at = now()
     WHERE alert_id = $1::uuid AND status = 'pending';`,
    [id]
  );

  return NextResponse.json({ ok: true, status: "cancelled" });
}
