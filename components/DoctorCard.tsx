"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { DoctorListItem } from "@/lib/types";
import { useLang } from "@/lib/i18n";

interface DoctorCardProps {
  doctor: DoctorListItem;
  cardRef?: (el: HTMLDivElement | null) => void;
}

/**
 * Doctor card: who, where and the fee at a glance. Degree, languages and OPD time open on tap.
 * Supports programmatic focus via `cardRef` when newly appended with "Show more".
 */
export const DoctorCard = React.memo(function DoctorCard({ doctor: d, cardRef }: DoctorCardProps) {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [open, setOpen] = useState(false);
  return (
    <div
      ref={cardRef}
      tabIndex={-1}
      className="rounded-2xl border border-slate-200 bg-white p-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-base font-bold text-slate-900">{d.displayName}</h3>
        <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-2xs font-bold text-amber-900">{hi ? "डेमो" : "Demo"}</span>
      </div>
      <p className="mt-0.5 text-sm font-semibold text-brand-700">{d.specialty}</p>
      <p className="mt-2 text-sm text-slate-600">
        {d.facilityName} · {d.distanceKm} km
      </p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-base font-bold text-slate-900">
          ₹{d.feeMin}–₹{d.feeMax} <span className="text-xs font-medium text-slate-500">{hi ? "अनुमान" : "estimate"}</span>
        </p>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="-mr-2 inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-semibold text-brand-700">
          {open ? (hi ? "कम" : "Less") : hi ? "और जानकारी" : "More"}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <dl className="mt-2 space-y-2 border-t border-slate-100 pt-3 text-sm">
          {[
            [hi ? "डिग्री" : "Degree", d.qualification],
            [hi ? "भाषा" : "Languages", d.languages.join(", ")],
            ["OPD", d.opdSchedule || "Mon–Sat OPD"],
            [hi ? "शहर" : "City", d.cityName],
          ].map(([k, v]) => (
            <div key={k} className="flex gap-3">
              <dt className="w-20 shrink-0 text-slate-500">{k}</dt>
              <dd className="min-w-0 text-slate-800">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
});
