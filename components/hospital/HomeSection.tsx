"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Lock } from "lucide-react";
import { activePlan, PARTNER_PLANS, patientsToCover, planById } from "@/lib/business";
import type { SectionProps } from "./types";
import { agoText, card, inr, openAlerts, primaryBtn } from "./ui";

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

export function HomeSection(p: SectionProps) {
  const { portal, biz, hi, go, mode } = p;
  const alerts = openAlerts(portal).length;
  const waiting = biz.leads.filter((l) => l.status === "new");
  const oldest = waiting.reduce<string | null>((min, l) => (!min || l.created_at < min ? l.created_at : min), null);
  const bedsAt = portal.availability?.updated_at;
  const bedsOld = !bedsAt || Date.now() - new Date(bedsAt).getTime() > 24 * 3600_000;
  const plan = activePlan(biz.partner);

  const todo = [
    alerts > 0 && {
      tab: "emergency" as const,
      urgent: true,
      en: `${alerts} emergency ${alerts === 1 ? "patient needs" : "patients need"} an answer`,
      hi: `${alerts} इमरजेंसी मरीज़ जवाब का इंतज़ार कर रहे हैं`,
    },
    waiting.length > 0 && {
      tab: "requests" as const,
      urgent: false,
      en: `Call ${waiting.length} new ${waiting.length === 1 ? "patient" : "patients"} (oldest ${agoText(oldest, false)})`,
      hi: `${waiting.length} नए मरीज़ को कॉल करें (सबसे पुराना ${agoText(oldest, true)})`,
    },
    bedsOld && {
      tab: "details" as const,
      urgent: false,
      en: bedsAt ? `Update free beds (last ${agoText(bedsAt, false)})` : "Tell patients how many beds are free",
      hi: bedsAt ? `खाली बेड अपडेट करें (पिछला ${agoText(bedsAt, true)})` : "बताएँ कितने बेड खाली हैं",
    },
    !portal.facility?.phone && {
      tab: "details" as const,
      urgent: false,
      en: "Add your phone number so patients can call",
      hi: "अपना फ़ोन नंबर जोड़ें ताकि मरीज़ कॉल कर सकें",
    },
    portal.priceOverrides.length === 0 && {
      tab: "prices" as const,
      urgent: false,
      en: "Add your real prices. Patients see estimates until you do",
      hi: "अपनी असली कीमतें जोड़ें। तब तक मरीज़ अनुमान देखते हैं",
    },
    !plan && mode === "hospital" && {
      tab: "plan" as const,
      urgent: false,
      en: "Let patients ask for a visit from the app",
      hi: "मरीज़ों को ऐप से अपॉइंटमेंट माँगने दें",
    },
  ].filter((t) => t !== false);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1.35fr_1fr]">
      <div className="space-y-5">
        <section className={card}>
          <h2 className="text-lg font-bold text-slate-900">{hi ? "अभी क्या करना है" : "What to do now"}</h2>
          {todo.length === 0 ? (
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-5 w-5" /> {hi ? "सब हो गया है।" : "All done for now."}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {todo.map((t) => (
                <li key={t.en}>
                  <button
                    type="button"
                    onClick={() => go(t.tab)}
                    className="flex min-h-[52px] w-full items-center gap-3 py-2 text-left text-sm font-semibold text-slate-800 hover:text-brand-700"
                  >
                    <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${t.urgent ? "bg-red-600" : "bg-brand-700"}`} />
                    <span className={`flex-1 ${t.urgent ? "font-extrabold text-red-700" : ""}`}>{hi ? t.hi : t.en}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <MonthFunnel {...p} />
      </div>
      <WorthIt biz={biz} hi={hi} />
    </div>
  );
}
