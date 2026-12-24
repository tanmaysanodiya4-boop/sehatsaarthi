import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { queryDb } from "@/lib/db";
import {
  createServiceAdminClient,
  createSsrSupabaseClient,
  getServerAuthUser,
  SEHAT_ACCESS_COOKIE,
  SEHAT_REFRESH_COOKIE,
} from "@/lib/supabase/server";

export async function GET() {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const [plansRes, reportsRes, alertsRes, apptsRes] = await Promise.all([
    queryDb<{
      id: string;
      treatment_id: string;
      treatment_name: string;
      hospital_id: string | null;
      hospital_name: string | null;
      city: string;
      room_type: string;
      budget: string;
      target_date: string | null;
      payload: unknown;
      updated_at: string;
    }>(
      `SELECT id, treatment_id, treatment_name, hospital_id, hospital_name, city, room_type, budget::text, target_date, payload, updated_at
       FROM public.patient_plans WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 30;`,
      [user.id]
    ),
    queryDb<{
      id: string;
      title: string;
      parsed_items: unknown;
      counts: unknown;
      top_specialty: string | null;
      has_critical: boolean;
      created_at: string;
    }>(
      `SELECT id::text, title, parsed_items, counts, top_specialty, has_critical, created_at
       FROM public.reports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30;`,
      [user.id]
    ),
    queryDb<{
      id: string;
      condition_type: string;
      status: string;
      accepted_facility_id: string | null;
      accepted_facility_name: string | null;
      created_at: string;
      expires_at: string;
    }>(
      `SELECT a.id::text, a.condition_type::text, a.status::text, a.accepted_facility_id, f.name_display AS accepted_facility_name, a.created_at, a.expires_at
       FROM public.emergency_alerts a
       LEFT JOIN public.facilities f ON f.id = a.accepted_facility_id
       WHERE a.created_by = $1
       ORDER BY a.created_at DESC LIMIT 20;`,
      [user.id]
    ),
    queryDb<{
      id: string;
      facility_id: string;
      facility_name: string | null;
      specialty: string;
      preferred_time: string;
      status: string;
      created_at: string;
    }>(
      `SELECT ar.id::text, ar.facility_id, f.name_display AS facility_name, ar.specialty, ar.preferred_time, ar.status, ar.created_at
       FROM public.appointment_requests ar
       LEFT JOIN public.facilities f ON f.id = ar.facility_id
       WHERE ar.patient_user_id = $1
       ORDER BY ar.created_at DESC LIMIT 20;`,
      [user.id]
    ),
  ]);

  return NextResponse.json({
    user,
    // true = something could not be loaded, so an empty list may not really be empty
    incomplete: !(plansRes.ok && reportsRes.ok && alertsRes.ok && apptsRes.ok),
    plans: plansRes.ok
      ? plansRes.rows.map((p) => ({ ...p, budget: Number(p.budget) }))
      : [],
    reports: reportsRes.ok ? reportsRes.rows : [],
    alerts: alertsRes.ok ? alertsRes.rows : [],
    appointments: apptsRes.ok ? apptsRes.rows : [],
  });
}

export async function POST(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: {
    action?: string;
    consentGiven?: boolean;
    plans?: Array<{
      id: string;
      treatmentId: string;
      treatmentName: string;
      hospitalId?: string;
      hospitalName?: string;
      city: string;
      roomType: string;
      budget: number;
      targetDate?: string;
    }>;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  if (body.action === "migrate_guest_plans") {
    if (!body.consentGiven) {
      return NextResponse.json(
        { error: "Explicit consent is required to migrate guest plans to your account." },
        { status: 400 }
      );
    }
    const items = Array.isArray(body.plans) ? body.plans.slice(0, 20) : [];
    let migrated = 0;
    for (const plan of items) {
      if (!plan?.id || !plan?.treatmentId || !plan?.treatmentName) continue;
      const res = await queryDb(
        `INSERT INTO public.patient_plans (
           id, user_id, treatment_id, treatment_name, hospital_id, hospital_name,
           city, room_type, budget, target_date, payload, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET
           budget = EXCLUDED.budget,
           target_date = EXCLUDED.target_date,
           payload = EXCLUDED.payload,
           updated_at = now()
         WHERE public.patient_plans.user_id = EXCLUDED.user_id;`,
        [
          `${user.id.slice(0, 8)}-${plan.id}`,
          user.id,
          plan.treatmentId,
          plan.treatmentName,
          plan.hospitalId ?? null,
          plan.hospitalName ?? null,
          plan.city || "Bhopal",
          plan.roomType || "general",
          Number(plan.budget) || 0,
          plan.targetDate ?? null,
          JSON.stringify(plan),
        ]
      );
      if (res.ok) migrated += 1;
    }

    return NextResponse.json({ ok: true, migrated });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}

export async function DELETE() {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const adminClient = createServiceAdminClient();
  if (!adminClient) {
    return NextResponse.json({ error: "Account service is offline." }, { status: 503 });
  }

  // Saved records first, then the login. Stop at the first failure, so we never say
  // "deleted" while something is still stored.
  for (const sql of [
    "UPDATE public.hospital_leads SET followup_report = NULL WHERE user_id = $1;",
    "DELETE FROM public.patient_plans WHERE user_id = $1;",
    "DELETE FROM public.reports WHERE user_id = $1;",
    "DELETE FROM public.hospital_claims WHERE user_id = $1;",
    "DELETE FROM public.appointment_requests WHERE patient_user_id = $1;",
    "UPDATE public.emergency_alerts SET created_by = NULL WHERE created_by = $1;",
  ]) {
    const res = await queryDb(sql, [user.id]);
    if (!res.ok) {
      return NextResponse.json({ error: "Could not delete everything. Please try again." }, { status: 503 });
    }
  }
  // The profile row goes with the login (ON DELETE CASCADE).
  const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id);
  if (deleteError) {
    return NextResponse.json({ error: "Could not delete the login. Please try again." }, { status: 503 });
  }

  try {
    const ssr = await createSsrSupabaseClient();
    await ssr?.auth.signOut({ scope: "global" });
  } catch {
    // Ignore
  }

  const cookieStore = await cookies();
  const response = NextResponse.json({ ok: true, deleted: true });
  response.cookies.delete(SEHAT_ACCESS_COOKIE);
  response.cookies.delete(SEHAT_REFRESH_COOKIE);
  for (const c of cookieStore.getAll()) {
    if (c.name.startsWith("sb-")) response.cookies.delete(c.name);
  }
  return response;
}
