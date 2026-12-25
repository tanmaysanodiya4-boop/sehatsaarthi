import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit } from "@/lib/authSecurity";
import { cleanText, PREMIUM_VISIT_PRIORITY } from "@/lib/business";
import { FIRST_VISIT_SQL, loadActivePartner, loadPremium } from "@/lib/businessServer";
import { cleanValues, FOLLOWUP_DAYS, followupConsent, followupFee, followupState, indiaToday, isDay, lastFollowupDay, type Feeling, type FirstVisit, type FollowupReport } from "@/lib/followup";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * POST /api/business/followups: a Premium patient asks to see the same hospital again within 21 days.
 * The fee comes from the first visit on the server, never from the browser. Report values reach the
 * hospital only with the consent sent here; the photo of the report never leaves the phone.
 */
export async function POST(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) return fail("Please sign in first.", 401);
  if (user.role === "hospital_staff") return fail("Only patients can ask for a follow-up.", 403);
  if (!checkActionRateLimit(`followup:${user.id}`, 10, 30 * 60_000)) return fail("Too many requests. Please try again later.", 429);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (body.consent !== true) return fail("Please tick the consent box so we can share this with the hospital.", 400);
  const leadId = cleanText(body.leadId, 40);
  const date = cleanText(body.preferredDate, 12);
  if (!/^[0-9a-f-]{36}$/i.test(leadId)) return fail("Visit not found.", 404);

  const report: FollowupReport = {
    before: cleanValues(body.before),
    after: cleanValues(body.after),
    feeling: ["better", "same", "worse"].includes(String(body.feeling)) ? (body.feeling as Feeling) : null,
    note: cleanText(body.note, 400),
  };
  const withReports = report.before.length > 0 && report.after.length > 0;
  if (!withReports && !report.feeling) return fail("Add both reports, or tell the doctor how you feel now.", 400);
  if (!withReports) {
    // One report alone shows no change, and the consent sentence did not mention it.
    report.before = [];
    report.after = [];
  }

  const [found, premium] = await Promise.all([
    queryDb<FirstVisit & { facility_id: string; patient_name: string; patient_phone: string; department: string | null }>(
      `SELECT l.facility_id, l.patient_name, l.patient_phone, l.department, l.kind, l.status, ${FIRST_VISIT_SQL}
         FROM public.hospital_leads l WHERE l.id = $1::uuid AND l.user_id = $2::uuid;`,
      [leadId, user.id]
    ),
    loadPremium(user),
  ]);
  if (!found.ok) return fail("Could not send your request right now. Please try again.", 503);
  const first = found.rows[0];
  if (!first) return fail("Visit not found.", 404);

  const today = indiaToday();
  const state = followupState(first, premium.active, today);
  if (state === "premium") return fail("Follow-up visits are for Premium members.", 403);
  if (state === "used") return fail("You have already used the follow-up for this visit.", 409);
  if (state === "late") return fail(`A follow-up is possible for ${FOLLOWUP_DAYS} days after the visit. Please ask for a new appointment.`, 409);
  if (state === "none") return fail("This visit has no follow-up price.", 409);
  if (!isDay(date) || date < today || date > lastFollowupDay(first.visited_on!)) {
    return fail(`Please choose a day from today to ${lastFollowupDay(first.visited_on!)}.`, 400);
  }

  const partner = await loadActivePartner(first.facility_id);
  if (!partner) return fail("This hospital is not taking requests in the app right now. Please call them.", 404);

  const fee = followupFee(first.fee_inr!, first.followup_pct!);
  const res = await queryDb<{ id: string }>(
    `INSERT INTO public.hospital_leads
       (facility_id, user_id, kind, patient_name, patient_phone, preferred_date, department, reason, consult_tier, priority,
        consent_share, consent_text, followup_of, followup_pct, fee_inr, followup_report)
     VALUES ($1, $2::uuid, 'appointment', $3, $4, $5, $6, NULLIF($7, ''), 'premium', $8, TRUE, $9, $10::uuid, $11, $12, $13::jsonb)
     ON CONFLICT DO NOTHING RETURNING id::text;`,
    [first.facility_id, user.id, first.patient_name, first.patient_phone, date, first.department, report.note, PREMIUM_VISIT_PRIORITY,
      followupConsent(partner.display_name, withReports), leadId, first.followup_pct, fee, JSON.stringify(report)]
  );
  if (!res.ok) return fail("Could not send your request right now. Please try again.", 503);
  if (res.rows.length === 0) return fail("You have already used the follow-up for this visit.", 409);
  return NextResponse.json({ ok: true, id: res.rows[0].id, feeInr: fee, hospitalName: partner.display_name });
}
