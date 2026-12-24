import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { cleanText, isTrustedPartner, planById, PREMIUM_PRICE_INR, readOffer } from "@/lib/business";
import { loadRatings } from "@/lib/businessServer";

async function admin() {
  const user = await getServerAuthUser();
  return user?.role === "admin" ? user : null;
}

const APPLICATION_STATUSES = ["new", "contacted", "approved", "rejected"];

/** GET /api/admin/business: every hospital that has a dashboard, its plan and activity, messages and call requests. */
export async function GET() {
  if (!(await admin())) return NextResponse.json({ error: "Admin role authentication required." }, { status: 403 });

  const [hospitals, messages, applications, premium, ratings] = await Promise.all([
    queryDb<{ id: string; plan: string | null; status: string | null; pct: string | null; pct_on: string | null; monthly_fee_inr: number | null; is_demo: boolean }>(
      `WITH ours AS (
         SELECT facility_id FROM public.partner_hospitals
         UNION
         SELECT facility_id FROM public.profiles WHERE role = 'hospital_staff' AND facility_id IS NOT NULL
       )
       SELECT f.id, f.name_display AS name, c.name AS city, p.plan, p.status, p.monthly_fee_inr, p.joined_at,
              to_jsonb(p)->>'premium_discount_pct' AS pct, to_jsonb(p)->>'premium_discount_on' AS pct_on,
              COALESCE(p.is_demo, FALSE) AS is_demo,
              (SELECT COUNT(*)::int FROM public.profiles s WHERE s.facility_id = f.id AND s.role = 'hospital_staff') AS staff,
              (SELECT COUNT(*)::int FROM public.facility_events e WHERE e.facility_id = f.id AND e.event_type = 'profile_view'
                 AND e.created_at > NOW() - INTERVAL '30 days') AS opened,
              (SELECT COUNT(*)::int FROM public.hospital_leads l WHERE l.facility_id = f.id
                 AND l.created_at > NOW() - INTERVAL '30 days') AS asked,
              (SELECT COUNT(*)::int FROM public.hospital_leads l WHERE l.facility_id = f.id AND l.status = 'new') AS waiting
       FROM ours JOIN public.facilities f ON f.id = ours.facility_id
       LEFT JOIN public.cities c ON c.id = f.city_id
       LEFT JOIN public.partner_hospitals p ON p.facility_id = f.id
       ORDER BY (p.status = 'active') DESC NULLS LAST, asked DESC, name LIMIT 200;`
    ),
    queryDb(
      `SELECT m.id::text, m.facility_id, f.name_display AS hospital, m.subject, m.body, m.status, m.reply, m.created_at
       FROM public.partner_messages m LEFT JOIN public.facilities f ON f.id = m.facility_id
       ORDER BY (m.status = 'open') DESC, m.created_at DESC LIMIT 60;`
    ),
    queryDb(
      `SELECT id::text, hospital_name, city, contact_name, contact_phone, contact_email, plan, message, status, created_at
       FROM public.partner_applications ORDER BY (status = 'new') DESC, created_at DESC LIMIT 60;`
    ),
    queryDb<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM public.premium_subscriptions WHERE status = 'active' AND expires_at > NOW();`
    ),
    loadRatings(),
  ]);
  if (!hospitals.ok) return NextResponse.json({ error: "Could not load the hospitals right now." }, { status: 503 });

  // Demo partners have no agreed fee, so they follow today's plan price.
  const rows = hospitals.rows.map(({ pct, pct_on, ...h }) => {
    const rating = ratings?.get(h.id) ?? null;
    return {
      ...h,
      monthly_fee_inr: h.is_demo ? planById(h.plan)?.monthlyFeeInr ?? null : h.monthly_fee_inr,
      offer: readOffer(pct, pct_on),
      rating,
      trusted: isTrustedPartner(h.plan && h.status ? { plan: h.plan, status: h.status } : null, rating),
    };
  });
  const paying = rows.filter((h) => h.status === "active");
  const premiumPatients = premium.ok ? premium.rows[0]?.n ?? 0 : 0;
  return NextResponse.json({
    hospitals: rows,
    messages: messages.ok ? messages.rows : [],
    applications: applications.ok ? applications.rows : [],
    money: {
      payingHospitals: paying.length,
      hospitalFeesInr: paying.reduce((sum, h) => sum + Number(h.monthly_fee_inr ?? 0), 0),
      premiumPatients,
      premiumInr: premiumPatients * PREMIUM_PRICE_INR,
    },
  });
}

/** POST /api/admin/business: reply to a hospital, mark a call request, or hold / reopen a plan. */
export async function POST(req: NextRequest) {
  const user = await admin();
  if (!user) return NextResponse.json({ error: "Admin role authentication required." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = cleanText(body.id, 80);
  const isUuid = /^[0-9a-f-]{36}$/i.test(id);

  let res: Awaited<ReturnType<typeof queryDb>>;
  let table: string;
  let changes: Record<string, unknown>;

  if (body.action === "reply_message") {
    const reply = String(body.reply ?? "").trim().slice(0, 2000);
    if (!isUuid || reply.length < 2) return NextResponse.json({ error: "Please write a reply." }, { status: 400 });
    table = "partner_messages";
    changes = { replied: true };
    res = await queryDb(
      `UPDATE public.partner_messages SET reply = $2, status = 'answered' WHERE id = $1::uuid RETURNING id;`,
      [id, reply]
    );
  } else if (body.action === "application_status") {
    const status = String(body.status ?? "");
    if (!isUuid || !APPLICATION_STATUSES.includes(status)) return NextResponse.json({ error: "Invalid update." }, { status: 400 });
    table = "partner_applications";
    changes = { status };
    res = await queryDb(`UPDATE public.partner_applications SET status = $2 WHERE id = $1::uuid RETURNING id;`, [id, status]);
  } else if (body.action === "partner_status") {
    // 'pending' = held by our team. The hospital cannot switch it back on by itself.
    const status = body.status === "active" ? "active" : "pending";
    table = "partner_hospitals";
    changes = { status };
    res = await queryDb(
      `UPDATE public.partner_hospitals SET status = $2 WHERE facility_id = $1 RETURNING facility_id;`,
      [id, status]
    );
  } else {
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  }

  if (!res.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 503 });
  if (res.rows.length === 0) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await queryDb(
    `INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
     VALUES ($1, $2, $3, $4, $5::jsonb, 'src-demo-seed', 'derived', 1.0);`,
    [user.email || user.id, String(body.action).toUpperCase(), table, id, JSON.stringify(changes)]
  );
  return NextResponse.json({ ok: true });
}
