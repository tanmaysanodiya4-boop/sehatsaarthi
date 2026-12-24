import { readOffer, type LeadStatus } from "@/lib/business";
import { indiaToday, isDay } from "@/lib/followup";
import type { BusinessPayload, Lead, PortalPayload } from "./types";

/** One patient in the register. `plan` marks an old request that came through the plan page, which has fewer steps. */
export type Visit = Lead & { plan?: boolean };

const PLAN_STATUS: Record<string, LeadStatus> = { pending: "new", confirmed: "booked", declined: "closed", completed: "completed" };
/** The same step in the words the plan-page table uses. */
export const TO_PLAN_STATUS: Partial<Record<LeadStatus, string>> = { booked: "confirmed", completed: "completed", closed: "declined" };

/** Every patient of this hospital in one list, whichever page they came from. */
export function allVisits(portal: PortalPayload, biz: BusinessPayload): Visit[] {
  const fromPlan: Visit[] = portal.appointments.map((a) => ({
    id: a.id,
    plan: true,
    kind: "appointment",
    patient_name: a.patient_name,
    patient_phone: a.phone,
    preferred_date: isDay(a.preferred_time.slice(0, 10)) ? a.preferred_time.slice(0, 10) : null,
    department: a.specialty,
    reason: [a.preferred_time, a.notes].filter(Boolean).join(". ") || null,
    consult_tier: null,
    consult_minutes: null,
    discount_pct: null,
    discount_on: null,
    consent_at: null,
    status: PLAN_STATUS[a.status] ?? "new",
    created_at: a.created_at,
    visit_date: null,
    visit_time: null,
    visited_on: null,
    fee_inr: null,
    followup_pct: null,
    followup_of: null,
    followup_report: null,
    first_visit: null,
  }));
  return [...biz.leads, ...fromPlan];
}

export const isWaiting = (v: Visit) => v.status === "new" || v.status === "contacted";

/** The day a booked or finished visit belongs to. */
export const visitDay = (v: Visit) => (v.status === "completed" ? v.visited_on : null) ?? v.visit_date ?? v.preferred_date;

const byTime = (a: Visit, b: Visit) => `${visitDay(a) ?? "9999"} ${a.visit_time ?? "99"}`.localeCompare(`${visitDay(b) ?? "9999"} ${b.visit_time ?? "99"}`);

export function sortVisits(list: Visit[], group: "waiting" | "booked" | "done"): Visit[] {
  if (group === "booked") return [...list].sort(byTime);
  if (group === "done") return [...list].sort((a, b) => (visitDay(b) ?? b.created_at).localeCompare(visitDay(a) ?? a.created_at));
  // Members first, then whoever has waited longest.
  return [...list].sort((a, b) => Number(b.consult_tier === "premium") - Number(a.consult_tier === "premium") || a.created_at.localeCompare(b.created_at));
}

export const isToday = (v: Visit, today = indiaToday()) => (v.status === "booked" || v.status === "completed") && visitDay(v) === today;

/** The fee to suggest when a patient has come: the doctor's fee, less the Premium discount promised on it. */
export function suggestedFee(v: Visit, portal: PortalPayload, biz: BusinessPayload): number | null {
  const doctor = portal.doctors.find((d) => d.specialty.toLowerCase() === (v.department ?? "").toLowerCase());
  const fee = doctor?.consultation_fee || biz.averageFeeInr;
  if (!fee) return null;
  const offer = readOffer(v.discount_pct, v.discount_on);
  return Math.round(offer?.on === "consultation" ? (fee * (100 - offer.pct)) / 100 : fee);
}
