"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Lock } from "lucide-react";
import { activePlan, PARTNER_PLANS, patientsToCover, planById } from "@/lib/business";
import type { SectionProps } from "./types";
import { card, inr, primaryBtn } from "./ui";

const VALUE_KEY = "sehat_patient_value";

/** The hospital's month: who saw it, who asked, who came, and whether the plan earned its fee. */
export function MonthFunnel({ biz, hi, go, mode }: Pick<SectionProps, "biz" | "hi" | "go" | "mode">) {
  const { now, prev } = biz.stats;
  const plan = activePlan(biz.partner);
  const rows = [
    { key: "seen", en: "Saw your name in search", hi: "खोज में आपका नाम देखा", now: now.seen, prev: prev.seen },
    { key: "opened", en: "Opened your page", hi: "आपका पेज खोला", now: now.opened, prev: prev.opened },
    { key: "asked", en: "Asked for a visit", hi: "अपॉइंटमेंट माँगा", now: now.asked, prev: prev.asked },
    { key: "booked", en: "Booked", hi: "बुक हुए", now: now.booked, prev: prev.booked },
  ];
  const max = Math.max(1, ...rows.map((r) => r.now));

  return (
    <section className={card}>
      <h2 className="text-lg font-bold text-slate-900">{hi ? "पिछले 30 दिन" : "Last 30 days"}</h2>
      <ul className="mt-4 space-y-4">
        {rows.map((r) => {
          const locked = !plan && (r.key === "asked" || r.key === "booked") && r.now === 0;
          const diff = r.now - r.prev;
          return (
            <li key={r.key}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-slate-700">{hi ? r.hi : r.en}</span>
                {locked ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                    <Lock className="h-3.5 w-3.5" aria-hidden /> {hi ? "प्लान चाहिए" : "Needs a plan"}
                  </span>
                ) : (
                  <span className="text-right">
                    <span className="text-xl font-extrabold tabular-nums text-slate-900">{r.now.toLocaleString("en-IN")}</span>
                    {r.prev > 0 && (
                      <span className="ml-2 text-xs font-semibold text-slate-500">
                        {diff === 0
                          ? hi ? "पहले जितना" : "same as before"
                          : `${diff > 0 ? "+" : "−"}${Math.abs(diff)} ${hi ? "पिछले महीने से" : "vs month before"}`}
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
                {!locked && (
                  <div
                    className="h-full rounded-full bg-brand-700 transition-[width] duration-700"
                    style={{ width: `${r.now === 0 ? 0 : Math.max(1.5, (r.now / max) * 100)}%` }}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {!plan && mode === "hospital" && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50 p-4">
          <p className="max-w-md text-sm text-slate-800">
            {now.opened > 0
              ? hi
                ? `${now.opened} बार मरीज़ों ने आपका पेज खोला, पर ऐप से अपॉइंटमेंट नहीं माँग सके।`
                : `Patients opened your page ${now.opened} times, but could not ask for a visit in the app.`
              : hi
                ? "प्लान लेने पर मरीज़ ऐप से सीधे अपॉइंटमेंट माँग सकेंगे।"
                : "With a plan, patients can ask you for a visit straight from the app."}
          </p>
          <button type="button" onClick={() => go("plan")} className={primaryBtn}>
            {hi ? "प्लान देखें" : "See plans"} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </section>
  );
}

/** Does the fixed fee pay for itself? The hospital sets the value, we only do the sum. */
export function WorthIt({ biz, hi }: Pick<SectionProps, "biz" | "hi">) {
  const plan = planById(activePlan(biz.partner)) ?? PARTNER_PLANS[0];
  const paying = Boolean(activePlan(biz.partner));
  const [value, setValue] = useState(String(biz.averageFeeInr ?? 400));

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VALUE_KEY);
      if (saved) setValue(saved);
    } catch {
      // Private mode: the default is fine
    }
  }, []);

  const v = Number(value);
  const need = patientsToCover(plan.monthlyFeeInr, v);
  const booked = biz.stats.now.booked;
  const earned = booked * (Number.isFinite(v) ? v : 0);

  return (
    <section className={card}>
      <h2 className="text-lg font-bold text-slate-900">{hi ? "क्या प्लान फ़ायदे का है?" : "Is the plan worth it?"}</h2>
      <label className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-700">
        {hi ? "एक नए मरीज़ से औसत कमाई" : "You earn from one new patient, on average"}
        <span className="flex items-center rounded-xl border border-slate-300 bg-white pl-3 text-slate-900 focus-within:border-brand-700">
          ₹
          <input
            type="number"
            min={1}
            inputMode="numeric"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              try {
                window.localStorage.setItem(VALUE_KEY, e.target.value);
              } catch {
                // Not saved in private mode
              }
            }}
            className="min-h-[44px] w-24 rounded-xl bg-transparent px-2 text-base font-bold tabular-nums outline-none"
          />
        </span>
      </label>
      {need === null ? (
        <p className="mt-4 text-sm text-slate-600">{hi ? "एक रकम भरें।" : "Enter an amount."}</p>
      ) : (
        <>
          <p className="mt-4 text-2xl font-extrabold text-slate-900">
            {hi ? `महीने में ${need} मरीज़` : `${need} patients a month`}
          </p>
          <p className="text-sm text-slate-600">
            {hi
              ? `${plan.nameHi} (₹${inr(plan.monthlyFeeInr)}) की फ़ीस निकालने के लिए।`
              : `cover the ${plan.nameEn} fee of ₹${inr(plan.monthlyFeeInr)}.`}
          </p>
          {paying && (
            <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-700">
              {hi ? "अब तक" : "So far"}: {booked} {hi ? "बुक" : "booked"} × ₹{inr(v)} ={" "}
              <strong className="text-slate-900">₹{inr(earned)}</strong>
              {earned >= plan.monthlyFeeInr && (
                <span className="ml-2 inline-flex items-center gap-1 font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> {hi ? "फ़ीस निकल गई" : "fee covered"}
                </span>
              )}
            </p>
          )}
        </>
      )}
      <p className="mt-3 text-xs text-slate-500">
        {hi ? "यह अनुमान है। रकम आप तय करते हैं।" : "An estimate. You set the amount."}
      </p>
    </section>
  );
}
