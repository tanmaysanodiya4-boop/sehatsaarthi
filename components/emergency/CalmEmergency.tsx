"use client";

import React, { useEffect, useState } from "react";
import {
  Ambulance,
  Baby,
  Brain,
  Car,
  ChevronDown,
  CircleHelp,
  HeartPulse,
  Loader2,
  LocateFixed,
  MapPin,
  PhoneCall,
  Wind,
} from "lucide-react";
import type { EmergencyCondition } from "@/lib/emergencyCondition";

const CONDITIONS: Array<{ key: EmergencyCondition; icon: typeof HeartPulse; en: string; hi: string }> = [
  { key: "cardiac", icon: HeartPulse, en: "Chest pain", hi: "सीने में दर्द" },
  { key: "breathing", icon: Wind, en: "Can't breathe", hi: "साँस की तकलीफ़" },
  { key: "stroke", icon: Brain, en: "Stroke signs", hi: "लकवे के लक्षण" },
  { key: "accident", icon: Car, en: "Accident / injury", hi: "हादसा / चोट" },
  { key: "pregnancy", icon: Baby, en: "Pregnancy", hi: "प्रसव / गर्भ" },
  { key: "other", icon: CircleHelp, en: "Something else", hi: "कुछ और" },
];

interface Props {
  lang: "en" | "hi";
  locationLabel: string;
  coords: { lat: number; lng: number };
  gpsTracking: boolean;
  savedCount: number;
  initialCondition: EmergencyCondition | null;
  fromAssistant: boolean;
  sending: boolean;
  error: string | null;
  onUseGps: () => void;
  onSend: (input: { conditionType: EmergencyCondition }) => void;
  onMore: () => void;
}

/**
 * Calm Emergency Mode: one screen, location tracking + instant ambulance alert,
 * with no phone number barrier so help can be dispatched immediately.
 */
export function CalmEmergency({
  lang,
  locationLabel,
  coords,
  gpsTracking,
  savedCount,
  initialCondition,
  fromAssistant,
  sending,
  error,
  onUseGps,
  onSend,
  onMore,
}: Props) {
  const hi = lang === "hi";
  const [condition, setCondition] = useState<EmergencyCondition | null>(initialCondition);

  useEffect(() => {
    if (initialCondition) setCondition(initialCondition);
  }, [initialCondition]);

  const send = () => {
    if (sending) return;
    onSend({ conditionType: condition ?? "other" });
  };

  const target =
    savedCount > 0
      ? hi
        ? `आपके ${savedCount} चुने अस्पताल + पास वाले`
        : `Your ${savedCount} saved hospital${savedCount > 1 ? "s" : ""} + the nearest ones`
      : hi
      ? "आपके पास के अस्पताल"
      : "The hospitals nearest to you";

  return (
    <div className="mx-auto max-w-xl space-y-5" data-no-motion>
      <p className="mx-auto w-fit rounded-full bg-amber-100 px-3 py-1 text-center text-xs font-bold text-amber-900">
        {hi
          ? "डेमो: अभी कोई असली अस्पताल नहीं जुड़ा है। असली इमरजेंसी में 108 दबाएँ।"
          : "Demo: no real hospital is connected yet. In a real emergency, press 108."}
      </p>

      {fromAssistant && (
        <p className="rounded-2xl bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-800 ring-1 ring-red-200">
          {hi
            ? "आपने जो लिखा, उसमें खतरे के लक्षण हैं। इंतज़ार मत कीजिए।"
            : "What you wrote has danger signs. Please don't wait."}
        </p>
      )}

      <div className="text-center">
        <h1 className="text-3xl leading-tight text-slate-900 sm:text-4xl">
          {hi ? "घबराइए मत। मदद एक टैप दूर है।" : "Take a breath. Help is one tap away."}
        </h1>
      </div>

      {/* 1. Direct 108 Call */}
      <a
        href="tel:108"
        className="group relative flex min-h-[92px] items-center justify-center gap-4 overflow-hidden rounded-3xl bg-red-600 px-6 text-white shadow-[0_18px_40px_-12px_rgba(220,38,38,0.6)] transition hover:bg-red-700 active:scale-[0.99]"
      >
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15">
          <span className="absolute inset-0 rounded-full bg-white/25 motion-safe:animate-ping" aria-hidden />
          <PhoneCall className="relative h-7 w-7" />
        </span>
        <span className="text-left">
          <span className="block text-2xl font-extrabold sm:text-3xl">
            {hi ? "108 पर कॉल करें" : "Call 108"}
          </span>
          <span className="block text-sm font-semibold text-red-100">
            {hi ? "एम्बुलेंस · मुफ़्त · 24x7" : "Ambulance · Free · 24x7"}
          </span>
        </span>
      </a>

      <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        {hi ? "या लाइव लोकेशन से एम्बुलेंस बुलाएँ" : "or dispatch via live location"}
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      {/* 2. Track Location & Send Ambulance (No Phone Required) */}
      <section className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-700 text-white">
            <Ambulance className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {hi ? "लोकेशन ट्रैक कर एम्बुलेंस भेजें" : "Track Location & Send Ambulance"}
            </h2>
            <p className="text-sm text-slate-600">{target}</p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-bold text-slate-700">
            {hi ? "क्या हुआ? (वैकल्पिक)" : "What happened? (optional)"}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CONDITIONS.map((c) => {
              const active = condition === c.key;
              const Icon = c.icon;
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCondition(active ? null : c.key)}
                  className={`flex min-h-[52px] items-center gap-2 rounded-2xl px-3 text-left text-sm font-bold transition ${
                    active
                      ? "bg-red-600 text-white shadow-sm"
                      : "bg-slate-50 text-slate-800 ring-1 ring-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  {hi ? c.hi : c.en}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Location Tracker Box */}
        <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  gpsTracking ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                }`}
              />
              <MapPin className="h-4 w-4 text-red-600" />
              <span>{locationLabel}</span>
            </span>
            <button
              type="button"
              onClick={onUseGps}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200 hover:bg-teal-50"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              <span>{hi ? "लाइव GPS अपडेट करें" : "Track Live GPS"}</span>
            </button>
          </div>
          <p className="font-mono text-[11px] text-slate-600">
            {hi ? "ट्रैक किए गए निर्देशांक:" : "Tracked coordinates:"}{" "}
            <span className="font-semibold text-slate-800">
              {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </span>
            {gpsTracking
              ? hi
                ? " · लाइव GPS सक्रिय"
                : " · Live GPS active"
              : ""}
          </p>
        </div>

        {error && (
          <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 ring-1 ring-red-200">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={send}
          disabled={sending}
          className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-night text-lg font-extrabold text-white shadow-md transition hover:bg-brand-900 disabled:cursor-wait disabled:opacity-80"
        >
          {sending ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin" />
              {hi ? "एम्बुलेंस अलर्ट भेजा जा रहा है…" : "Sending ambulance dispatch…"}
            </>
          ) : (
            <>
              <Ambulance className="h-6 w-6" />
              {hi ? "लोकेशन भेजें और एम्बुलेंस बुलाएँ" : "Send Location & Dispatch Ambulance"}
            </>
          )}
        </button>
        <p className="text-center text-xs text-slate-500">
          {hi
            ? "इसे दबाने पर केवल आपकी लाइव लोकेशन अस्पतालों को भेजी जाती है ताकि एम्बुलेंस भेजी जा सके।"
            : "Pressing this shares only your GPS location with nearby hospitals to dispatch an ambulance."}
        </p>
      </section>

      <button
        type="button"
        onClick={onMore}
        className="mx-auto flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
      >
        {hi ? "सारे विकल्प और सेव किए अस्पताल" : "All options and saved hospitals"}
        <ChevronDown className="h-4 w-4" />
      </button>
    </div>
  );
}
