"use client";

import React from "react";
import { LocateFixed, MapPin, RefreshCw } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useLocation } from "@/lib/locationProvider";

export function LocationChip({ className = "" }: { className?: string }) {
  const { lang } = useLang();
  const { status, labelEn, labelHi, openSheet, hasExplicitLocation } =
    useLocation();

  const isGps = status === "granted";

  return (
    <button
      type="button"
      onClick={openSheet}
      className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors ${
        isGps
          ? "border-brand-700/40 bg-brand-50 text-brand-700 hover:bg-brand-100"
          : hasExplicitLocation
          ? "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
          : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
      } ${className}`}
    >
      {isGps ? (
        <LocateFixed className="h-3.5 w-3.5 shrink-0 text-brand-700" />
      ) : status === "stale" ? (
        <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-700" />
      ) : (
        <MapPin className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>{lang === "hi" ? labelHi : labelEn}</span>
      <span className="text-slate-400">·</span>
      <span className="underline">
        {lang === "hi" ? "बदलें" : "Change"}
      </span>
    </button>
  );
}
