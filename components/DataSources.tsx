"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Database } from "lucide-react";
import { useDataTrust } from "@/lib/dataProvider";
import { useLang } from "@/lib/i18n";
import {
  costSourceNote,
  footerStatement,
  hbpSentence,
  facilitySentence,
  sourceTable,
  summarizeProvenance,
  type ProvenanceSummary,
  type TrustLevel,
} from "@/lib/provenance";

/** Provenance summary for the data actually loaded (live snapshot or JSON fallback). */
export function useProvenance(): ProvenanceSummary {
  const { mode, trustCounts, facilities, showDemoRatings } = useDataTrust();
  return useMemo(
    () =>
      summarizeProvenance({
        mode,
        ...trustCounts,
        hospitalVerifiedFacilities: facilities.filter(
          (f) => (f as { provenance?: string }).provenance === "hospital_verified"
        ).length,
        showDemoRatings,
      }),
    [mode, trustCounts, facilities, showDemoRatings]
  );
}

const TRUST_STYLES: Record<TrustLevel, string> = {
  Official: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  "Hospital-verified": "bg-emerald-50 text-emerald-800 ring-emerald-200",
  "Map data": "bg-sky-50 text-sky-800 ring-sky-200",
  Derived: "bg-slate-100 text-slate-700 ring-slate-200",
  Modeled: "bg-amber-50 text-amber-900 ring-amber-200",
  Demo: "bg-violet-50 text-violet-800 ring-violet-200",
  Synthetic: "bg-violet-50 text-violet-800 ring-violet-200",
};

type Variant = "footer" | "compact" | "cost" | "table";

/**
 * One provenance statement, everywhere.
 *  - footer:  the shared paragraph (footer)
 *  - compact: short card (Home, Compare, Find care) with a link to /trust#data-sources
 *  - cost:    formula note for the estimate on /cost
 *  - table:   full "Where do these numbers come from?" table (/trust)
 */
export function DataSources({ variant = "compact", className = "" }: { variant?: Variant; className?: string }) {
  const { lang } = useLang();
  const L = lang === "hi" ? "hi" : "en";
  const p = useProvenance();
  const { savedAt } = useDataTrust();

  if (variant === "footer") {
    return <p className={className}>{footerStatement(p, L)}</p>;
  }

  if (variant === "cost") {
    return <span className={className}>{costSourceNote(p, L)}</span>;
  }

  if (variant === "compact") {
    return (
      <section
        aria-label={L === "hi" ? "डेटा स्रोत" : "Data sources"}
        className={`rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-700 ${className}`}
      >
        <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-900">
          <Database className="h-4 w-4 text-brand-700" aria-hidden />
          <span>{L === "hi" ? "ये आंकड़े कहाँ से आते हैं?" : "Where do these numbers come from?"}</span>
        </div>
        <p>{footerStatement(p, L)}</p>
        <p className="mt-1 text-slate-600">
          {facilitySentence(p, L)} · {hbpSentence(p, L)}.{" "}
          <Link
            href="/trust#data-sources"
            className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            {L === "hi" ? "पूरी तालिका देखें" : "See the full table"}
          </Link>
        </p>
      </section>
    );
  }

  const rows = sourceTable(p);
  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="min-w-[720px] w-full text-left text-xs">
        <caption className="sr-only">Where do these numbers come from?</caption>
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-600">
          <tr>
            <th scope="col" className="px-3 py-2">Data element</th>
            <th scope="col" className="px-3 py-2">Source</th>
            <th scope="col" className="px-3 py-2">Trust level</th>
            <th scope="col" className="px-3 py-2 text-right">Count</th>
            <th scope="col" className="px-3 py-2">How it is used</th>
            <th scope="col" className="px-3 py-2">Known limits</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.element} className="align-top">
              <th scope="row" className="px-3 py-2 font-semibold text-slate-900">{r.element}</th>
              <td className="px-3 py-2 text-slate-700">{r.source}</td>
              <td className="px-3 py-2">
                <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${TRUST_STYLES[r.trust]}`}>
                  {r.trust}
                </span>
              </td>
              <td className="px-3 py-2 text-right font-mono text-slate-900">
                {r.count == null ? "—" : r.count.toLocaleString("en-IN")}
              </td>
              <td className="px-3 py-2 text-slate-700">{r.usage}</td>
              <td className="px-3 py-2 text-slate-600">{r.limits}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-slate-500">
        {p.mode === "live"
          ? savedAt
            ? `Counts are from our saved copy of ${new Date(savedAt).toLocaleDateString("en-IN")}, because the database is slow right now.`
            : "Counts are live from the database."
          : "Counts are from the offline JSON fallback (database not reachable)."}
      </p>
    </div>
  );
}
