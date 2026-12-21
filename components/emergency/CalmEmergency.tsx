"use client";

import React, { useEffect, useRef, useState } from "react";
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
  Send,
  Wind,
} from "lucide-react";
import type { EmergencyCondition } from "@/lib/emergencyCondition";

const PHONE_KEY = "sehat_emergency_phone";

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
  savedCount: number;
  initialCondition: EmergencyCondition | null;
  fromAssistant: boolean;
  sending: boolean;
  error: string | null;
  onUseGps: () => void;
  onSend: (input: { conditionType: EmergencyCondition; phone: string }) => void;
  onMore: () => void;
}

/**
 * Calm Emergency Mode: one screen, two big actions, very few words.
 * A frightened person does not read; they look for the one thing to press.
 */
export function CalmEmergency({
  lang,
  locationLabel,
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
  const [phone, setPhone] = useState("");
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const [editPhone, setEditPhone] = useState(false);
  const [phoneError, setPhoneError] = useState(false);
  const phoneRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const p = window.localStorage.getItem(PHONE_KEY);
      if (p && p.replace(/\D/g, "").length >= 10) setSavedPhone(p);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (initialCondition) setCondition(initialCondition);
  }, [initialCondition]);

  const usePhone = editPhone || !savedPhone ? phone : savedPhone;

  const send = () => {
    if (sending) return;
    const digits = usePhone.replace(/\D/g, "");
    if (digits.length < 10) {
      setPhoneError(true);
      setEditPhone(true);
      window.setTimeout(() => phoneRef.current?.focus(), 30);
      return;
    }
    setPhoneError(false);
    try {
      window.localStorage.setItem(PHONE_KEY, usePhone.trim());
    } catch {
      /* ignore */
    }
    onSend({ conditionType: condition ?? "other", phone: usePhone.trim() });
  };

  const masked = savedPhone
    ? savedPhone.replace(/\D/g, "").replace(/^(\d{2})\d+(\d{2})$/, "$1••••••$2")
    : "";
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

      {/* 1. The one thing to press */}
      <a
        href="tel:108"
        className="group relative flex min-h-[96px] items-center justify-center gap-4 overflow-hidden rounded-3xl bg-red-600 px-6 text-white shadow-[0_18px_40px_-12px_rgba(220,38,38,0.6)] transition hover:bg-red-700 active:scale-[0.99]"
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
        {hi ? "और साथ में" : "and also"}
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      {/* 2. Alert hospitals in one tap */}
      <section className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-700 text-white">
            <Ambulance className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl text-slate-900">
              {hi ? "अस्पताल को खबर करें" : "Alert hospitals"}
            </h2>
            <p className="text-sm text-slate-600">{target}</p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-bold text-slate-700">
            {hi ? "क्या हुआ? (ज़रूरी नहीं)" : "What happened? (optional)"}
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

        {savedPhone && !editPhone ? (
          <p className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-700 ring-1 ring-slate-200">
            <span>
              {hi ? "अस्पताल इस नंबर पर कॉल करेगा:" : "The hospital will call:"}{" "}
              <strong className="font-extrabold text-slate-900">{masked}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setEditPhone(true);
                window.setTimeout(() => phoneRef.current?.focus(), 30);
              }}
              className="font-bold text-brand-700 hover:underline"
            >
              {hi ? "बदलें" : "Change"}
            </button>
          </p>
        ) : (
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold text-slate-700">
              {hi ? "आपका फ़ोन नंबर (अस्पताल कॉल करेगा)" : "Your phone number (the hospital will call you)"}
            </span>
            <input
              ref={phoneRef}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (phoneError) setPhoneError(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") send();
              }}
              placeholder="98XXXXXXXX"
              aria-invalid={phoneError}
              className="min-h-[56px] w-full rounded-2xl border-2 border-slate-200 bg-white px-4 text-xl font-bold tracking-wider text-slate-900 focus:border-brand-600 focus:outline-none aria-[invalid=true]:border-red-400"
            />
            {phoneError && (
              <span className="mt-1.5 block text-sm font-semibold text-red-700">
                {hi ? "कृपया 10 अंकों का फ़ोन नंबर डालें।" : "Please enter a 10-digit phone number."}
              </span>
            )}
          </label>
        )}

        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-red-600" />
            {locationLabel}
          </span>
          <button type="button" onClick={onUseGps} className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline">
            <LocateFixed className="h-4 w-4" />
            {hi ? "मेरी सही जगह लें" : "Use my exact location"}
          </button>
        </p>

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
              {hi ? "अलर्ट भेज रहे हैं…" : "Sending alert…"}
            </>
          ) : (
            <>
              <Send className="h-6 w-6" />
              {hi ? "अभी अलर्ट भेजें" : "Send alert now"}
            </>
          )}
        </button>
        <p className="text-center text-xs text-slate-500">
          {hi
            ? "इसे दबाने पर आपकी जगह और फ़ोन नंबर सिर्फ़ इन अस्पतालों को भेजा जाता है।"
            : "Pressing this sends your location and phone number to these hospitals only."}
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
