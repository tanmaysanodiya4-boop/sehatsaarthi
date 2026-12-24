import type { PortalPayload } from "./types";

export const card = "rounded-xl border border-slate-200 bg-white p-5 sm:p-6";
/** A card whose content runs edge to edge, such as a table */
export const panel = "overflow-hidden rounded-xl border border-slate-200 bg-white";
export const primaryBtn =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50";
export const quietBtn =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
export const input =
  "min-h-[46px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200 disabled:opacity-60";

/** Demo and admin numbers are hidden ("98••••••10") and cannot be called. */
export const canCall = (phone: string) => !phone.includes("•");

export const inr = (n: number) => Math.round(Number.isFinite(n) ? n : 0).toLocaleString("en-IN");

export function agoText(iso: string | null | undefined, hi: boolean): string {
  if (!iso) return hi ? "अभी" : "just now";
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 2) return hi ? "अभी" : "just now";
  if (mins < 60) return hi ? `${mins} मिनट पहले` : `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hi ? `${hrs} घंटे पहले` : `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return hi ? `${days} दिन पहले` : `${days} ${days === 1 ? "day" : "days"} ago`;
}

export const dateText = (iso: string, hi: boolean) =>
  new Date(iso).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" });

/** "26 Dec", from a YYYY-MM-DD date */
export const shortDay = (day: string, hi: boolean) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short" });

export const openAlerts = (p: PortalPayload) =>
  p.alerts.filter((a) => a.target_status === "pending" && a.alert_status === "open");
