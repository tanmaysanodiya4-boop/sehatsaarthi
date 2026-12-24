import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit } from "@/lib/authSecurity";
import { activePlan, cleanText, DISCOUNT_STEPS, LEAD_STATUSES, maskPhone, planById, readOffer } from "@/lib/business";
import { FOLLOWUP_PCT_SQL } from "@/lib/businessServer";
import { FOLLOWUP_STEPS, indiaToday, isClock, isDay } from "@/lib/followup";

async function scope(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) return { status: 401 as const };
  if (user.role !== "hospital_staff" && user.role !== "admin") return { status: 403 as const };
  const requested = req.nextUrl.searchParams.get("facilityId")?.trim();
  const facilityId = user.role === "admin" && requested ? requested : user.facilityId;
  if (!facilityId) return { status: 403 as const };
  return { user, facilityId };
}

const num = (v: unknown) => Number(v ?? 0) || 0;

/** GET /api/portal/business: plan, patient requests, real 30-day numbers, payments and messages. */
export async function GET(req: NextRequest) {
  const s = await scope(req);
  if ("status" in s) return NextResponse.json({ error: "Authorized hospital staff session required." }, { status: s.status });
  const adminView = s.user.role === "admin";

  const [partner, leads, messages, events, asks, payments, fee, ratings] = await Promise.all([
    queryDb<{ plan: string; status: string; pct: string | null; pct_on: string | null; followup: number | null }>(
      `SELECT facility_id, display_name, plan, monthly_fee_inr, status, accepts_online_consults, is_demo, joined_at,
              to_jsonb(p)->>'premium_discount_pct' AS pct, to_jsonb(p)->>'premium_discount_on' AS pct_on,
              ${FOLLOWUP_PCT_SQL} AS followup
       FROM public.partner_hospitals p WHERE facility_id = $1;`,
      [s.facilityId]
    ),
    queryDb<{ patient_phone: string; followup_report: unknown }>(
      `SELECT id::text, kind, patient_name, patient_phone, preferred_date, department, treatment_id, reason,
              consult_tier, consult_minutes, priority, consent_text, consent_at, status, created_at,
              (to_jsonb(l)->>'discount_pct')::int AS discount_pct, to_jsonb(l)->>'discount_on' AS discount_on,
              to_jsonb(l)->>'visit_date' AS visit_date, to_jsonb(l)->>'visit_time' AS visit_time,
              to_jsonb(l)->>'visited_on' AS visited_on, (to_jsonb(l)->>'fee_inr')::int AS fee_inr,
              (to_jsonb(l)->>'followup_pct')::int AS followup_pct, NULLIF(to_jsonb(l)->'followup_report', 'null'::jsonb) AS followup_report,
              to_jsonb(l)->>'followup_of' AS followup_of,
              (SELECT jsonb_build_object('visited_on', to_jsonb(f)->>'visited_on', 'fee_inr', to_jsonb(f)->'fee_inr')
                 FROM public.hospital_leads f WHERE f.id::text = to_jsonb(l)->>'followup_of') AS first_visit
       FROM public.hospital_leads l WHERE facility_id = $1
       ORDER BY (status IN ('new','contacted')) DESC, priority DESC, created_at DESC LIMIT 200;`,
      [s.facilityId]
    ),
    queryDb(
      `SELECT id::text, subject, body, status, reply, created_at
       FROM public.partner_messages WHERE facility_id = $1 ORDER BY created_at DESC LIMIT 30;`,
      [s.facilityId]
    ),
    queryDb<{ event_type: string; now: string; prev: string }>(
      `SELECT event_type,
              COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '30 days')::text AS now,
              COUNT(*) FILTER (WHERE created_at <= NOW() - INTERVAL '30 days')::text AS prev
       FROM public.facility_events
       WHERE facility_id = $1 AND created_at > NOW() - INTERVAL '60 days'
       GROUP BY event_type;`,
      [s.facilityId]
    ),
    queryDb<{ asked: string; booked: string; asked_prev: string; booked_prev: string }>(
      `SELECT COUNT(*) FILTER (WHERE recent)::text AS asked,
              COUNT(*) FILTER (WHERE recent AND status IN ('booked','completed'))::text AS booked,
              COUNT(*) FILTER (WHERE NOT recent)::text AS asked_prev,
              COUNT(*) FILTER (WHERE NOT recent AND status IN ('booked','completed'))::text AS booked_prev
       FROM (SELECT status, created_at > NOW() - INTERVAL '30 days' AS recent
               FROM (SELECT status, created_at, facility_id FROM public.hospital_leads
                     UNION ALL
                     SELECT CASE status WHEN 'confirmed' THEN 'booked' ELSE status END, created_at, facility_id FROM public.appointment_requests) r
              WHERE facility_id = $1 AND created_at > NOW() - INTERVAL '60 days') l;`,
      [s.facilityId]
    ),
    queryDb<{ id: string; changes: { plan?: string; amountInr?: number }; created_at: string }>(
      `SELECT id::text, changes, created_at FROM public.admin_audit_log
       WHERE action = 'PARTNER_DEMO_PAYMENT' AND target_id = $1 ORDER BY created_at DESC LIMIT 12;`,
      [s.facilityId]
    ),
    queryDb<{ fee: string | null }>(
      `SELECT ROUND(AVG(d.consultation_fee))::text AS fee FROM public.doctors d
       JOIN public.doctor_affiliations da ON da.doctor_id = d.id WHERE da.facility_id = $1;`,
      [s.facilityId]
    ),
    // Stars and words only: the hospital never gets the name of the patient who wrote them.
    queryDb<{ stars: number; comment: string | null; created_at: string; avg: number; count: number }>(
      `SELECT stars, comment, updated_at AS created_at, ROUND(AVG(stars) OVER (), 1)::float8 AS avg, COUNT(*) OVER ()::int AS count
         FROM public.hospital_ratings WHERE facility_id = $1 ORDER BY updated_at DESC LIMIT 20;`,
      [s.facilityId]
    ),
  ]);

  const row = partner.ok ? partner.rows[0] ?? null : null;
  const ev = Object.fromEntries((events.ok ? events.rows : []).map((e) => [e.event_type, e]));
  const a = asks.ok ? asks.rows[0] : undefined;

  // The city report is what Partner Plus pays for, so it is only sent to that plan (and to admins).
  let demand: { cityOpens: number; yourOpens: number; departments: Array<{ name: string; count: number }> } | null = null;
  if (activePlan(row) === "plus" || adminView) {
    const [city, depts] = await Promise.all([
      queryDb<{ city_opens: string }>(
        `SELECT COUNT(*)::text AS city_opens FROM public.facility_events e
         JOIN public.facilities f ON f.id = e.facility_id
         WHERE e.event_type = 'profile_view' AND e.created_at > NOW() - INTERVAL '30 days'
           AND f.city_id = (SELECT city_id FROM public.facilities WHERE id = $1);`,
        [s.facilityId]
      ),
      queryDb<{ name: string; count: string }>(
        `SELECT x.name, COUNT(*)::text AS count FROM (
           SELECT l.department AS name, l.facility_id, l.created_at FROM public.hospital_leads l
           UNION ALL
           SELECT r.specialty, r.facility_id, r.created_at FROM public.appointment_requests r
         ) x JOIN public.facilities f ON f.id = x.facility_id
         WHERE COALESCE(x.name, '') <> '' AND x.created_at > NOW() - INTERVAL '90 days'
           AND f.city_id = (SELECT city_id FROM public.facilities WHERE id = $1)
         GROUP BY x.name ORDER BY COUNT(*) DESC, x.name LIMIT 6;`,
        [s.facilityId]
      ),
    ]);
    demand = {
      cityOpens: num(city.ok ? city.rows[0]?.city_opens : 0),
      yourOpens: num(ev.profile_view?.now),
      departments: depts.ok ? depts.rows.map((d) => ({ name: d.name, count: num(d.count) })) : [],
    };
  }

  const stars = ratings.ok ? ratings.rows : [];
  return NextResponse.json({
    adminView,
    offer: readOffer(row?.pct, row?.pct_on),
    followupPct: row?.followup ?? null,
    ratings: {
      avg: Number(stars[0]?.avg ?? 0),
      count: Number(stars[0]?.count ?? 0),
      recent: stars.map((r) => ({ stars: r.stars, comment: r.comment, created_at: r.created_at })),
    },
    partner: row,
    leads: leads.ok ? leads.rows.map((l) => (adminView ? { ...l, patient_phone: maskPhone(l.patient_phone), followup_report: null } : l)) : [],
    messages: messages.ok ? messages.rows : [],
    stats: {
      now: {
        seen: num(ev.search_impression?.now),
        opened: num(ev.profile_view?.now),
        compared: num(ev.compare_select?.now),
        asked: num(a?.asked),
        booked: num(a?.booked),
      },
      prev: {
        seen: num(ev.search_impression?.prev),
        opened: num(ev.profile_view?.prev),
        compared: num(ev.compare_select?.prev),
        asked: num(a?.asked_prev),
        booked: num(a?.booked_prev),
      },
    },
    demand,
    payments: (payments.ok ? payments.rows : []).map((p) => ({
      id: p.id,
      plan: p.changes?.plan ?? "standard",
      amountInr: num(p.changes?.amountInr),
      createdAt: p.created_at,
    })),
    averageFeeInr: num(fee.ok ? fee.rows[0]?.fee : 0) || null,
  });
}

/**
 * PATCH /api/portal/business: move a request to its next step (only requests of this hospital).
 * "booked" may carry the date and time given to the patient. "completed" carries the doctor's fee: it is what
 * a follow-up is priced from, and the follow-up share promised that day stays even if the hospital changes it later.
 */
export async function PATCH(req: NextRequest) {
  const s = await scope(req);
  if ("status" in s) return NextResponse.json({ error: "Not allowed." }, { status: s.status });
  if (s.user.role === "admin") {
    return NextResponse.json({ error: "Only the hospital can answer its patients." }, { status: 403 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = cleanText(body.leadId, 40);
  const status = String(body.status ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(LEAD_STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }
  const day = cleanText(body.visitDate, 12);
  const time = cleanText(body.visitTime, 5);
  if ((day && (!isDay(day) || day < indiaToday())) || (time && !isClock(time))) {
    return NextResponse.json({ error: "Please choose today or a later date, and a valid time." }, { status: 400 });
  }
  const fee = body.feeInr === undefined || body.feeInr === null || body.feeInr === "" ? null : Number(body.feeInr);
  if (fee !== null && (!Number.isInteger(fee) || fee < 0 || fee > 100_000)) {
    return NextResponse.json({ error: "Please enter the doctor's fee in rupees." }, { status: 400 });
  }

  let sql = `UPDATE public.hospital_leads SET status = $1 WHERE id = $2::uuid AND facility_id = $3 RETURNING id;`;
  const params: unknown[] = [status, id, s.facilityId];
  if (status === "booked" && day) {
    sql = `UPDATE public.hospital_leads SET status = $1, visit_date = $4, visit_time = NULLIF($5, '')
            WHERE id = $2::uuid AND facility_id = $3 RETURNING id;`;
    params.push(day, time);
  } else if (status === "completed") {
    // A follow-up keeps its own price. A first fee can be corrected until the patient uses it for a follow-up.
    sql = `UPDATE public.hospital_leads l SET status = $1,
              visited_on = CASE WHEN l.status = 'completed' THEN l.visited_on ELSE COALESCE(l.visited_on, $5::date) END,
              fee_inr = CASE WHEN l.followup_of IS NOT NULL
                               OR EXISTS (SELECT 1 FROM public.hospital_leads n WHERE n.followup_of = l.id AND n.status <> 'closed')
                             THEN l.fee_inr ELSE COALESCE($4::int, l.fee_inr) END,
              followup_pct = CASE WHEN l.followup_of IS NOT NULL OR l.status = 'completed' OR l.visited_on IS NOT NULL THEN l.followup_pct
                                  ELSE (SELECT p.followup_pct FROM public.partner_hospitals p
                                         WHERE p.facility_id = l.facility_id AND p.status = 'active' AND p.followup_on) END
            WHERE l.id = $2::uuid AND l.facility_id = $3 RETURNING l.id;`;
    params.push(fee, indiaToday());
  }
  const res = await queryDb(sql, params);
  if (!res.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 503 });
  if (res.rows.length === 0) return NextResponse.json({ error: "Request not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/**
 * Start, change or stop the hospital's plan. DEMO: no money moves, the "payment" is a log line.
 * A plan our team put on hold ('pending') can only be reopened by our team.
 */
async function changePlan(facilityId: string, actor: string, planId: string) {
  if (planId === "free") {
    const res = await queryDb(
      `WITH p AS (
         UPDATE public.partner_hospitals SET status = 'paused'
          WHERE facility_id = $1 AND status = 'active' RETURNING facility_id
       )
       INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
       SELECT $2, 'PARTNER_PLAN_STOPPED', 'partner_hospitals', facility_id, '{}'::jsonb, 'src-demo-seed', 'demo', 1.0 FROM p;`,
      [facilityId, actor]
    );
    return res.ok
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: "Could not change the plan. Please try again." }, { status: 503 });
  }

  const plan = planById(planId);
  if (!plan) return NextResponse.json({ error: "Please choose a plan." }, { status: 400 });

  const res = await queryDb<{ paid: boolean }>(
    `WITH before AS (
       SELECT plan, status FROM public.partner_hospitals WHERE facility_id = $1
     ), saved AS (
       INSERT INTO public.partner_hospitals
         (facility_id, display_name, city, plan, monthly_fee_inr, status, accepts_online_consults, is_demo)
       SELECT f.id, f.name_display, c.name, $2, $3, 'active', $2 = 'plus', TRUE
         FROM public.facilities f LEFT JOIN public.cities c ON c.id = f.city_id
        WHERE f.id = $1
       ON CONFLICT (facility_id) DO UPDATE
         SET plan = EXCLUDED.plan, monthly_fee_inr = EXCLUDED.monthly_fee_inr, status = 'active',
             accepts_online_consults = EXCLUDED.accepts_online_consults
         WHERE partner_hospitals.status <> 'pending'
       RETURNING facility_id
     ), receipt AS (
       INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
       SELECT $4, 'PARTNER_DEMO_PAYMENT', 'partner_hospitals', saved.facility_id,
              jsonb_build_object('plan', $2::text, 'amountInr', $3::int, 'demo', true), 'src-demo-seed', 'demo', 1.0
         FROM saved
        WHERE NOT EXISTS (SELECT 1 FROM before WHERE before.plan = $2 AND before.status = 'active')
       RETURNING id
     )
     SELECT EXISTS (SELECT 1 FROM receipt) AS paid FROM saved;`,
    [facilityId, plan.id, plan.monthlyFeeInr, actor]
  );
  if (!res.ok) return NextResponse.json({ error: "Could not change the plan. Please try again." }, { status: 503 });
  if (res.rows.length === 0) {
    return NextResponse.json({ error: "Your plan is on hold. Please message our team." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, demo: true, plan: plan.id, paid: res.rows[0].paid });
}

/** POST /api/portal/business: change the plan, set the Premium discount, or message the SehatSaarthi team. */
export async function POST(req: NextRequest) {
  const s = await scope(req);
  if ("status" in s) return NextResponse.json({ error: "Not allowed." }, { status: s.status });
  if (s.user.role === "admin") {
    return NextResponse.json({ error: "Admins do not buy plans or message as a hospital. Use the admin page." }, { status: 403 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (body.action === "choose_plan") {
    if (!checkActionRateLimit(`partner-plan:${s.user.id}`, 20, 60 * 60_000)) {
      return NextResponse.json({ error: "Too many changes. Please try later." }, { status: 429 });
    }
    return changePlan(s.facilityId, s.user.email || s.user.id, String(body.plan ?? ""));
  }

  if (body.action === "set_discount") {
    if (!checkActionRateLimit(`partner-offer:${s.user.id}`, 30, 60 * 60_000)) {
      return NextResponse.json({ error: "Too many changes. Please try later." }, { status: 429 });
    }
    const pct = Number(body.pct);
    if (!(DISCOUNT_STEPS as readonly number[]).includes(pct)) {
      return NextResponse.json({ error: "Please choose a discount from the list." }, { status: 400 });
    }
    const saved = await queryDb(
      `UPDATE public.partner_hospitals SET premium_discount_pct = $2, premium_discount_on = $3
        WHERE facility_id = $1 AND status = 'active' RETURNING facility_id;`,
      [s.facilityId, pct, body.on === "bill" ? "bill" : "consultation"]
    );
    if (!saved.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 503 });
    if (saved.rows.length === 0) return NextResponse.json({ error: "A discount needs an active plan." }, { status: 409 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "set_followup") {
    if (!checkActionRateLimit(`partner-offer:${s.user.id}`, 30, 60 * 60_000)) {
      return NextResponse.json({ error: "Too many changes. Please try later." }, { status: 429 });
    }
    const pct = Number(body.pct);
    if (body.on === true && (body.pct === null || !(FOLLOWUP_STEPS as readonly number[]).includes(pct))) {
      return NextResponse.json({ error: "Please choose a price from the list." }, { status: 400 });
    }
    const saved = await queryDb(
      `UPDATE public.partner_hospitals SET followup_on = $2, followup_pct = CASE WHEN $2 THEN $3::int ELSE followup_pct END
        WHERE facility_id = $1 AND status = 'active' RETURNING facility_id;`,
      [s.facilityId, body.on === true, body.on === true ? pct : 0]
    );
    if (!saved.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 503 });
    if (saved.rows.length === 0) return NextResponse.json({ error: "Follow-up visits need an active plan." }, { status: 409 });
    return NextResponse.json({ ok: true });
  }

  if (!checkActionRateLimit(`partner-msg:${s.user.id}`, 10, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many messages. Please try later." }, { status: 429 });
  }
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
