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
import { EmergencyPhone } from "@/components/emergency/EmergencyPhone";
import { normalizeIndianMobile } from "@/lib/business";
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
  phone: string;
  onPhone: (v: string) => void;
  onUseGps: () => void;
  onSend: (input: { conditionType: EmergencyCondition }) => void;
  onMore: () => void;
}

/**
 * Calm Emergency Mode: one screen, location tracking + instant ambulance alert,
 * with an optional phone number that never blocks the alert.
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
  phone,
  onPhone,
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
        {hi ? "या पास के अस्पतालों को बताएँ" : "or alert hospitals near you"}
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      {/* 2. Track Location & Send Ambulance (phone number is optional) */}
      <section className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-700 text-white">
            <Ambulance className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {hi ? "पास के अस्पतालों को बताएँ" : "Alert nearby hospitals"}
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-teal-700 ring-1 ring-teal-200 hover:bg-teal-50"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              <span>{hi ? "मेरी लोकेशन लें" : "Use my location"}</span>
            </button>
          </div>
          <p className={`text-xs text-slate-600 ${gpsTracking ? "" : "max-sm:hidden"}`}>
            {hi ? "लोकेशन:" : "Location:"}{" "}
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

        <EmergencyPhone value={phone} onChange={onPhone} hi={hi} />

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
              <Ambulance className="h-6 w-6 shrink-0" />
              {hi ? "लोकेशन भेजें, एम्बुलेंस माँगें" : "Send location, ask for help"}
            </>
          )}
        </button>
        <p className="text-center text-xs text-slate-500">
          {normalizeIndianMobile(phone)
            ? hi
              ? "इसे दबाने पर आपकी लोकेशन और फ़ोन नंबर ऊपर बताए अस्पतालों को जाते हैं।"
              : "This shares your location and phone number with the hospitals above."
            : hi
              ? "इसे दबाने पर सिर्फ़ आपकी लोकेशन ऊपर बताए अस्पतालों को जाती है।"
              : "This shares only your location with the hospitals above."}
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
