"use client";

import React, { useState } from "react";
import { CheckCircle2, MapPin, PhoneCall } from "lucide-react";
import type { SectionProps } from "./types";
import { agoText, canCall, card, quietBtn } from "./ui";

const CONDITION: Record<string, { en: string; hi: string }> = {
  cardiac: { en: "Heart / chest pain", hi: "दिल / सीने में दर्द" },
  accident: { en: "Accident / injury", hi: "दुर्घटना / चोट" },
  stroke: { en: "Stroke signs", hi: "स्ट्रोक के लक्षण" },
  breathing: { en: "Can't breathe", hi: "साँस नहीं आ रही" },
  maternity: { en: "Delivery / pregnancy", hi: "डिलीवरी / गर्भावस्था" },
  pregnancy: { en: "Delivery / pregnancy", hi: "डिलीवरी / गर्भावस्था" },
  other: { en: "Emergency", hi: "इमरजेंसी" },
};

export const conditionName = (c: string, hi: boolean) => CONDITION[c]?.[hi ? "hi" : "en"] ?? c.replace(/_/g, " ");

/** Free for every verified hospital: emergency alerts are never part of a paid plan. */
export function EmergencySection({ portal, hi, mode, busy, savePortal }: SectionProps) {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const name = (c: string) => conditionName(c, hi);
  const isOpen = (a: (typeof portal.alerts)[number]) => a.target_status === "pending" && a.alert_status === "open";
  const live = portal.alerts.filter(isOpen);
  const past = portal.alerts.filter((a) => !isOpen(a)).slice(0, 12);
  const result: Record<string, { en: string; hi: string }> = {
    accepted: { en: "You accepted", hi: "आपने स्वीकार किया" },
    declined: { en: "You declined", hi: "आपने मना किया" },
    expired: { en: "Time ran out", hi: "समय निकल गया" },
    pending: { en: "Ended", hi: "ख़त्म" },
  };

  return (
    <div className="space-y-5">
      {live.length === 0 ? (
        <section className={`${card} flex items-center gap-3`}>
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700" />
          <div>
            <p className="font-bold text-slate-900">{hi ? "अभी कोई इमरजेंसी नहीं" : "No emergency right now"}</p>
            <p className="text-sm text-slate-600">
              {hi ? "यह पेज खुला रखें। नया अलर्ट आते ही आवाज़ होगी।" : "Keep this page open. It makes a sound when a new alert comes."}
            </p>
          </div>
        </section>
      ) : (
        live.map((a) => (
          <section key={a.alert_id} className="space-y-4 rounded-2xl border-2 border-red-600 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-extrabold text-red-700">{name(a.condition_type)}</h2>
              <p className="text-sm font-bold text-slate-700">
                {a.distance_km} km · {Math.max(0, Math.ceil((new Date(a.expires_at).getTime() - Date.now()) / 60_000))}{" "}
                {hi ? "मिनट बाकी" : "min left"}
              </p>
            </div>
            {a.notes_short && <p className="text-sm text-slate-800">{a.notes_short}</p>}
            <div className="flex flex-wrap gap-2">
              {a.contact_phone?.trim() &&
                (mode === "hospital" && canCall(a.contact_phone) ? (
                  <a href={`tel:${a.contact_phone}`} className={quietBtn}><PhoneCall className="h-4 w-4" /> {a.contact_phone}</a>
                ) : (
                  <span className={quietBtn}><PhoneCall className="h-4 w-4" /> {a.contact_phone}</span>
                ))}
              {mode === "hospital" && (
                <a href={`https://www.google.com/maps?q=${a.lat},${a.lng}`} target="_blank" rel="noopener noreferrer" className={quietBtn}>
                  <MapPin className="h-4 w-4" /> {hi ? "नक्शे पर देखें" : "See on map"}
                </a>
              )}
            </div>
            {mode === "hospital" && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => savePortal({ action: "accept_alert", alertId: a.alert_id }, hi ? "मरीज़ स्वीकार किया।" : "Patient accepted. Get ready for them.")}
                  className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 text-base font-extrabold text-white disabled:opacity-50 sm:flex-none"
                >
                  <CheckCircle2 className="h-5 w-5" /> {hi ? "मरीज़ लें" : "Accept patient"}
                </button>
                <select
                  aria-label={hi ? "मना करने का कारण" : "Reason to decline"}
                  value={reasons[a.alert_id] ?? "no beds"}
                  onChange={(e) => setReasons((r) => ({ ...r, [a.alert_id]: e.target.value }))}
                  className="min-h-[52px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                >
                  <option value="no beds">{hi ? "बेड नहीं" : "No beds"}</option>
                  <option value="no specialist">{hi ? "डॉक्टर नहीं" : "No specialist"}</option>
                  <option value="diverted">{hi ? "इमरजेंसी बंद" : "Emergency closed"}</option>
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => savePortal({ action: "decline_alert", alertId: a.alert_id, reason: reasons[a.alert_id] ?? "no beds" }, hi ? "मना कर दिया।" : "Declined.")}
                  className="min-h-[52px] rounded-xl border border-red-300 bg-white px-5 text-sm font-bold text-red-700 disabled:opacity-50"
                >
                  {hi ? "मना करें" : "Decline"}
                </button>
              </div>
            )}
          </section>
        ))
      )}
      {past.length > 0 && (
        <section className={card}>
          <h2 className="text-lg font-bold text-slate-900">{hi ? "पिछले अलर्ट" : "Earlier alerts"}</h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {past.map((a) => (
              <li key={a.alert_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span className="font-semibold text-slate-800">{name(a.condition_type)} · {a.distance_km} km</span>
                <span className="text-slate-600">{result[a.target_status]?.[hi ? "hi" : "en"] ?? a.target_status} · {agoText(a.created_at, hi)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
