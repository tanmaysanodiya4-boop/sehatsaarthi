"use client";

import React from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Check, Minus } from "lucide-react";
import { compareReports, type Change, type FollowupReport } from "@/lib/followup";

const WORDS: Record<Change, { en: string; hi: string; tone: "good" | "watch" | "plain" }> = {
  "now-outside": { en: "Now outside normal", hi: "अब सामान्य से बाहर", tone: "watch" },
  further: { en: "Further from normal", hi: "सामान्य से और दूर", tone: "watch" },
  same: { en: "No change", hi: "कोई बदलाव नहीं", tone: "plain" },
  closer: { en: "Closer to normal", hi: "सामान्य के पास", tone: "good" },
  "now-normal": { en: "Now normal", hi: "अब सामान्य", tone: "good" },
  changed: { en: "Check range on paper", hi: "काग़ज़ पर सीमा देखें", tone: "plain" },
  normal: { en: "Normal both times", hi: "दोनों बार सामान्य", tone: "plain" },
  "only-new": { en: "New test", hi: "नई जाँच", tone: "plain" },
  "only-first": { en: "Not tested again", hi: "दोबारा जाँच नहीं", tone: "plain" },
};
const TONE = { good: "text-emerald-700", watch: "text-amber-900", plain: "text-slate-600" };
const FEELING = { better: ["Better than before", "पहले से बेहतर"], same: ["Same as before", "पहले जैसा"], worse: ["Worse than before", "पहले से ख़राब"] };

/** Two reports side by side. It says how each number moved; the doctor says what that means. */
export function ReportChange({ report, hi }: { report: FollowupReport; hi: boolean }) {
  const rows = compareReports(report.before, report.after);
  const num = (n: number | null) => (n === null ? "–" : n.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
  return (
    <div className="space-y-3">
      {report.feeling && (
        <p className="text-sm text-slate-700">
          {hi ? "मरीज़ कहते हैं:" : "Patient says:"} <strong className="text-slate-900">{FEELING[report.feeling][hi ? 1 : 0]}</strong>
        </p>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-[13px] sm:text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                <th scope="col" className="py-2 pl-3 pr-1 font-semibold">{hi ? "जाँच" : "Test"}</th>
                <th scope="col" className="px-1.5 py-2 text-right sm:px-3 font-semibold">{hi ? "पहली" : "First"}</th>
                <th scope="col" className="px-1.5 py-2 text-right sm:px-3 font-semibold">{hi ? "नई" : "New"}</th>
                <th scope="col" className="py-2 pl-1 pr-2 font-semibold sm:px-3">{hi ? "बदलाव" : "Change"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const w = WORDS[r.change];
                const Icon = w.tone === "watch" ? AlertTriangle : r.change === "normal" || r.change === "now-normal" ? Check : r.before === null || r.after === null || r.before === r.after ? Minus : r.after > r.before ? ArrowUp : ArrowDown;
                return (
                  <tr key={r.name}>
                    <th scope="row" className="py-2 pl-3 pr-1 font-semibold text-slate-900">
                      {r.name}
                      {r.unit && <span className="block text-xs font-normal text-slate-500">{r.unit}</span>}
                    </th>
                    <td className="px-1.5 py-2 text-right sm:px-3 tabular-nums text-slate-700">{num(r.before)}</td>
                    <td className="px-1.5 py-2 text-right sm:px-3 font-bold tabular-nums text-slate-900">{num(r.after)}</td>
                    <td className={`py-2 pl-1 pr-2 text-xs font-bold sm:px-3 ${TONE[w.tone]}`}>
                      <span className="inline-flex items-center gap-1"><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> {hi ? w.hi : w.en}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
