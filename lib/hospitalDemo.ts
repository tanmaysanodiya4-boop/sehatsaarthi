import { planById, readOffer, type LeadStatus } from "@/lib/business";
import { addDays, FOLLOWUP_MAX_PCT, followupFee, followupState, indiaToday, type FollowupReport } from "@/lib/followup";
import { SAMPLE_REPORTS } from "@/lib/followupSample";
import type { BusinessPayload, Lead, PortalAlert, PortalPayload } from "@/components/hospital/types";

/**
 * The demo hospital anyone can open without a password. Everything works, but only in the visitor's own
 * browser: nothing is sent to the server or the database. Every name and number is made up.
 */
export interface DemoHospital {
  portal: PortalPayload;
  biz: BusinessPayload;
  /** Kept aside so the city report comes back when the visitor returns to Partner Plus. */
  cityReport: NonNullable<BusinessPayload["demand"]>;
}

const HOUR = 3600_000;
const HIDDEN_PHONE = "98••••••10";
let made = 0;
const newId = (kind: string) => `${kind}-${++made}`;

/** [name, department, reason, status, asked how many hours ago, day of the visit from today, time, fee paid] */
type LeadSeed = [name: string, department: string, reason: string, status: LeadStatus, hoursAgo: number, day?: number, time?: string, fee?: number];
const LEADS: LeadSeed[] = [
  ["Ramesh (example)", "Orthopedics", "Knee pain for 3 months, trouble on stairs", "new", 1, 1],
  ["Sunita (example)", "Gynecology", "7th month check-up", "new", 3, 2],
  ["Imran (example)", "General Medicine", "Fever for 4 days", "contacted", 6, 1],
  ["Kamla (example)", "Gynecology", "Wants to know the cost of a normal delivery", "booked", 22, 0, "11:30"],
  ["Deepak (example)", "Orthopedics", "Old wrist fracture still hurts", "booked", 30, 0, "16:00"],
  ["Meena (example)", "Gynecology", "First check-up", "booked", 26, 1, "10:30"],
  ["Harish (example)", "General Medicine", "Sugar check-up", "booked", 28, 1, "12:00"],
  ["Rekha (example)", "Orthopedics", "Back pain after a fall", "booked", 47, 3, "11:00"],
  ["Arjun (example)", "General Medicine", "Kidney patient, weak and dizzy", "completed", 40, 0, "10:00", 300],
  ["Savita (example)", "General Medicine", "Kidney patient, weak, feet are swollen", "completed", 320, -12, "11:00", 300],
  ["Mohan (example)", "Orthopedics", "Back pain", "completed", 260, -9, "12:30", 400],
  ["Lata (example)", "Gynecology", "Stomach pain", "completed", 170, -6, "10:30", 400],
  ["Farida (example)", "Orthopedics", "Shoulder pain", "completed", 540, -20, "17:00", 400],
];

/** Requests that arrive when the visitor presses "New patient request". */
const NEXT_LEADS: Array<[string, string, string]> = [
  ["Asha (example)", "Orthopedics", "Fell yesterday, ankle is swollen"],
  ["Vikram (example)", "General Medicine", "Cough for 2 weeks"],
  ["Pooja (example)", "Gynecology", "First pregnancy check-up"],
  ["Gopal (example)", "Ophthalmology", "Wants a cataract operation this month"],
];

function makeLead(name: string, department: string, reason: string, status: LeadStatus, at: number, date: string | null): Lead {
  return {
    id: newId("lead"),
    kind: "appointment",
    patient_name: name,
    patient_phone: HIDDEN_PHONE,
    preferred_date: date,
    department,
    reason,
    consult_tier: null,
    consult_minutes: null,
    discount_pct: null,
    discount_on: null,
    consent_at: new Date(at).toISOString(),
    status,
    created_at: new Date(at).toISOString(),
    visit_date: null,
    visit_time: null,
    visited_on: null,
    fee_inr: null,
    followup_pct: null,
    followup_of: null,
    followup_report: null,
    first_visit: null,
  };
}

/** A Premium patient coming back to show the doctor what changed. */
function makeFollowup(first: Lead, report: FollowupReport, at: number, wants: string): Lead {
  return {
    ...makeLead(first.patient_name, first.department ?? "", report.note, "new", at, wants),
    consult_tier: "premium",
    followup_of: first.id,
    followup_pct: first.followup_pct,
    fee_inr: followupFee(first.fee_inr ?? 0, first.followup_pct ?? FOLLOWUP_MAX_PCT),
    followup_report: report,
    first_visit: { visited_on: first.visited_on, fee_inr: first.fee_inr },
  };
}

function makeAlert(condition: string, km: number, at: number, target = "pending"): PortalAlert {
  return {
    alert_id: newId("alert"),
    distance_km: km,
    target_status: target,
    reason: null,
    condition_type: condition,
    notes_short: "",
    lat: 23.5251,
    lng: 77.8081,
    contact_phone: HIDDEN_PHONE,
    alert_status: target === "pending" ? "open" : target,
    created_at: new Date(at).toISOString(),
    expires_at: new Date(at + 15 * 60_000).toISOString(),
  };
}

/** A Premium patient who asked for a visit while this discount was on. */
const asPremium = (lead: Lead, offer: BusinessPayload["offer"]): Lead => ({ ...lead, consult_tier: "premium", discount_pct: offer?.pct ?? null, discount_on: offer?.on ?? null });

/** The funnel always agrees with the list of requests on screen. */
function withCounts(biz: BusinessPayload): BusinessPayload {
  const booked = biz.leads.filter((l) => l.status === "booked" || l.status === "completed").length;
  return { ...biz, stats: { ...biz.stats, now: { ...biz.stats.now, asked: biz.leads.length, booked } } };
}

export function newDemoHospital(now = Date.now()): DemoHospital {
  const plus = planById("plus")!;
  const ago = (hours: number) => new Date(now - hours * HOUR).toISOString();
  const online: Lead = {
    ...makeLead("Rahul (example)", "General Medicine", "Wants a doctor's advice today", "new", now - 0.1 * HOUR, null),
    kind: "online_consult",
    consult_tier: "premium",
    consult_minutes: 20,
  };
  const today = indiaToday(now);
  const past = LEADS.map(([name, dept, why, status, hours, ahead, time, fee]): Lead => {
    const date = ahead === undefined ? null : addDays(today, ahead);
    const lead = makeLead(name, dept, why, status, now - hours * HOUR, date);
    if (status === "booked") return { ...lead, visit_date: date, visit_time: time ?? null };
    if (status === "completed") return { ...lead, visit_date: date, visit_time: time ?? null, visited_on: date, fee_inr: fee ?? null, followup_pct: FOLLOWUP_MAX_PCT };
    return lead;
  });
  const first = (name: string) => past.find((l) => l.patient_name.startsWith(name))!;
  const followups: Lead[] = [
    { ...makeFollowup(first("Savita"), { ...SAMPLE_REPORTS, feeling: "better", note: "Should I keep taking the same medicine?" }, now - 20 * HOUR, today), status: "booked", visit_date: today, visit_time: "13:00" },
    makeFollowup(first("Mohan"), { before: [], after: [], feeling: "same", note: "Pain comes back when I lift weight" }, now - 2 * HOUR, addDays(today, 1)),
  ];
  const offer = { pct: 10, on: "consultation" as const };
  const cityReport = {
    cityOpens: 480,
    yourOpens: 96,
    departments: [
      { name: "Gynecology", count: 46 },
      { name: "Orthopedics", count: 38 },
      { name: "General Medicine", count: 31 },
      { name: "Ophthalmology", count: 17 },
    ],
  };

  return {
    cityReport,
    portal: {
      user: { id: "demo", email: "", role: "hospital_staff" },
      facility: { id: "demo", name_display: "Demo Hospital, Vidisha", phone: "07592 000000", website: null, address: null, provenance: "demo" },
      availability: { icu_beds_free: 3, general_beds_free: 14, er_status: "open", updated_at: ago(2) },
      alerts: [makeAlert("accident", 4.2, now - 30 * HOUR, "accepted"), makeAlert("breathing", 6.8, now - 75 * HOUR, "declined")],
      appointments: [],
      services: [
        { service: "emergency_24x7", available: true },
        { service: "icu", available: true },
        { service: "maternity", available: true },
        { service: "xray", available: true },
        { service: "ct", available: false },
        { service: "dialysis", available: null },
      ],
      doctors: [
        { id: "d1", display_name: "Example Doctor A", specialty: "Orthopedics", qualification: "MBBS, MS", consultation_fee: 400 },
        { id: "d2", display_name: "Example Doctor B", specialty: "Gynecology", qualification: "MBBS, MD", consultation_fee: 400 },
        { id: "d3", display_name: "Example Doctor C", specialty: "General Medicine", qualification: "MBBS, MD", consultation_fee: 300 },
      ],
      priceOverrides: [
        { procedure_id: "p1", procedure_name: "Cataract Surgery", room_type: "general", price_low: 14000, price_high: 20000, hbp_reference: null, deviation_flag: false },
        { procedure_id: "p2", procedure_name: "Normal Delivery", room_type: "general", price_low: 12000, price_high: 18000, hbp_reference: null, deviation_flag: false },
      ],
      treatments: [
        { id: "p1", name: "Cataract Surgery", base_price: 18500 },
        { id: "p2", name: "Normal Delivery", base_price: 14500 },
        { id: "p3", name: "C-Section Delivery", base_price: 38000 },
        { id: "p4", name: "Fracture Treatment", base_price: 26000 },
        { id: "p5", name: "Appendix Operation", base_price: 42000 },
      ],
      analytics: {
        priceComparison: [
          { procedureId: "p1", name: "Cataract Surgery", yourPrice: 17000, tierMedian: 18500 },
          { procedureId: "p2", name: "Normal Delivery", yourPrice: 15000, tierMedian: 14500 },
        ],
      },
    },
    biz: withCounts({
      partner: { plan: plus.id, monthly_fee_inr: plus.monthlyFeeInr, status: "active", is_demo: true, joined_at: ago(24 * 70) },
      leads: [online, ...followups, ...past].map((l) => (l.patient_name.startsWith("Sunita") ? asPremium(l, offer) : l)),
      messages: [
        { id: "m1", subject: "Add our new CT machine", body: "We will have a CT scan from next week.", status: "answered", reply: "Good news. Turn on CT scan in Beds & details when it is ready.", created_at: ago(50) },
      ],
      stats: {
        now: { seen: 520, opened: 96, compared: 24, asked: 0, booked: 0 },
        prev: { seen: 430, opened: 71, compared: 19, asked: 9, booked: 6 },
      },
      demand: cityReport,
      payments: [
        { id: "x1", plan: plus.id, amountInr: plus.monthlyFeeInr, createdAt: ago(24 * 10) },
        { id: "x2", plan: plus.id, amountInr: plus.monthlyFeeInr, createdAt: ago(24 * 40) },
      ],
      averageFeeInr: 370,
      offer,
      followupPct: FOLLOWUP_MAX_PCT,
      ratings: {
        avg: 4.4,
        count: 5,
        recent: [
          { stars: 5, comment: "Doctor listened well and explained everything.", created_at: ago(20) },
          { stars: 4, comment: "Good treatment, but waited 40 minutes.", created_at: ago(70) },
          { stars: 5, comment: null, created_at: ago(150) },
          { stars: 3, comment: "Billing counter was slow.", created_at: ago(240) },
          { stars: 5, comment: "Staff was kind to my mother.", created_at: ago(380) },
        ],
      },
    }),
  };
}

/** A finished visit whose follow-up is still open. */
export function canComeBack(d: DemoHospital, now = Date.now()): Lead | undefined {
  return d.biz.leads.find((l) => followupState({ ...l, has_followup: d.biz.leads.some((n) => n.followup_of === l.id && n.status !== "closed") }, true, indiaToday(now)) === "ready");
}

/** What the "test" buttons do: a patient asks for a visit, comes back, or an emergency starts nearby. */
export function demoArrival(d: DemoHospital, kind: "request" | "emergency" | "followup", now = Date.now()): DemoHospital {
  if (kind === "emergency") {
    const next = d.portal.alerts.length % 2 === 0 ? makeAlert("cardiac", 2.6, now) : makeAlert("accident", 3.4, now);
    return { ...d, portal: { ...d.portal, alerts: [next, ...d.portal.alerts] } };
  }
  if (kind === "followup") {
    const first = canComeBack(d, now);
    if (!first) return d;
    const report: FollowupReport = { ...SAMPLE_REPORTS, feeling: "better", note: "Please look at my new report" };
    return { ...d, biz: withCounts({ ...d.biz, leads: [makeFollowup(first, report, now, addDays(indiaToday(now), 1)), ...d.biz.leads] }) };
  }
  const [name, dept, why] = NEXT_LEADS[d.biz.leads.length % NEXT_LEADS.length];
  const visit = makeLead(name, dept, why, "new", now, addDays(indiaToday(now), 1));
  // Every second new patient is a Premium member.
  const lead = d.biz.leads.length % 2 === 0 ? asPremium(visit, d.biz.offer) : visit;
  return { ...d, biz: withCounts({ ...d.biz, leads: [lead, ...d.biz.leads] }) };
}

/** An emergency that nobody answers runs out, as it does in the real dashboard. */
export function demoExpire(d: DemoHospital, now = Date.now()): DemoHospital {
  const late = (a: PortalAlert) => a.target_status === "pending" && Date.parse(a.expires_at) <= now;
  if (!d.portal.alerts.some(late)) return d;
  const alerts = d.portal.alerts.map((a) => (late(a) ? { ...a, target_status: "expired", alert_status: "expired" } : a));
  return { ...d, portal: { ...d.portal, alerts } };
}

/** The same actions as POST /api/portal, applied to the demo only. */
export function demoPortalAction(d: DemoHospital, body: Record<string, unknown>, now = Date.now()): DemoHospital {
  const p = d.portal;
  const at = new Date(now).toISOString();
  const set = (portal: Partial<PortalPayload>): DemoHospital => ({ ...d, portal: { ...p, ...portal } });

  switch (body.action) {
    case "accept_alert":
    case "decline_alert": {
      const to = body.action === "accept_alert" ? "accepted" : "declined";
      return set({ alerts: p.alerts.map((a) => (a.alert_id === body.alertId ? { ...a, target_status: to, alert_status: to } : a)) });
    }
    case "update_availability":
      return set({
        availability: {
          icu_beds_free: Number(body.icuBedsFree) || 0,
          general_beds_free: Number(body.generalBedsFree) || 0,
          er_status: body.erStatus as "open" | "busy" | "diverted",
          updated_at: at,
        },
      });
    case "update_profile":
      if (body.toggleService) {
        return set({ services: p.services.map((s) => (s.service === body.toggleService ? { ...s, available: Boolean(body.toggleAvailable) } : s)) });
      }
      return set({ facility: p.facility && { ...p.facility, phone: String(body.phone ?? ""), website: String(body.website ?? "") } });
    case "add_portal_demo_doctor":
      return set({
        doctors: [
          ...p.doctors,
          { id: newId("doctor"), display_name: String(body.displayName), specialty: String(body.specialty), qualification: "", consultation_fee: Number(body.fee) || 0 },
        ],
      });
    case "upsert_price_override": {
      const treatment = p.treatments.find((t) => t.id === body.procedureId);
      if (!treatment) return d;
      const low = Number(body.priceLow);
      const high = Number(body.priceHigh);
      const row = { procedure_id: treatment.id, procedure_name: treatment.name, room_type: String(body.roomType), price_low: low, price_high: high, hbp_reference: null, deviation_flag: false };
      const same = (o: { procedure_id: string; room_type: string }) => o.procedure_id === row.procedure_id && o.room_type === row.room_type;
      return set({
        priceOverrides: [row, ...p.priceOverrides.filter((o) => !same(o))],
        analytics: {
          priceComparison: [
            { procedureId: treatment.id, name: treatment.name, yourPrice: (low + high) / 2, tierMedian: treatment.base_price },
            ...p.analytics.priceComparison.filter((c) => c.procedureId !== treatment.id),
          ],
        },
      });
    }
    default:
      return d;
  }
}

/** The same actions as POST and PATCH /api/portal/business, applied to the demo only. */
export function demoBusinessAction(d: DemoHospital, body: Record<string, unknown>, now = Date.now()): DemoHospital {
  const b = d.biz;
  const at = new Date(now).toISOString();

  if (body.leadId) {
    const status = body.status as LeadStatus;
    const leads = b.leads.map((l): Lead => {
      if (l.id !== body.leadId) return l;
      if (status === "booked" && body.visitDate) return { ...l, status, visit_date: String(body.visitDate), visit_time: String(body.visitTime || "") || null };
      if (status !== "completed") return { ...l, status };
      return {
        ...l,
        status,
        visited_on: l.visited_on ?? indiaToday(now),
        fee_inr: l.followup_of || body.feeInr === undefined ? l.fee_inr : Number(body.feeInr),
        followup_pct: l.followup_of || l.visited_on ? l.followup_pct : b.followupPct,
      };
    });
    return { ...d, biz: withCounts({ ...b, leads }) };
  }
  if (body.action === "choose_plan") {
    const plan = planById(String(body.plan));
    if (!plan) return { ...d, biz: { ...b, partner: b.partner && { ...b.partner, status: "paused" }, demand: null, offer: null, followupPct: null } };
    return {
      ...d,
      biz: {
        ...b,
        partner: { plan: plan.id, monthly_fee_inr: plan.monthlyFeeInr, status: "active", is_demo: true, joined_at: b.partner?.joined_at ?? at },
        demand: plan.id === "plus" ? d.cityReport : null,
        payments: [{ id: newId("pay"), plan: plan.id, amountInr: plan.monthlyFeeInr, createdAt: at }, ...b.payments],
      },
    };
  }
  if (body.action === "set_followup") return { ...d, biz: { ...b, followupPct: body.on === true ? Number(body.pct) : null } };
  if (body.action === "set_discount") return { ...d, biz: { ...b, offer: readOffer(body.pct, body.on) } };
  if (body.subject) {
    const message = { id: newId("msg"), subject: String(body.subject), body: String(body.body), status: "open", reply: null, created_at: at };
    return { ...d, biz: { ...b, messages: [message, ...b.messages] } };
  }
  return d;
}
