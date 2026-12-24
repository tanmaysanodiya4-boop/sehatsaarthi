"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ShieldCheck } from "lucide-react";
import { activePlan, FREE_LISTING, PARTNER_PLANS, planById, type PartnerPlanId } from "@/lib/business";
import { WorthIt } from "./MonthNumbers";
import type { SectionProps } from "./types";
import { card, dateText, inr, primaryBtn, quietBtn } from "./ui";

export function PlanSection({ biz, hi, mode, busy, saveBusiness, portal }: SectionProps) {
  const current = activePlan(biz.partner);
  const held = biz.partner?.status === "pending";
  const [picked, setPicked] = useState<PartnerPlanId | "free" | null>(null);
  const pickedPlan = planById(picked);
  const checkRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (picked) checkRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [picked]);

  const plans = [
    { id: "free" as const, name: hi ? FREE_LISTING.nameHi : FREE_LISTING.nameEn, fee: 0, pitch: hi ? FREE_LISTING.pitchHi : FREE_LISTING.pitchEn, features: hi ? FREE_LISTING.featuresHi : FREE_LISTING.featuresEn },
    ...PARTNER_PLANS.map((p) => ({ id: p.id, name: hi ? p.nameHi : p.nameEn, fee: p.monthlyFeeInr, pitch: hi ? p.pitchHi : p.pitchEn, features: hi ? p.featuresHi : p.featuresEn })),
  ];

  const pay = async () => {
    if (!picked) return;
    const done = picked === "free"
      ? hi ? "प्लान बंद हो गया। आपकी मुफ़्त लिस्टिंग चलती रहेगी।" : "Plan stopped. Your free listing stays."
      : hi ? "प्लान चालू हो गया। मरीज़ अब आपसे अपॉइंटमेंट माँग सकते हैं।" : "Your plan is on. Patients can now ask you for a visit.";
    if (await saveBusiness("POST", { action: "choose_plan", plan: picked }, done)) setPicked(null);
  };

  return (
    <div className="space-y-5">
      {held && (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm font-semibold text-amber-950">
          {hi ? "आपका प्लान हमारी टीम ने रोका है। Help में हमें लिखें।" : "Our team has put your plan on hold. Write to us from Help."}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((p) => {
          const isNow = (current ?? "free") === p.id;
          return (
            <section key={p.id} className={`flex flex-col rounded-2xl bg-white p-5 shadow-sm sm:p-6 ${isNow ? "border-2 border-brand-700" : "border border-slate-200"}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">{p.name}</h2>
                {isNow && <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-200">{hi ? "अभी" : "Now"}</span>}
              </div>
              <p className="mt-2 text-3xl font-extrabold tabular-nums text-slate-900">
                ₹{inr(p.fee)}<span className="text-sm font-semibold text-slate-500"> / {hi ? "महीना" : "month"}</span>
              </p>
              <p className="mt-2 text-sm text-slate-700">{p.pitch}</p>
              <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" /> {f}</li>
                ))}
              </ul>
              {mode === "hospital" && !isNow && !held && (
                <button type="button" onClick={() => setPicked(p.id)} className={`${p.id === "free" ? quietBtn : primaryBtn} mt-5 w-full`}>
                  {p.id === "free" ? (hi ? "प्लान बंद करें" : "Stop paying") : hi ? `${p.name} चुनें` : `Choose ${p.name}`}
                </button>
              )}
            </section>
          );
        })}
      </div>

      {picked && mode === "hospital" && (
        <section ref={checkRef} aria-live="polite" className="sehat-appear rounded-2xl border-2 border-brand-700 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">
            {pickedPlan ? (hi ? "भुगतान की जाँच" : "Check and pay") : hi ? "प्लान बंद करें?" : "Stop your plan?"}
          </h2>
          {pickedPlan ? (
            <dl className="mt-3 max-w-md space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-slate-600">{hi ? "अस्पताल" : "Hospital"}</dt><dd className="text-right font-semibold text-slate-900">{portal.facility?.name_display}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-600">{hi ? "प्लान" : "Plan"}</dt><dd className="font-semibold text-slate-900">{hi ? pickedPlan.nameHi : pickedPlan.nameEn}</dd></div>
              <div className="flex justify-between gap-4 border-t border-slate-100 pt-2"><dt className="text-slate-600">{hi ? "एक महीना" : "One month"}</dt><dd className="text-base font-extrabold tabular-nums text-slate-900">₹{inr(pickedPlan.monthlyFeeInr)}</dd></div>
            </dl>
          ) : (
            <p className="mt-2 text-sm text-slate-700">
              {hi ? "मरीज़ ऐप से नए अनुरोध नहीं भेज पाएँगे। आपका डैशबोर्ड और इमरजेंसी अलर्ट चलते रहेंगे।" : "Patients can no longer send you requests in the app. Your dashboard and emergency alerts stay."}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy} onClick={pay} className={primaryBtn}>
              {pickedPlan ? (hi ? `डेमो भुगतान: ₹${inr(pickedPlan.monthlyFeeInr)}` : `Pay ₹${inr(pickedPlan.monthlyFeeInr)} (demo)`) : hi ? "हाँ, बंद करें" : "Yes, stop it"}
            </button>
            <button type="button" disabled={busy} onClick={() => setPicked(null)} className={quietBtn}>{hi ? "वापस" : "Go back"}</button>
          </div>
          {pickedPlan && (
            <p className="mt-3 text-xs font-semibold text-amber-900">
              {hi ? "डेमो: कोई पैसा नहीं कटेगा और कार्ड की जानकारी नहीं माँगी जाएगी।" : "Demo: no money is taken and no card is asked for."}
            </p>
          )}
        </section>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <section className={card}>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-brand-700" /> {hi ? "पैसे से क्या नहीं मिलता" : "What money cannot buy here"}
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            <li>{hi ? "सबसे ऊपर की जगह। प्लान से सिर्फ़ थोड़ी बढ़त मिलती है, और ख़राब रेटिंग उसे हटा देती है।" : "The top spot. A plan gives only a small boost, and bad patient ratings take it away."}</li>
            <li>{hi ? "मरीज़ का नंबर, जब तक वह खुद सहमति न दे।" : "A patient's number, unless the patient agrees."}</li>
            <li>{hi ? "इमरजेंसी मरीज़। अलर्ट सबसे पास वाले को जाता है।" : "Emergency patients. Alerts go to the nearest hospitals."}</li>
          </ul>
          <p className="mt-3 border-t border-slate-100 pt-3 text-sm font-semibold text-slate-800">
            {hi ? "हम किसी मरीज़ पर कमीशन नहीं लेते।" : "We take no commission on any patient."}
          </p>
        </section>
        <section className={card}>
          <h2 className="text-lg font-bold text-slate-900">{hi ? "भुगतान (डेमो)" : "Payments (demo)"}</h2>
          {biz.payments.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">{hi ? "अभी कोई भुगतान नहीं।" : "No payments yet."}</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {biz.payments.map((x) => (
                <li key={x.id} className="flex justify-between gap-3 py-3">
                  <span className="text-slate-700">{dateText(x.createdAt, hi)} · {planById(x.plan)?.[hi ? "nameHi" : "nameEn"] ?? x.plan}</span>
                  <span className="font-bold tabular-nums text-slate-900">₹{inr(x.amountInr)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <WorthIt biz={biz} hi={hi} />
      </div>
    </div>
  );
}
