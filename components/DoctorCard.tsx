"use client";

import React from "react";
import { Award, Building2, CalendarClock, Languages } from "lucide-react";
import type { DoctorListItem } from "@/lib/types";

interface DoctorCardProps {
  doctor: DoctorListItem;
  cardRef?: (el: HTMLDivElement | null) => void;
}

/**
 * Lightweight, memoized doctor row card (no map embeds or heavy assets).
 * Supports programmatic focus via `cardRef` when newly appended with "Show more".
 */
export const DoctorCard = React.memo(function DoctorCard({
  doctor: d,
  cardRef,
}: DoctorCardProps) {
  return (
    <div
      ref={cardRef}
      tabIndex={-1}
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm text-xs space-y-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-extrabold text-slate-900">
            {d.displayName}
          </h2>
          <div className="font-semibold text-brand-700">
            {d.specialty} · {d.qualification}
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
          Demo Profile
        </span>
      </div>

      <div className="text-slate-600 space-y-1">
        <div className="flex items-center gap-1">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">
            {d.facilityName} ({d.cityName} · {d.distanceKm} km)
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Languages className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{d.languages.join(", ")}</span>
        </div>
        <div className="flex items-center gap-1">
          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{d.opdSchedule || "Mon–Sat OPD"}</span>
        </div>
        <div className="flex items-center gap-1 font-bold text-slate-800">
          <Award className="h-3.5 w-3.5 shrink-0 text-brand-700" />
          <span>
            ~₹{d.feeMin}–₹{d.feeMax} OPD (Modeled)
          </span>
        </div>
      </div>
    </div>
  );
});
