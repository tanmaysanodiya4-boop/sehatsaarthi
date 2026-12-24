"use client";

import React from "react";
import { ArrowRight, Siren } from "lucide-react";
import { activePlan } from "@/lib/business";
import { addDays, indiaToday } from "@/lib/followup";
import { conditionName } from "./EmergencySection";
import { Register } from "./Register";
import type { DashTab, SectionProps } from "./types";
import { agoText, openAlerts, panel } from "./ui";
import { allVisits, isToday, isWaiting, sortVisits, visitDay, type Visit } from "./visits";

/** The front desk's day: emergencies, who to call, who is coming, and what is free. */
export function HomeSection(p: SectionProps) {
  const { portal, biz, hi, go, mode } = p;
  const visits = allVisits(portal, biz);
  const alerts = openAlerts(portal);
  const today = indiaToday();
  const waiting = sortVisits(visits.filter(isWaiting), "waiting");
  // Someone who asked in the last two minutes is always in sight, whoever else is waiting.
  const justNow = (v: Visit) => Date.now() - Date.parse(v.created_at) < 120_000;
  const callList = [...waiting.filter(justNow), ...waiting.filter((v) => !justNow(v))].slice(0, 5);
  const dayList = visits.filter((v) => isToday(v, today));
  const came = dayList.filter((v) => v.status === "completed").length;
  // Those still to come first, in order of time, then those already seen.
  const todays = [...sortVisits(dayList.filter((v) => v.status === "booked"), "booked"), ...dayList.filter((v) => v.status === "completed")];
  const followups = visits.filter((v) => v.followup_of && (isWaiting(v) || v.status === "booked")).length;
  const beds = portal.availability;
  const bedsOld = !beds?.updated_at || Date.now() - Date.parse(beds.updated_at) > 24 * 3600_000;
  const plan = activePlan(biz.partner);
  const link = "inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand-700 hover:underline";

  const stats: Array<{ tab: DashTab; label: string; value: string; note: string; hot?: boolean }> = [
    { tab: "requests", label: hi ? "आज की विज़िट" : "Visits today", value: String(dayList.length), note: hi ? `${came} आ गए` : `${came} came so far` },
    { tab: "requests", label: hi ? "कॉल का इंतज़ार" : "Waiting for a call", value: String(waiting.length), note: waiting.length ? `${hi ? "सबसे पुराना" : "oldest"} ${agoText(waiting.reduce((a, b) => (a.created_at < b.created_at ? a : b)).created_at, hi)}` : hi ? "कोई नहीं" : "no one", hot: waiting.length > 0 },
    { tab: "requests", label: hi ? "फ़ॉलो-अप आने वाले" : "Follow-ups due", value: String(followups), note: biz.followupPct === null ? (hi ? "बंद है" : "turned off") : hi ? `फ़ीस का ${biz.followupPct}%` : `${biz.followupPct}% of the fee` },
    { tab: "details", label: hi ? "खाली बेड / ICU" : "Free beds / ICU", value: beds ? `${beds.general_beds_free} / ${beds.icu_beds_free}` : "–", note: beds ? agoText(beds.updated_at, hi) : hi ? "नहीं भरा" : "not filled", hot: bedsOld },
  ];

  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i);
    return { day, count: visits.filter((v) => v.status === "booked" && visitDay(v) === day).length };
  });
  const most = Math.max(1, ...week.map((d) => d.count));

  const todo = (
    [
      bedsOld && ["details", "Update free beds", "खाली बेड अपडेट करें"],
      !portal.facility?.phone && ["details", "Add your phone number", "अपना फ़ोन नंबर जोड़ें"],
      portal.priceOverrides.length === 0 && ["prices", "Add your real prices", "अपनी असली कीमतें जोड़ें"],
      !plan && mode === "hospital" && ["plan", "Let patients ask for a visit in the app", "मरीज़ों को ऐप से अपॉइंटमेंट माँगने दें"],
      plan && biz.followupPct === null && ["prices", "Turn on follow-up visits, so patients come back", "फ़ॉलो-अप चालू करें, ताकि मरीज़ वापस आएँ"],
    ] as Array<false | null | [DashTab, string, string]>
  ).filter((t): t is [DashTab, string, string] => Boolean(t));

  return (
    <div className="space-y-5">
      {alerts.length > 0 && (
        <button type="button" onClick={() => go("emergency")} className="flex w-full flex-wrap items-center gap-3 rounded-xl bg-red-700 px-5 py-4 text-left text-white hover:bg-red-800">
          <Siren className="h-6 w-6 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-extrabold">{conditionName(alerts[0].condition_type, hi)}, {alerts[0].distance_km} km</span>
            <span className="block text-sm">{alerts.length === 1 ? (hi ? "मरीज़ आपके जवाब का इंतज़ार कर रहा है" : "The patient is waiting for your answer") : hi ? `${alerts.length} मरीज़ जवाब का इंतज़ार कर रहे हैं` : `${alerts.length} patients are waiting for your answer`}</span>
          </span>
          <span className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-4 text-sm font-extrabold text-red-700">{hi ? "जवाब दें" : "Answer"} <ArrowRight className="h-4 w-4" /></span>
        </button>
      )}

      <section aria-label={hi ? "आज के आँकड़े" : "Today in numbers"} className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {stats.map((s) => (
          <button key={s.label} type="button" onClick={() => go(s.tab)} className="bg-white px-4 py-4 text-left hover:bg-slate-50 sm:px-5">
            <span className="block text-sm font-semibold text-slate-600">{s.label}</span>
            <span className="mt-1 block text-3xl font-bold tabular-nums tracking-tight text-slate-900">{s.value}</span>
            <span className={`mt-0.5 block text-xs font-semibold ${s.hot ? "text-amber-900" : "text-slate-600"}`}>{s.note}</span>
          </button>
        ))}
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_290px]">
        <div className="min-w-0 space-y-5">
          {waiting.length > 0 && (
            <section className={panel}>
              <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-1.5 min-h-[56px]">
                <h2 className="text-base text-slate-900">{hi ? "पहले इन्हें कॉल करें" : "Call these patients first"}</h2>
                {waiting.length > 5 && <button type="button" onClick={() => go("requests")} className={link}>{hi ? `सभी ${waiting.length}` : `All ${waiting.length}`} <ArrowRight className="h-4 w-4" /></button>}
              </header>
              <Register p={p} visits={callList} empty={null} />
            </section>
          )}
          <section className={panel}>
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-1.5 min-h-[56px]">
              <h2 className="text-base text-slate-900">{hi ? "आज के मरीज़" : "Today's patients"}</h2>
              <button type="button" onClick={() => go("requests")} className={link}>{hi ? "पूरा रजिस्टर" : "Full register"} <ArrowRight className="h-4 w-4" /></button>
            </header>
            <Register
              p={p}
              visits={todays}
              empty={plan
                ? hi ? "आज कोई विज़िट बुक नहीं है।" : "No visits booked for today."
                : hi ? "प्लान चालू होने पर ऐप से आए मरीज़ यहाँ दिखेंगे।" : "Patients who ask through the app show here once a plan is on."}
            />
          </section>
        </div>

        <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-1">
          <section className={`${panel} p-5`}>
            <h2 className="text-base text-slate-900">{hi ? "अगले 7 दिन" : "Next 7 days"}</h2>
            <ul className="mt-3 space-y-2">
              {week.map((d, i) => (
                <li key={d.day} className="grid grid-cols-[5.5rem_1fr_1.25rem] items-center gap-2 text-sm">
                  <span className={i === 0 ? "font-bold text-slate-900" : "text-slate-700"}>
                    {i === 0 ? (hi ? "आज" : "Today") : new Date(`${d.day}T00:00:00`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric" })}
                  </span>
                  <span className="h-2 rounded-full bg-slate-100">
                    {d.count > 0 && <span className="block h-full rounded-full bg-brand-700 transition-[width] duration-500" style={{ width: `${(d.count / most) * 100}%` }} />}
                  </span>
                  <span className="text-right font-bold tabular-nums text-slate-900">{d.count}</span>
                </li>
              ))}
            </ul>
          </section>

          {todo.length > 0 && (
            <section className={`${panel} p-5`}>
              <h2 className="text-base text-slate-900">{hi ? "बाकी काम" : "Still to set up"}</h2>
              <ul className="mt-1 divide-y divide-slate-100">
                {todo.map(([tab, en, h]) => (
                  <li key={en}>
                    <button type="button" onClick={() => go(tab)} className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2 text-left text-sm font-semibold text-slate-800 hover:text-brand-700">
                      {hi ? h : en} <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
