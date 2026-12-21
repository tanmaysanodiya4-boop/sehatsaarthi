"use client";

import React, { useEffect, useState } from "react";
import { Ambulance, Building2, CheckCircle2, Home, PhoneCall } from "lucide-react";

/**
 * Ambulance progress from the accepting hospital to the patient.
 * ETA assumes ~30 km/h city driving (min 4 min). In demo mode the trip is compressed
 * into about a minute so the whole flow can be shown live.
 */
export function AmbulanceTracker({
  hospitalName,
  hospitalPhone,
  distanceKm,
  startedAt,
  demo,
  lang,
}: {
  hospitalName: string;
  hospitalPhone?: string | null;
  distanceKm: number;
  startedAt: number;
  demo: boolean;
  lang: "en" | "hi";
}) {
  const hi = lang === "hi";
  const etaMin = Math.max(4, Math.round((Math.max(distanceKm, 0.5) / 30) * 60));
  const tripMs = demo ? 60_000 : etaMin * 60_000;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const progress = Math.min(1, Math.max(0, (now - startedAt) / tripMs));
  const arrived = progress >= 1;
  const minsLeft = Math.max(0, Math.ceil(etaMin * (1 - progress)));

  const steps = [
    { done: true, en: "Alert sent", hi: "अलर्ट भेजा" },
    { done: true, en: "Hospital accepted", hi: "अस्पताल ने स्वीकार किया" },
    { done: progress > 0.02, en: "Ambulance dispatched", hi: "एम्बुलेंस रवाना" },
    { done: arrived, en: "Arrived", hi: "पहुँच गई" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-600">
            {hi ? "एम्बुलेंस" : "Ambulance from"} <strong className="text-slate-900">{hospitalName}</strong>
          </p>
          <p className="text-2xl font-extrabold text-slate-900 sm:text-3xl" aria-live="polite">
            {arrived
              ? hi
                ? "एम्बुलेंस पहुँच गई"
                : "Ambulance has arrived"
              : hi
                ? `लगभग ${minsLeft} मिनट में`
                : `Arriving in ~${minsLeft} min`}
          </p>
          <p className="text-[11px] text-slate-500">
            {distanceKm.toFixed(1)} km ·{" "}
            {demo
              ? hi
                ? "डेमो: सफ़र ~1 मिनट में दिखाया गया"
                : "Demo: trip shown in ~1 minute"
              : hi
                ? "अनुमानित समय (30 किमी/घं)"
                : "Estimated at 30 km/h"}
          </p>
        </div>
        {hospitalPhone && (
          <a
            href={`tel:${hospitalPhone}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800"
          >
            <PhoneCall className="h-4 w-4" />
            {hi ? "अस्पताल को कॉल करें" : "Call hospital"}
          </a>
        )}
      </div>

      {/* Route */}
      <div className="relative rounded-2xl bg-gradient-to-r from-emerald-50 via-white to-red-50 px-4 py-6 ring-1 ring-slate-200">
        <div className="relative mx-6 h-2 rounded-full bg-slate-200">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-emerald-500 transition-[width] duration-500 ease-linear"
            style={{ width: `${progress * 100}%` }}
          />
          <div
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-500 ease-linear"
            style={{ left: `${progress * 100}%` }}
            aria-hidden
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-md ring-2 ring-red-500">
              <Ambulance className={`h-5 w-5 text-red-600 ${arrived ? "" : "animate-pulse"}`} />
            </span>
          </div>
        </div>
        <div className="mt-6 flex justify-between text-[11px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Building2 className="h-3.5 w-3.5 text-emerald-700" />
            {hi ? "अस्पताल" : "Hospital"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Home className="h-3.5 w-3.5 text-red-600" />
            {hi ? "आप" : "You"}
          </span>
        </div>
      </div>

      {/* Timeline */}
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((s) => (
          <li
            key={s.en}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
              s.done ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-400"
            }`}
          >
            <CheckCircle2 className={`h-4 w-4 shrink-0 ${s.done ? "text-emerald-600" : "text-slate-300"}`} />
            {hi ? s.hi : s.en}
          </li>
        ))}
      </ol>
    </div>
  );
}
