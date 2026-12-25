"use client";

import { useState } from "react";
import { CalendarDays, ExternalLink, HeartPulse, MapPin } from "lucide-react";
import { formatInr } from "@/components/CostCharts";
import { DIALYSIS_SOURCES, FAR_KM, dialysisMonth } from "@/lib/dialysis";
import type { RealCostResult } from "@/lib/realCost";

/** One dialysis bill hides the real burden, so this shows the whole month with travel and food. */
export function DialysisMonthCard({ result, government, hi }: { result: RealCostResult; government: boolean; hi: boolean }) {
  const [perWeek, setPerWeek] = useState<2 | 3>(3);
  const m = dialysisMonth(result, perWeek);
  const rows: Array<[string, number, number]> = [
    [hi ? "अस्पताल का बिल (जेनेरिक दवा के साथ)" : "Hospital bill, with generic medicines", m.hospital, m.monthHospital],
    [hi ? "आना-जाना" : "Travel, both ways", m.travel, m.monthTravel],
    [hi ? "खाना" : "Food", m.food, m.monthFood],
  ];
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <CalendarDays className="h-5 w-5 text-brand-700" />
          {hi ? "डायलिसिस का पूरे महीने का खर्च" : "What dialysis costs in a month"}
        </h2>
        <div role="group" aria-label={hi ? "हफ्ते में कितनी बार" : "Sessions a week"} className="flex gap-2">
          {([2, 3] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={perWeek === n}
              onClick={() => setPerWeek(n)}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold transition ${perWeek === n ? "bg-brand-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
            >
              {hi ? `हफ्ते में ${n} बार` : `${n} times a week`}
            </button>
          ))}
        </div>
      </div>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-600">
            <th className="py-2 font-semibold"><span className="sr-only">{hi ? "खर्च" : "Cost"}</span></th>
            <th className="py-2 pl-3 text-right align-bottom font-semibold">{hi ? "एक बार" : "One session"}</th>
            <th className="py-2 pl-3 text-right align-bottom font-semibold">{hi ? `महीना (${m.sessions} बार)` : `Month (${m.sessions} sessions)`}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, one, month]) => (
            <tr key={name} className="border-b border-slate-100">
              <td className="py-2.5 text-slate-700">{name}</td>
              <td className="py-2.5 pl-3 text-right align-top tabular-nums text-slate-700">{formatInr(one)}</td>
              <td className="py-2.5 pl-3 text-right align-top font-semibold tabular-nums text-slate-900">{formatInr(month)}</td>
            </tr>
          ))}
          <tr>
            <td className="pt-3 align-baseline font-bold text-slate-900">{hi ? "कुल" : "Total"}</td>
            <td className="pl-3 pt-3 text-right align-baseline font-bold tabular-nums text-slate-900">{formatInr(m.hospital + m.travel + m.food)}</td>
            <td className="pl-4 pt-3 text-right align-baseline text-lg font-extrabold tabular-nums text-brand-700 sm:text-xl">{formatInr(m.monthTotal)}</td>
          </tr>
        </tbody>
      </table>

      <p className="text-xs text-slate-600">
        {hi ? "हर बार एक चक्कर गिना है। ऊपर वाले असली खर्च में बाद की एक जांच का सफर भी जुड़ा है।" : "Each session counts one trip there and back. The real cost at the top also includes one later check-up trip."}
      </p>

      {result.distanceKm >= FAR_KM && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          <p>
            <strong>{hi ? "पहले अपने ज़िला अस्पताल में पूछिए।" : "Ask your own district hospital first."}</strong>{" "}
            {hi
              ? `सरकारी सूची में MP के सभी 52 ज़िलों में डायलिसिस केंद्र है, बीपीएल परिवार के लिए मुफ़्त। घर के पास जगह मिले तो महीने का ${formatInr(m.monthTravel)} तक आना-जाना बच सकता है।`
              : `The government list shows a working dialysis centre in all 52 MP districts it counts, free for BPL families. A place near home can save up to ${formatInr(m.monthTravel)} a month on travel.`}
          </p>
        </div>
      )}
      <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
        <HeartPulse className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <p>
          <strong>{hi ? "सफर या पैसे बचाने के लिए कोई डायलिसिस मत छोड़िए।" : "Never skip a session to save travel or money."}</strong>{" "}
          {hi ? "दिक्कत हो तो डॉक्टर को बताइए।" : "Tell the doctor if coming is hard."}
        </p>
      </div>

      {government && (
        <p className="text-sm text-slate-700">
          {hi
            ? "28 सितंबर 2026 की एक खबर के अनुसार MP के सरकारी मेडिकल कॉलेज में डायलिसिस बीपीएल मरीज़ों के लिए मुफ़्त होगा और बाकी को ₹200 देने होंगे। ऊपर अस्पताल का बिल हमारा अनुमान है, इसलिए अस्पताल से पूछ लीजिए।"
            : "A news report of 28 Sep 2026 says dialysis at MP government medical colleges will be free for BPL patients and ₹200 for others. Our hospital bill above is an estimate, so ask the hospital."}
        </p>
      )}
      <details className="text-xs text-slate-600">
        <summary className="cursor-pointer py-1 font-semibold">{hi ? "यह जानकारी कहां से है" : "Where this comes from"}</summary>
        <ul className="mt-1 space-y-1">
          {DIALYSIS_SOURCES.map((s) => (
            <li key={s.href}>
              <a href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 underline">
                {hi ? s.hi : s.en} <ExternalLink className="h-3 w-3" />
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
