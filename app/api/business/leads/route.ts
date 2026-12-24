import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit, extractClientIp } from "@/lib/authSecurity";
import { cleanText, consentText, consultTerms, PREMIUM_CONSULTS_PER_MONTH, PREMIUM_VISIT_PRIORITY, normalizeIndianMobile, readOffer } from "@/lib/business";
import { FIRST_VISIT_SQL, loadActivePartner, loadPremium, premiumConsultsUsed, VISITED_SQL } from "@/lib/businessServer";
import { followupFee, followupState, lastFollowupDay, type FirstVisit } from "@/lib/followup";

/**
 * POST /api/business/leads
 * A patient asks a PARTNER hospital for an appointment or an online consult.
 * The patient's name/phone reach that hospital only because `consent === true` is sent and stored
 * (the table also enforces it). Consult tier (premium vs free) is decided here, never by the client.
 */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`lead:${ip}`, 10, 30 * 60_000)) {
    return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.consent !== true) {
    return NextResponse.json(
      { error: "Please tick the consent box so we can share your details with the hospital." },
      { status: 400 }
    );
  }

  const kind = body.kind === "online_consult" ? "online_consult" : "appointment";
  const user = await getServerAuthUser();
  if (kind === "online_consult" && !user) {
    return NextResponse.json({ error: "Please sign in to talk to a doctor online." }, { status: 401 });
  }

  const facilityId = cleanText(body.facilityId, 80);
  const partner = facilityId ? await loadActivePartner(facilityId) : null;
  if (!partner) {
    return NextResponse.json(
      { error: "This hospital is not a SehatSaarthi partner yet, so it can't take bookings in the app. You can still call them directly." },
      { status: 404 }
    );
  }
  if (kind === "online_consult" && !partner.accepts_online_consults) {
    return NextResponse.json({ error: "This hospital does not take online consults." }, { status: 400 });
  }

  const name = cleanText(body.name || user?.fullName, 80);
  const phone = normalizeIndianMobile(String(body.phone ?? user?.phone ?? ""));
  if (name.length < 2) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!phone) return NextResponse.json({ error: "Please enter a valid 10-digit mobile number." }, { status: 400 });

  const preferredDate = cleanText(body.preferredDate, 12);
  if (preferredDate && !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
    return NextResponse.json({ error: "Invalid date." }, { status: 400 });
  }
  const department = cleanText(body.department, 80);
  const treatmentId = cleanText(body.treatmentId, 40);
  const reason = cleanText(body.reason, 400);

  const premium = user ? (await loadPremium(user.id)).active : false;
  // The hospital learns about the membership only when the patient agreed to the sentence that says so.
  const shared = premium && body.sharePremium === true;
  const offer = shared ? readOffer(partner.pct, partner.pct_on) : null;
  const premiumUsed = kind === "online_consult" && premium && user ? (await premiumConsultsUsed(user.id)) >= PREMIUM_CONSULTS_PER_MONTH : false;
  const terms = kind === "online_consult" ? consultTerms(premium && !premiumUsed) : null;

  const res = await queryDb<{ id: string; created_at: string }>(
    `INSERT INTO public.hospital_leads
       (facility_id, user_id, kind, patient_name, patient_phone, preferred_date, department, treatment_id, reason,
        consult_tier, consult_minutes, priority, consent_share, consent_text${offer ? ", discount_pct, discount_on" : ""})
     VALUES ($1, $2::uuid, $3, $4, $5, NULLIF($6,''), NULLIF($7,''), NULLIF($8,''), NULLIF($9,''),
        $10, $11, $12, TRUE, $13${offer ? ", $14, $15" : ""})
     RETURNING id::text, created_at::text;`,
    [
      partner.facility_id,
      user?.id ?? null,
      kind,
      name,
      phone,
      preferredDate,
      department,
      treatmentId,
      reason,
      terms?.tier ?? (shared ? "premium" : null),
      terms?.minutes ?? null,
      terms?.priority ?? (shared ? PREMIUM_VISIT_PRIORITY : 0),
      consentText(partner.display_name, shared),
      ...(offer ? [offer.pct, offer.on] : []),
    ]
  );
  if (!res.ok) {
    return NextResponse.json({ error: "Could not send your request right now. Please try again." }, { status: 503 });
  }

  let queuePosition: number | null = null;
  if (kind === "online_consult") {
    const q = await queryDb<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.hospital_leads
       WHERE facility_id = $1 AND kind = 'online_consult' AND status = 'new'
         AND (priority > $2 OR (priority = $2 AND created_at <= $3::timestamptz));`,
      [partner.facility_id, terms?.priority ?? 0, res.rows[0].created_at]
    );
    queuePosition = q.ok ? Number(q.rows[0]?.n ?? 1) : null;
  }

  return NextResponse.json({
    ok: true,
    id: res.rows[0].id,
    hospitalName: partner.display_name,
    kind,
    consult: terms,
    premiumUsed,
    offer,
    queuePosition,
  });
}

/** GET /api/business/leads: the signed-in patient's own requests (what they shared, with whom). */
export async function GET() {
  const user = await getServerAuthUser();
  if (!user) return NextResponse.json({ leads: [] });
  const [res, mine, premium] = await Promise.all([
    queryDb<FirstVisit & { facility_id: string; visited: boolean }>(
    `SELECT l.id::text, l.facility_id, l.kind, l.status, l.preferred_date, l.department, l.reason, l.consult_tier,
            l.consult_minutes, l.consent_text, l.created_at, p.display_name AS hospital_name, p.is_demo,
            to_jsonb(l)->>'discount_pct' AS discount_pct, to_jsonb(l)->>'discount_on' AS discount_on,
            to_jsonb(l)->>'visit_date' AS visit_date, to_jsonb(l)->>'visit_time' AS visit_time,
            ${FIRST_VISIT_SQL}, ${VISITED_SQL} AS visited
     FROM public.hospital_leads l JOIN public.partner_hospitals p ON p.facility_id = l.facility_id
     WHERE l.user_id = $1::uuid ORDER BY l.created_at DESC LIMIT 50;`,
    [user.id]
    ),
    queryDb<{ facility_id: string; stars: number; comment: string | null }>(
      `SELECT facility_id, stars, comment FROM public.hospital_ratings WHERE user_id = $1::uuid;`,
      [user.id]
    ),
    loadPremium(user.id),
  ]);
  const rated = new Map((mine.ok ? mine.rows : []).map((r) => [r.facility_id, { stars: r.stars, comment: r.comment }]));
  return NextResponse.json({
    leads: (res.ok ? res.rows : []).map(({ visited, has_followup, ...l }) => ({
      ...l,
      followup: {
        state: followupState({ ...l, has_followup }, premium.active),
        feeInr: l.fee_inr !== null && l.followup_pct !== null ? followupFee(l.fee_inr, l.followup_pct) : null,
        lastDay: l.visited_on ? lastFollowupDay(l.visited_on) : null,
      },
      can_rate: visited && mine.ok && user.role === "patient",
      my_rating: rated.get(l.facility_id) ?? null,
    })),
  });
}
