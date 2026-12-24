import React from "react";
import { Star } from "lucide-react";
import { TRUST_MIN_RATINGS, TRUST_MIN_STARS } from "@/lib/business";
import type { SectionProps } from "./types";
import { agoText, card } from "./ui";

const Stars = ({ n }: { n: number }) => (
  <span className="flex" aria-label={`${n}/5`} role="img">
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} aria-hidden className={`h-4 w-4 ${i <= Math.round(n) ? "fill-amber-400 text-amber-500" : "text-slate-300"}`} />)}
  </span>
);

/** What patients said after their visit. The hospital can read it but cannot edit or hide it. */
export function RatingsCard({ biz, hi }: Pick<SectionProps, "biz" | "hi">) {
  const { avg, count, recent } = biz.ratings;
  return (
    <section className={card}>
      <h2 className="text-lg font-bold text-slate-900">{hi ? "मरीज़ों की रेटिंग" : "What patients say"}</h2>
      {count === 0 ? (
        <p className="mt-3 text-sm text-slate-600">
          {hi ? "अभी कोई रेटिंग नहीं। मरीज़ आने के बाद “मरीज़ आ गए” दबाएँ, फिर वे रेटिंग दे सकते हैं।" : "No ratings yet. Press “Patient came” after a visit, then the patient can rate you."}
        </p>
      ) : (
        <>
          <p className="mt-3 flex flex-wrap items-center gap-3">
            <span className="text-3xl font-extrabold tabular-nums text-slate-900">{avg.toFixed(1)}</span>
            <Stars n={avg} />
            <span className="text-sm font-semibold text-slate-600">{hi ? `${count} मरीज़` : `${count} ${count === 1 ? "patient" : "patients"}`}</span>
          </p>
          <ul className="mt-3 max-h-80 divide-y divide-slate-100 overflow-y-auto pr-1">
            {recent.map((r, i) => (
              <li key={i} className="py-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <Stars n={r.stars} />
                  <span className="text-xs text-slate-500">{agoText(r.created_at, hi)}</span>
                </div>
                {r.comment && <p className="mt-1 text-slate-800">“{r.comment}”</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
        {hi
          ? `रेटिंग हटाई नहीं जा सकती। ${TRUST_MIN_RATINGS} या ज़्यादा रेटिंग के बाद औसत ${TRUST_MIN_STARS} से नीचे गया तो भरोसेमंद टैग हट जाता है।`
          : `Ratings cannot be removed. With ${TRUST_MIN_RATINGS} or more ratings, an average below ${TRUST_MIN_STARS} takes the trusted tag away.`}
      </p>
    </section>
  );
}
