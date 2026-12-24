import type { DiscountOn, LeadStatus, PremiumOffer } from "@/lib/business";

export interface PortalAlert {
  alert_id: string;
  distance_km: number;
  target_status: string;
  reason: string | null;
  condition_type: string;
  notes_short: string;
  lat: number;
  lng: number;
  contact_phone: string;
  alert_status: string;
  created_at: string;
  expires_at: string;
}

export interface PortalPayload {
  user: { id: string; email: string; role: string };
  adminView?: boolean;
  facility: {
    id: string;
    name_display: string;
    phone: string | null;
    website: string | null;
    address: string | null;
    provenance: string;
  } | null;
  availability: {
    icu_beds_free: number;
    general_beds_free: number;
    er_status: "open" | "busy" | "diverted";
    updated_at: string;
  } | null;
  alerts: PortalAlert[];
  appointments: Array<{
    id: string;
    patient_name: string;
    phone: string;
    specialty: string;
    preferred_time: string;
    status: string;
    notes: string | null;
    created_at: string;
  }>;
  services: Array<{ service: string; available: boolean | null }>;
  doctors: Array<{
    id: string;
    display_name: string;
    specialty: string;
    qualification: string;
    consultation_fee: number;
  }>;
  priceOverrides: Array<{
    procedure_id: string;
    procedure_name: string;
    room_type: string;
    price_low: number;
    price_high: number;
    hbp_reference: number | null;
    deviation_flag: boolean;
  }>;
  treatments: Array<{ id: string; name: string; base_price: number }>;
  analytics: {
    priceComparison: Array<{ procedureId: string; name: string; yourPrice: number; tierMedian: number }>;
  };
}

export interface Lead {
  id: string;
  kind: "appointment" | "online_consult";
  patient_name: string;
  patient_phone: string;
  preferred_date: string | null;
  department: string | null;
  reason: string | null;
  consult_tier: "premium" | "free" | null;
  consult_minutes: number | null;
  /** The Premium discount this patient was promised. */
  discount_pct: number | null;
  discount_on: DiscountOn | null;
  consent_at: string;
  status: LeadStatus;
  created_at: string;
}

export interface MonthStats {
  seen: number;
  opened: number;
  compared: number;
  asked: number;
  booked: number;
}

export interface BusinessPayload {
  adminView?: boolean;
  partner: { plan: string; monthly_fee_inr: number; status: string; is_demo: boolean; joined_at: string } | null;
  leads: Lead[];
  messages: Array<{ id: string; subject: string; body: string; status: string; reply: string | null; created_at: string }>;
  stats: { now: MonthStats; prev: MonthStats };
  demand: { cityOpens: number; yourOpens: number; departments: Array<{ name: string; count: number }> } | null;
  payments: Array<{ id: string; plan: string; amountInr: number; createdAt: string }>;
  averageFeeInr: number | null;
  offer: PremiumOffer | null;
  ratings: { avg: number; count: number; recent: Array<{ stars: number; comment: string | null; created_at: string }> };
}

export type DashTab = "home" | "requests" | "emergency" | "details" | "prices" | "reports" | "plan" | "help";

/** "admin" can look and correct facts, but never answers a patient. */
export type DashMode = "hospital" | "admin";

export interface SectionProps {
  portal: PortalPayload;
  biz: BusinessPayload;
  mode: DashMode;
  hi: boolean;
  busy: boolean;
  go: (tab: DashTab) => void;
  savePortal: (payload: Record<string, unknown>, done: string) => Promise<boolean>;
  saveBusiness: (method: "POST" | "PATCH", payload: Record<string, unknown>, done: string) => Promise<boolean>;
}
