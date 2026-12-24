"use client";

import React from "react";
import { Lock } from "lucide-react";
import { activePlan } from "@/lib/business";
import { MonthFunnel } from "./MonthNumbers";
import { RatingsCard } from "./RatingsCard";
import type { SectionProps } from "./types";
import { card, inr, primaryBtn } from "./ui";

/** Numbers come from counted events and requests. With little data we say so instead of filling the gap. */
export function ReportsSection(p: SectionProps) {
  const { portal, biz, hi, go, mode } = p;
  const demand = biz.demand;
  const plus = activePlan(biz.partner) === "plus";
  const top = Math.max(1, ...(demand?.departments.map((d) => d.count) ?? [1]));
  const share = demand && demand.cityOpens > 0 ? Math.round((demand.yourOpens / demand.cityOpens) * 100) : null;
  const priced = new Set(portal.priceOverrides.filter((o) => o.room_type === "general").map((o) => o.procedure_id));
  const compare = portal.analytics.priceComparison.filter((c) => priced.has(c.procedureId));

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <MonthFunnel {...p} />
      <RatingsCard {...p} />

      {!demand ? (
        <section className={`${card} space-y-3`}>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Lock className="h-5 w-5 text-slate-500" /> {hi ? "शहर की मांग" : "What your city needs"}
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>{hi ? "मरीज़ कौन से विभाग सबसे ज़्यादा माँगते हैं" : "Which departments patients ask for most"}</li>
            <li>{hi ? "शहर में कितने लोगों ने आपको चुना" : "Your share of patients looking in your city"}</li>
            <li>{hi ? "मिलते-जुलते अस्पतालों के बीच आपकी कीमत" : "Your price next to similar hospitals"}</li>
          </ul>
          {mode === "hospital" && (
            <button type="button" onClick={() => go("plan")} className={primaryBtn}>{hi ? "Partner Plus देखें" : "See Partner Plus"}</button>
          )}
        </section>
      ) : (
        <>
          <section className={card}>
            <h2 className="text-lg font-bold text-slate-900">{hi ? "आपके शहर में मरीज़ क्या माँगते हैं" : "What patients in your city ask for"}</h2>
            <p className="mt-1 text-sm text-slate-600">{hi ? "पिछले 90 दिन के अनुरोध, बिना किसी नाम के" : "Requests in the last 90 days, with no names"}</p>
            {demand.departments.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">{hi ? "अभी पर्याप्त अनुरोध नहीं हैं।" : "Not enough requests yet."}</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {demand.departments.map((d) => (
                  <li key={d.name} className="grid grid-cols-[minmax(7rem,10rem)_1fr_2.5rem] items-center gap-3 text-sm">
                    <span className="font-semibold text-slate-800">{d.name}</span>
                    <span className="h-2.5 rounded-full bg-slate-100">
                      <span className="block h-full rounded-full bg-brand-700" style={{ width: `${Math.max(3, (d.count / top) * 100)}%` }} />
                    </span>
                    <span className="text-right font-bold tabular-nums text-slate-900">{d.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={card}>
            <h2 className="text-lg font-bold text-slate-900">{hi ? "शहर में आपका हिस्सा" : "Your share of the city"}</h2>
            {share === null ? (
              <p className="mt-3 text-sm text-slate-600">{hi ? "अभी आँकड़े नहीं हैं।" : "No numbers yet."}</p>
            ) : (
              <>
                <p className="mt-3 text-3xl font-extrabold tabular-nums text-slate-900">{share}%</p>
                <p className="text-sm text-slate-600">
                  {hi
                    ? `इस महीने शहर में अस्पतालों के पेज ${inr(demand.cityOpens)} बार खुले, जिनमें ${inr(demand.yourOpens)} आपके थे।`
                    : `Hospital pages in your city were opened ${inr(demand.cityOpens)} times this month. ${inr(demand.yourOpens)} were yours.`}
                </p>
              </>
            )}
          </section>

          <section className={card}>
            <h2 className="text-lg font-bold text-slate-900">{hi ? "आपकी कीमत और बाकी अस्पताल" : "Your price and other hospitals"}</h2>
            {compare.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">{hi ? "पहले अपनी कीमतें जोड़ें।" : "Add your own prices first."}</p>
            ) : (
              <table className="mt-3 w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2 font-semibold">{hi ? "इलाज" : "Treatment"}</th>
                    <th className="py-2 text-right font-semibold">{hi ? "आप" : "You"}</th>
                    <th className="py-2 text-right font-semibold">{hi ? "बीच की कीमत*" : "Middle price*"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {compare.map((c) => (
                    <tr key={c.procedureId}>
                      <td className="py-2.5 pr-2 font-semibold text-slate-800">{c.name}</td>
                      <td className="py-2.5 text-right font-bold tabular-nums text-slate-900">₹{inr(c.yourPrice)}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums text-slate-600">₹{inr(c.tierMedian)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-3 text-xs text-slate-500">
              {hi ? "*हमारे अनुमानों पर आधारित, असली कोटेशन नहीं।" : "*Based on our estimates, not real quotes."}
            </p>
          </section>
          {!plus && mode === "admin" && (
            <p className="text-xs text-slate-500">
              {hi ? "अस्पताल को शहर की रिपोर्ट सिर्फ़ Partner Plus में दिखती है।" : "The hospital itself sees the city report only on Partner Plus."}
            </p>
          )}
        </>
      )}
    </div>
  );
}
