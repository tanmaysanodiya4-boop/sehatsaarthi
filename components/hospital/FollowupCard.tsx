"use client";

import React, { useState } from "react";
import { Repeat } from "lucide-react";
import { activePlan } from "@/lib/business";
import { FOLLOWUP_DAYS, FOLLOWUP_MAX_PCT, FOLLOWUP_STEPS, followupFee, followupText } from "@/lib/followup";
import type { SectionProps } from "./types";
import { card, inr, primaryBtn, quietBtn } from "./ui";

/** The hospital decides whether Premium patients can come back at a lower fee, and how low. */
export function FollowupCard({ biz, hi, mode, busy, go, saveBusiness }: SectionProps) {
  const [pct, setPct] = useState<number | null>(biz.followupPct);
  const example = biz.averageFeeInr ?? 500;
  const chip = (on: boolean) => `min-h-[44px] rounded-lg border px-4 text-sm font-bold disabled:opacity-60 ${on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-slate-800"}`;

  return (
    <section className={card}>
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
        <Repeat className="h-5 w-5 text-brand-700" aria-hidden /> {hi ? "Premium मरीज़ों का फ़ॉलो-अप" : "Follow-up visits for Premium patients"}
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-slate-600">
        {hi
          ? `इलाज के बाद मरीज़ ${FOLLOWUP_DAYS} दिन के अंदर वही डॉक्टर को दोबारा दिखा सकते हैं, पहली फ़ीस के ज़्यादा से ज़्यादा ${FOLLOWUP_MAX_PCT}% में। नई जाँच, इलाज या दवा का पैसा आप अलग लेते हैं।`
          : `After treatment, a patient can show the same department again within ${FOLLOWUP_DAYS} days, for at most ${FOLLOWUP_MAX_PCT}% of the first fee. You charge separately for new tests, treatment or medicine.`}
      </p>
      {!activePlan(biz.partner) ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold text-slate-800">{hi ? "इसके लिए पार्टनर प्लान चाहिए।" : "This needs a Partner plan."}</p>
          {mode === "hospital" && <button type="button" onClick={() => go("plan")} className={quietBtn}>{hi ? "प्लान देखें" : "See plans"}</button>}
        </div>
      ) : mode === "admin" ? (
        <p className="mt-4 text-sm font-bold text-slate-900">{biz.followupPct === null ? (hi ? "अभी बंद है" : "Turned off now") : followupText(biz.followupPct, hi)}</p>
      ) : (
        <div className="mt-4 space-y-4">
          <div role="group" aria-label={hi ? "फ़ॉलो-अप की फ़ीस" : "Follow-up fee"} className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} aria-pressed={pct === null} onClick={() => setPct(null)} className={chip(pct === null)}>{hi ? "बंद" : "Off"}</button>
            {FOLLOWUP_STEPS.map((n) => (
              <button key={n} type="button" disabled={busy} aria-pressed={pct === n} onClick={() => setPct(n)} className={chip(pct === n)}>{n === 0 ? (hi ? "मुफ़्त" : "Free") : `${n}%`}</button>
            ))}
          </div>
          {pct !== null && (
            <p className="text-sm text-slate-800">
              {hi ? `पहली फ़ीस ₹${inr(example)} थी, तो फ़ॉलो-अप ` : `First fee ₹${inr(example)}, so the follow-up is `}
              <strong>{pct === 0 ? (hi ? "मुफ़्त" : "free") : `₹${inr(followupFee(example, pct))}`}</strong>
            </p>
          )}
          <button
            type="button"
            disabled={busy || pct === biz.followupPct}
            className={primaryBtn}
            onClick={() => saveBusiness("POST", { action: "set_followup", on: pct !== null, pct }, pct === null ? (hi ? "फ़ॉलो-अप बंद हो गया।" : "Follow-ups are off.") : hi ? "फ़ॉलो-अप सेव हो गया। मरीज़ों को दिखेगा।" : "Follow-up saved. Patients can see it.")}
          >
            {hi ? "फ़ॉलो-अप सेव करें" : "Save follow-up"}
          </button>
          <p className="text-xs text-slate-600">
            {hi ? "यह आगे आने वाले मरीज़ों पर लागू होगा। जो आ चुके हैं, उनका वादा वही रहेगा।" : "This applies to patients who come from now on. Those who already came keep what they were promised."}
          </p>
        </div>
      )}
    </section>
  );
}
