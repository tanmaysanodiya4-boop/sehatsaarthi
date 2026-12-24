import type { BusinessPayload, Lead, PortalPayload } from "@/components/hospital/types";

/** Example hospital for the public sample dashboard. Every name and number here is made up, and the page says so. */
export function hospitalSample(now = Date.now()): { portal: PortalPayload; biz: BusinessPayload } {
  const ago = (hours: number) => new Date(now - hours * 3600_000).toISOString();
  const day = (days: number) => new Date(now + days * 86400_000).toISOString().slice(0, 10);
  const lead = (id: string, l: Partial<Lead>, hours: number): Lead => ({
    id,
    kind: "appointment",
    patient_name: "",
    patient_phone: "98••••••10",
    preferred_date: null,
    department: null,
    reason: null,
    consult_tier: null,
    consult_minutes: null,
    status: "new",
    ...l,
    consent_at: ago(hours),
    created_at: ago(hours),
  });

  return {
    portal: {
      user: { id: "sample", email: "", role: "sample" },
      facility: {
        id: "sample",
        name_display: "Example Hospital, Vidisha",
        phone: "07592 000000",
        website: null,
        address: null,
        provenance: "demo",
      },
      availability: { icu_beds_free: 3, general_beds_free: 14, er_status: "open", updated_at: ago(2) },
      alerts: [
        {
          alert_id: "s1", distance_km: 4.2, target_status: "accepted", reason: null, condition_type: "accident", notes_short: "",
          lat: 23.52, lng: 77.81, contact_phone: "", alert_status: "accepted", created_at: ago(30), expires_at: ago(29.8),
        },
      ],
      appointments: [],
      services: [
        { service: "emergency_24x7", available: true },
        { service: "icu", available: true },
        { service: "maternity", available: true },
        { service: "ct", available: false },
        { service: "dialysis", available: null },
      ],
      doctors: [
        { id: "d1", display_name: "Example Doctor A", specialty: "Orthopedics", qualification: "MBBS, MS", consultation_fee: 400 },
        { id: "d2", display_name: "Example Doctor B", specialty: "Gynecology", qualification: "MBBS, MD", consultation_fee: 400 },
      ],
      priceOverrides: [
        { procedure_id: "p1", procedure_name: "Cataract Surgery", room_type: "general", price_low: 14000, price_high: 20000, hbp_reference: null, deviation_flag: false },
        { procedure_id: "p2", procedure_name: "Normal Delivery", room_type: "general", price_low: 12000, price_high: 18000, hbp_reference: null, deviation_flag: false },
      ],
      treatments: [{ id: "p1", name: "Cataract Surgery", base_price: 17000 }],
      analytics: {
        priceComparison: [
          { procedureId: "p1", name: "Cataract Surgery", yourPrice: 17000, tierMedian: 18500 },
          { procedureId: "p2", name: "Normal Delivery", yourPrice: 15000, tierMedian: 14500 },
        ],
      },
    },
    biz: {
      partner: { plan: "plus", monthly_fee_inr: 14999, status: "active", is_demo: true, joined_at: ago(24 * 70) },
      leads: [
        lead("l1", { patient_name: "Example patient 1", department: "Orthopedics", preferred_date: day(1), reason: "Knee pain for 3 months" }, 3),
        lead("l2", { patient_name: "Example patient 2", kind: "online_consult", consult_tier: "premium", consult_minutes: 20, department: "General Medicine" }, 0.1),
        lead("l3", { patient_name: "Example patient 3", department: "Gynecology", preferred_date: day(2), status: "booked" }, 26),
        lead("l4", { patient_name: "Example patient 4", department: "Ophthalmology", status: "completed" }, 90),
      ],
      messages: [
        { id: "m1", subject: "Add our new CT machine", body: "We have a CT scan from this week.", status: "answered", reply: "Done. Patients can see it now.", created_at: ago(50) },
      ],
      stats: {
        now: { seen: 640, opened: 118, compared: 41, asked: 32, booked: 21 },
        prev: { seen: 510, opened: 96, compared: 30, asked: 24, booked: 15 },
      },
      demand: {
        cityOpens: 590,
        yourOpens: 118,
        departments: [
          { name: "Gynecology", count: 46 },
          { name: "Orthopedics", count: 38 },
          { name: "General Medicine", count: 31 },
          { name: "Ophthalmology", count: 17 },
        ],
      },
      payments: [
        { id: "x1", plan: "plus", amountInr: 14999, createdAt: ago(24 * 10) },
        { id: "x2", plan: "plus", amountInr: 14999, createdAt: ago(24 * 40) },
      ],
      averageFeeInr: 800,
    },
  };
}
