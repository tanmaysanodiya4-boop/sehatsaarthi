/**
 * Follow-up visits: a Premium patient goes back to the same hospital within 21 days to show the doctor
 * what changed, for at most 39% of the first fee. The doctor decides what the numbers mean; we only put
 * the two reports side by side. New treatment, tests or medicine are always charged separately.
 */
export const FOLLOWUP_DAYS = 21;
export const FOLLOWUP_MAX_PCT = 39;
export const FOLLOWUP_STEPS = [0, 10, 20, 30, 39] as const;

export function followupFee(firstFeeInr: number, pct: number): number {
  return Math.round((firstFeeInr * Math.min(FOLLOWUP_MAX_PCT, Math.max(0, pct))) / 100);
}

/** Today in India as YYYY-MM-DD, wherever the server or the phone is. */
export function indiaToday(now = Date.now()): string {
  return new Date(now).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days between two YYYY-MM-DD dates. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export const lastFollowupDay = (visitedOn: string) => addDays(visitedOn, FOLLOWUP_DAYS);

export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && addDays(v, 0) === v;
export const isClock = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** "11:30" as "11:30 am" */
export const clockText = (t: string) => new Date(`2000-01-01T${t}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

export interface FirstVisit {
  kind: string;
  status: string;
  followup_of: string | null;
  visited_on: string | null;
  fee_inr: number | null;
  followup_pct: number | null;
  has_followup: boolean;
}

export type FollowupState = "none" | "used" | "late" | "premium" | "ready";

/** "none": this visit has no follow-up price. "premium": it has one, but the patient is not a member yet. */
export function followupState(v: FirstVisit, isPremium: boolean, today = indiaToday()): FollowupState {
  if (v.kind !== "appointment" || v.status !== "completed" || v.followup_of) return "none";
  if (!v.visited_on || v.fee_inr === null || v.followup_pct === null) return "none";
  if (v.has_followup) return "used";
  if (today > lastFollowupDay(v.visited_on)) return "late";
  return isPremium ? "ready" : "premium";
}

export function followupText(pct: number, hi: boolean): string {
  if (pct === 0) return hi ? "फ़ॉलो-अप मुफ़्त" : "Free follow-up";
  return hi ? `फ़ॉलो-अप ${pct}% फ़ीस में` : `Follow-up at ${pct}% of the fee`;
}

/** The exact sentence the patient agrees to; stored with the request. */
export function followupConsent(hospital: string, withReports: boolean, hi = false): string {
  if (hi) {
    return `मैं अपना नाम, फ़ोन नंबर, Premium सदस्यता${withReports ? ", दोनों रिपोर्ट के ऊपर दिखे आँकड़े" : ""} और यह अनुरोध ${hospital} के साथ साझा करने की अनुमति देता/देती हूँ। सेहतसारथी और कुछ साझा नहीं करता।`;
  }
  return `I agree to share my name, phone number, Premium membership${withReports ? ", the values shown above from both reports" : ""} and this request with ${hospital}. SehatSaarthi shares nothing else.`;
}

/* ---- Two reports side by side ---- */

export interface ReportValue {
  name: string;
  value: number;
  unit: string;
  low: number | null;
  high: number | null;
}

export type Feeling = "better" | "same" | "worse";
export interface FollowupReport {
  before: ReportValue[];
  after: ReportValue[];
  feeling: Feeling | null;
  note: string;
}

const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const number = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

export function cleanValues(raw: unknown): ReportValue[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ReportValue[] = [];
  for (const r of raw.slice(0, 40) as Array<Record<string, unknown> | null>) {
    const name = text(r?.name, 60);
    const value = number(r?.value);
    if (!name || value === null || value < 0 || value > 1e7 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, value, unit: text(r?.unit, 16), low: number(r?.low), high: number(r?.high) });
  }
  return out;
}

export type Change = "normal" | "now-normal" | "closer" | "same" | "further" | "now-outside" | "changed" | "only-first" | "only-new";
export interface ChangeRow {
  name: string;
  unit: string;
  before: number | null;
  after: number | null;
  change: Change;
}

/** How far a value is outside its normal range. 0 when inside, null when the range is not known. */
function outside(v: number, low: number | null, high: number | null): number | null {
  if (low === null && high === null) return null;
  if (low !== null && v < low) return low - v;
  if (high !== null && v > high) return v - high;
  return 0;
}

const ORDER: Change[] = ["now-outside", "further", "same", "closer", "now-normal", "changed", "normal", "only-new", "only-first"];
const unitKey = (u: string) => u.toLowerCase().replace(/[\s.]/g, "");

/** What moved, worst first. Says only where a number stands against its range, never why. */
export function compareReports(before: ReportValue[], after: ReportValue[]): ChangeRow[] {
  const first = new Map(before.map((v) => [v.name.toLowerCase(), v]));
  const rows: ChangeRow[] = after.map((b) => {
    const a = first.get(b.name.toLowerCase());
    first.delete(b.name.toLowerCase());
    if (!a) return { name: b.name, unit: b.unit, before: null, after: b.value, change: "only-new" };
    const row = { name: b.name, unit: b.unit || a.unit, before: a.value, after: b.value };
    // Different units cannot be compared, so no verdict is given.
    if (a.unit && b.unit && unitKey(a.unit) !== unitKey(b.unit)) return { ...row, unit: `${a.unit} / ${b.unit}`, change: "changed" };
    const was = outside(a.value, a.low ?? b.low, a.high ?? b.high);
    const is = outside(b.value, b.low ?? a.low, b.high ?? a.high);
    if (was === null || is === null) return { ...row, change: a.value === b.value ? "same" : "changed" };
    if (was === 0 && is === 0) return { ...row, change: "normal" };
    if (was === 0) return { ...row, change: "now-outside" };
    if (is === 0) return { ...row, change: "now-normal" };
    return { ...row, change: is < was ? "closer" : is > was ? "further" : "same" };
  });
  for (const a of first.values()) rows.push({ name: a.name, unit: a.unit, before: a.value, after: null, change: "only-first" });
  return rows.sort((x, y) => ORDER.indexOf(x.change) - ORDER.indexOf(y.change));
}
