"use client";

import React from "react";

interface FairPriceGaugeProps {
  score: number; // 0-100
  label: string;
  tierLabel: string;
}

/**
 * Semicircular SVG gauge displaying the 0-100 Fair Price Score.
 */
export function FairPriceGauge({
  score,
  label,
  tierLabel,
}: FairPriceGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const strokeColor =
    clamped >= 75 ? "#275636" : clamped >= 45 ? "#D97706" : "#DC2626";
  const badgeClasses =
    clamped >= 75
      ? "bg-brand-50 text-brand-700 ring-brand-200"
      : clamped >= 45
      ? "bg-amber-50 text-amber-800 ring-amber-200"
      : "bg-red-50 text-red-700 ring-red-200";

  // Semicircle path arc length = pi * r (r = 70 -> ~219.9)
  const radius = 70;
  const arcLen = Math.PI * radius;
  const offset = arcLen * (1 - clamped / 100);

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative h-32 w-48">
        <svg viewBox="0 0 180 105" className="h-full w-full">
          {/* Background arc */}
          <path
            d="M 20 90 A 70 70 0 0 1 160 90"
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="14"
            strokeLinecap="round"
          />
          {/* Foreground score arc */}
          <path
            d="M 20 90 A 70 70 0 0 1 160 90"
            fill="none"
            stroke={strokeColor}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 450ms ease, stroke 300ms ease" }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
          <span className="text-3xl font-black tracking-tight text-slate-900">
            {clamped}
            <span className="text-base font-bold text-slate-400">/100</span>
          </span>
        </div>
      </div>

      <p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <span
        className={`mt-1.5 inline-flex rounded-full px-3 py-1 text-xs font-bold ring-1 ${badgeClasses}`}
      >
        {tierLabel}
      </span>
    </div>
  );
}
