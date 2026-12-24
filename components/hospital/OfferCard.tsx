"use client";

import React, { useState } from "react";
import { Crown } from "lucide-react";
import { activePlan, DISCOUNT_STEPS, offerText, type DiscountOn } from "@/lib/business";
import type { SectionProps } from "./types";
import { card, primaryBtn, quietBtn } from "./ui";

/** The hospital decides the discount. It is only for Premium patients who ask through our site. */
export function OfferCard({ biz, hi, mode, busy, go, saveBusiness }: SectionProps) {
  const [pct, setPct] = useState(biz.offer?.pct ?? 0);
  const [on, setOn] = useState<DiscountOn>(biz.offer?.on ?? "consultation");
  const plan = activePlan(biz.partner);
  const same = pct === (biz.offer?.pct ?? 0) && (pct === 0 || on === (biz.offer?.on ?? "consultation"));
  const chip = (active: boolean) =>
    `min-h-[44px] rounded-xl border px-4 text-sm font-bold disabled:opacity-60 ${active ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-slate-800"}`;

  return (
    <section className={`${card} xl:col-span-2`}>
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
        <Crown className="h-5 w-5 text-amber-600" aria-hidden /> {hi ? "Premium मरीज़ों के लिए छूट" : "Discount for Premium patients"}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {hi
          ? "आप तय करें। यह सिर्फ़ उन Premium सदस्यों को मिलती है जो हमारी साइट से अपॉइंटमेंट माँगते हैं।"
          : "You decide. Only Premium members who ask for a visit through our site get it."}
      </p>
      {!plan ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold text-slate-800">{hi ? "इसके लिए पार्टनर प्लान चाहिए।" : "This needs a Partner plan."}</p>
          {mode === "hospital" && <button type="button" onClick={() => go("plan")} className={quietBtn}>{hi ? "प्लान देखें" : "See plans"}</button>}
        </div>
      ) : mode === "admin" ? (
        <p className="mt-4 text-sm font-bold text-slate-900">{biz.offer ? offerText(biz.offer, hi) : hi ? "अभी कोई छूट नहीं" : "No discount now"}</p>
      ) : (
        <div className="mt-4 space-y-4">
          <div role="group" aria-label={hi ? "कितनी छूट" : "How much"} className="flex flex-wrap gap-2">
            {DISCOUNT_STEPS.map((n) => (
              <button key={n} type="button" disabled={busy} aria-pressed={pct === n} onClick={() => setPct(n)} className={chip(pct === n)}>
                {n === 0 ? (hi ? "छूट नहीं" : "None") : `${n}%`}
              </button>
            ))}
          </div>
          {pct > 0 && (
            <div role="group" aria-label={hi ? "किस पर" : "On what"} className="flex flex-wrap gap-2">
              {([["consultation", "Doctor's fee", "डॉक्टर की फ़ीस"], ["bill", "Hospital bill", "अस्पताल का बिल"]] as const).map(([id, en, h]) => (
                <button key={id} type="button" disabled={busy} aria-pressed={on === id} onClick={() => setOn(id)} className={chip(on === id)}>{hi ? h : en}</button>
              ))}
            </div>
          )}
          <button
            type="button"
            disabled={busy || same}
            className={primaryBtn}
            onClick={() => saveBusiness("POST", { action: "set_discount", pct, on }, pct === 0 ? (hi ? "छूट बंद हो गई।" : "Discount stopped.") : hi ? "छूट सेव हो गई। Premium मरीज़ों को दिखेगी।" : "Discount saved. Premium patients can see it.")}
          >
            {hi ? "छूट सेव करें" : "Save discount"}
          </button>
          <p className="text-xs text-slate-500">
            {hi ? "जिन मरीज़ों ने पहले ही माँग लिया, उन्हें पुरानी छूट ही मिलेगी।" : "Patients who already asked keep the discount they were shown."}
          </p>
        </div>
      )}
    </section>
  );
}
