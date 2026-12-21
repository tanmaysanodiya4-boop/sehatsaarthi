import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit } from "@/lib/authSecurity";
import { cleanText, LEAD_STATUSES } from "@/lib/business";

async function scope(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) return { status: 401 as const };
  if (user.role !== "hospital_staff" && user.role !== "admin") return { status: 403 as const };
  const requested = req.nextUrl.searchParams.get("facilityId")?.trim();
  const facilityId = user.role === "admin" && requested ? requested : user.facilityId;
  if (!facilityId) return { status: 403 as const };
  return { user, facilityId };
}

/** GET /api/portal/business: partner status, consented patient leads and our message thread. */
export async function GET(req: NextRequest) {
  const s = await scope(req);
  if ("status" in s) return NextResponse.json({ error: "Authorized hospital staff session required." }, { status: s.status });

  const [partner, leads, messages] = await Promise.all([
    queryDb(
      `SELECT facility_id, display_name, plan, monthly_fee_inr, status, accepts_online_consults, is_demo, joined_at
       FROM public.partner_hospitals WHERE facility_id = $1;`,
      [s.facilityId]
    ),
    queryDb(
      `SELECT id::text, kind, patient_name, patient_phone, preferred_date, department, treatment_id, reason,
              consult_tier, consult_minutes, priority, consent_text, consent_at, status, created_at
       FROM public.hospital_leads WHERE facility_id = $1
       ORDER BY (status IN ('new','contacted')) DESC, priority DESC, created_at DESC LIMIT 100;`,
      [s.facilityId]
    ),
    queryDb(
      `SELECT id::text, subject, body, status, reply, created_at
       FROM public.partner_messages WHERE facility_id = $1 ORDER BY created_at DESC LIMIT 30;`,
      [s.facilityId]
    ),
  ]);

  return NextResponse.json({
    partner: partner.ok ? partner.rows[0] ?? null : null,
    leads: leads.ok ? leads.rows : [],
    messages: messages.ok ? messages.rows : [],
  });
}

/** PATCH /api/portal/business: update a lead's status (only leads of this hospital). */
export async function PATCH(req: NextRequest) {
  const s = await scope(req);
  if ("status" in s) return NextResponse.json({ error: "Not allowed." }, { status: s.status });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = cleanText(body.leadId, 40);
  const status = String(body.status ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(LEAD_STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }
  const res = await queryDb(
    `UPDATE public.hospital_leads SET status = $1 WHERE id = $2::uuid AND facility_id = $3 RETURNING id;`,
    [status, id, s.facilityId]
  );
  if (!res.ok || res.rows.length === 0) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** POST /api/portal/business: the hospital contacts the SehatSaarthi team. */
export async function POST(req: NextRequest) {
  const s = await scope(req);
  if ("status" in s) return NextResponse.json({ error: "Not allowed." }, { status: s.status });
  if (!checkActionRateLimit(`partner-msg:${s.user.id}`, 10, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many messages. Please try later." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const subject = cleanText(body.subject, 120);
  const text = String(body.body ?? "").trim().slice(0, 2000);
  if (subject.length < 3 || text.length < 5) {
    return NextResponse.json({ error: "Please add a subject and a message." }, { status: 400 });
  }
  const res = await queryDb(
    `INSERT INTO public.partner_messages (facility_id, sender_user_id, subject, body) VALUES ($1, $2::uuid, $3, $4) RETURNING id::text;`,
    [s.facilityId, s.user.id, subject, text]
  );
  if (!res.ok) return NextResponse.json({ error: "Could not send right now." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
