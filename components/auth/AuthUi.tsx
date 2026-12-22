"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Ambulance,
  BedDouble,
  CalendarCheck,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileHeart,
  HeartPulse,
  Languages,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { passwordRules } from "@/components/auth/messages";

export type Lang = "en" | "hi";
export type Audience = "patient" | "hospital";

const ASIDE = {
  patient: {
    en: { title: "Your health plans, in one safe place.", sub: "Open your treatment plans, reports and appointments on any device." },
    hi: { title: "आपकी सेहत की जानकारी, एक जगह।", sub: "अपने इलाज के प्लान, रिपोर्ट और अपॉइंटमेंट हर डिवाइस पर देखें।" },
    points: [
      { icon: CalendarCheck, en: "Plans and appointments on every device", hi: "प्लान और अपॉइंटमेंट हर डिवाइस पर" },
      { icon: FileHeart, en: "Reports saved only when you choose", hi: "रिपोर्ट तभी सेव, जब आप चाहें" },
      { icon: ShieldCheck, en: "Shared with a hospital only when you say yes", hi: "अस्पताल से तभी साझा, जब आप हाँ कहें" },
      { icon: Languages, en: "Hindi and English", hi: "हिंदी और English" },
    ],
  },
  hospital: {
    en: { title: "Let patients reach the right hospital sooner.", sub: "One portal for your staff: requests, beds and emergency alerts." },
    hi: { title: "मरीज़ सही अस्पताल तक जल्दी पहुँचें।", sub: "आपके स्टाफ़ के लिए एक पोर्टल: अनुरोध, बेड और इमरजेंसी अलर्ट।" },
    points: [
      { icon: Ambulance, en: "Accept emergency alerts near you", hi: "आस-पास के इमरजेंसी अलर्ट स्वीकारें" },
      { icon: BedDouble, en: "Keep free beds up to date", hi: "खाली बेड की जानकारी ताज़ा रखें" },
      { icon: CalendarCheck, en: "Answer appointment requests", hi: "अपॉइंटमेंट के अनुरोधों का जवाब दें" },
      { icon: ShieldCheck, en: "Our team checks every hospital first", hi: "हर अस्पताल की पहले जाँच होती है" },
    ],
  },
};

/** Two-column frame shared by sign in, create account and new password. */
export function AuthFrame({
  lang,
  audience,
  children,
}: {
  lang: Lang;
  audience: Audience;
  children: React.ReactNode;
}) {
  const a = ASIDE[audience];
  return (
    <div className="mx-auto grid max-w-5xl items-stretch gap-6 lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative hidden overflow-hidden rounded-3xl bg-night p-8 text-white lg:flex lg:flex-col lg:justify-between">
        <div key={audience} className="sehat-appear relative space-y-4">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-400/15 text-brand-300 ring-1 ring-brand-300/30">
            <HeartPulse className="h-6 w-6" />
          </span>
          <p className="font-display text-3xl font-semibold leading-tight">{a[lang].title}</p>
          <p className="text-sm leading-relaxed text-brand-100/80">{a[lang].sub}</p>
        </div>
        <ul key={`${audience}-points`} className="sehat-appear relative mt-10 space-y-3 text-sm text-brand-50/90">
          {a.points.map((p) => (
            <li key={p.en} className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10">
                <p.icon className="h-4 w-4 text-brand-300" />
              </span>
              {p[lang]}
            </li>
          ))}
        </ul>
      </aside>
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">{children}</section>
    </div>
  );
}

export function Notice({ kind, children }: { kind: "error" | "success" | "info"; children: React.ReactNode }) {
  const style = {
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
    info: "border-amber-200 bg-amber-50 text-amber-900",
  }[kind];
  const Icon = kind === "success" ? CheckCircle2 : AlertTriangle;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`sehat-appear flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${style}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

const INPUT =
  "min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 text-base text-slate-900 transition focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-600/10 disabled:opacity-60 aria-[invalid=true]:border-red-400 sm:text-sm";

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  label: string;
  value: string;
  onValue: (value: string) => void;
  invalid?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
  inputRef?: React.Ref<HTMLInputElement>;
};

export function Field({ label, onValue, invalid, icon: Icon, inputRef, ...input }: InputProps) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-slate-700">{label}</span>
      <span className="relative block">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        )}
        <input
          {...input}
          ref={inputRef}
          onChange={(e) => onValue(e.target.value)}
          aria-invalid={invalid || undefined}
          className={`${INPUT} ${Icon ? "pl-10" : "pl-3.5"} pr-3.5`}
        />
      </span>
    </label>
  );
}

export function PasswordField({
  lang,
  label,
  value,
  onValue,
  invalid,
  disabled,
  autoComplete,
  inputRef,
  showRules = false,
}: {
  lang: Lang;
  label: string;
  value: string;
  onValue: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoComplete: "current-password" | "new-password";
  inputRef?: React.Ref<HTMLInputElement>;
  showRules?: boolean;
}) {
  const hi = lang === "hi";
  const [show, setShow] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  return (
    <div className="space-y-2">
      <label className="block space-y-1.5">
        <span className="text-xs font-bold text-slate-700">{label}</span>
        <span className="relative block">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            type={show ? "text" : "password"}
            autoComplete={autoComplete}
            autoCapitalize="none"
            spellCheck={false}
            value={value}
            disabled={disabled}
            onChange={(e) => onValue(e.target.value)}
            onKeyUp={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
            onBlur={() => setCapsLock(false)}
            aria-invalid={invalid || undefined}
            className={`${INPUT} pl-10 pr-12`}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? (hi ? "पासवर्ड छिपाएँ" : "Hide password") : hi ? "पासवर्ड दिखाएँ" : "Show password"}
            aria-pressed={show}
            className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800"
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </span>
      </label>
      {capsLock && (
        <span className="block text-xs font-semibold text-amber-700">{hi ? "Caps Lock चालू है" : "Caps Lock is on"}</span>
      )}
      {showRules && (
        <ul className="flex flex-wrap gap-1.5 text-xs">
          {passwordRules(value).map((r) => (
            <li
              key={r.en}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition-colors ${
                r.ok ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
              }`}
            >
              {r.ok && <Check className="h-3 w-3" />}
              {r[lang]}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SubmitButton({
  state,
  idle,
  loading,
  done,
}: {
  state: "idle" | "loading" | "success";
  idle: string;
  loading: string;
  done: string;
}) {
  return (
    <button
      type="submit"
      disabled={state !== "idle"}
      className={`inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold text-white shadow-sm transition disabled:cursor-wait ${
        state === "success" ? "bg-emerald-600" : "bg-brand-700 hover:bg-brand-800"
      }`}
    >
      {state === "loading" && <Loader2 className="h-4 w-4 animate-spin" />}
      {state === "success" && <CheckCircle2 className="h-4 w-4" />}
      {state === "loading" ? loading : state === "success" ? done : idle}
    </button>
  );
}

/** Patient / Hospital switch. */
export function AudienceTabs({
  lang,
  value,
  onChange,
  disabled,
}: {
  lang: Lang;
  value: Audience | null;
  onChange: (a: Audience) => void;
  disabled?: boolean;
}) {
  const items: Array<{ key: Audience; icon: typeof HeartPulse; en: string; hi: string }> = [
    { key: "patient", icon: HeartPulse, en: "Patient or family", hi: "मरीज़ या परिवार" },
    { key: "hospital", icon: BedDouble, en: "Hospital staff", hi: "अस्पताल स्टाफ़" },
  ];
  return (
    <div role="group" aria-label={lang === "hi" ? "आप कौन हैं?" : "Who are you?"} className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
      {items.map((i) => (
        <button
          key={i.key}
          type="button"
          aria-pressed={i.key === value}
          disabled={disabled}
          onClick={() => onChange(i.key)}
          className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-2 text-sm font-bold transition ${
            i.key === value ? "bg-white text-brand-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <i.icon className="h-4 w-4 shrink-0" />
          {i[lang]}
        </button>
      ))}
    </div>
  );
}
