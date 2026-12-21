"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  FileHeart,
  HeartPulse,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { SignInForm, type SignedInUser, type SignInRole } from "@/components/auth/SignInForm";

const ROLES: Array<{
  key: SignInRole;
  icon: typeof UserRound;
  en: string;
  hi: string;
  subEn: string;
  subHi: string;
}> = [
  {
    key: "patient",
    icon: UserRound,
    en: "Patient",
    hi: "मरीज़",
    subEn: "Keep your plans, reports and appointments on every device.",
    subHi: "अपने प्लान, रिपोर्ट और अपॉइंटमेंट हर डिवाइस पर रखें।",
  },
  {
    key: "hospital",
    icon: Building2,
    en: "Hospital",
    hi: "अस्पताल",
    subEn: "For partner hospital staff: patient requests, beds and emergency alerts.",
    subHi: "पार्टनर अस्पताल स्टाफ़ के लिए: मरीज़ों के अनुरोध, बेड और इमरजेंसी अलर्ट।",
  },
  {
    key: "admin",
    icon: ShieldCheck,
    en: "Admin",
    hi: "एडमिन",
    subEn: "For the SehatSaarthi team: hospital claims and data checks.",
    subHi: "SehatSaarthi टीम के लिए: अस्पताल दावे और डेटा जाँच।",
  },
];

interface Props {
  lang: "en" | "hi";
  initialIntent?: SignInRole;
  nextUrl?: string | null;
  headingId?: string;
  autoFocus?: boolean;
  initialError?: string | null;
  onSignedIn?: (user: SignedInUser, target: string) => boolean | void;
  /** In a dialog: close it. On a page: omit to link home. */
  onGuest?: () => void;
}

export function SignInPanel({
  lang,
  initialIntent = "patient",
  nextUrl = null,
  headingId = "signin-title",
  autoFocus = false,
  initialError = null,
  onSignedIn,
  onGuest,
}: Props) {
  const hi = lang === "hi";
  const [intent, setIntent] = useState<SignInRole>(initialIntent);
  const role = ROLES.find((r) => r.key === intent) ?? ROLES[0];

  const guestLabel = hi ? "बिना लॉगिन जारी रखें" : "Continue without signing in";
  const guestClass =
    "inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50";

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-sm">
          <HeartPulse className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 id={headingId} className="text-xl font-extrabold tracking-tight text-slate-900">
            {hi ? "फिर से स्वागत है" : "Welcome back"}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">{hi ? role.subHi : role.subEn}</p>
        </div>
      </div>

      <div role="tablist" aria-label={hi ? "आप कौन हैं?" : "Who are you?"} className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {ROLES.map((r) => {
          const Icon = r.icon;
          const active = r.key === intent;
          return (
            <button
              key={r.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setIntent(r.key)}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                active ? "bg-white text-brand-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {hi ? r.hi : r.en}
            </button>
          );
        })}
      </div>

      <SignInForm
        key={intent}
        lang={lang}
        intent={intent}
        nextUrl={nextUrl}
        autoFocus={autoFocus}
        initialError={initialError}
        onSignedIn={onSignedIn}
      />

      {intent === "patient" && (
        <div className="rounded-xl bg-brand-50/70 px-4 py-3 ring-1 ring-brand-900/5">
          <p className="text-sm font-semibold text-slate-800">
            {hi ? "नए हैं? मुफ़्त खाता बनाइए" : "New here? Create a free account"}
          </p>
          <ul className="mt-1.5 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
            <li className="inline-flex items-center gap-1.5">
              <CalendarCheck className="h-3.5 w-3.5 text-brand-700" />
              {hi ? "प्लान और रिमाइंडर सेव" : "Plans & reminders saved"}
            </li>
            <li className="inline-flex items-center gap-1.5">
              <FileHeart className="h-3.5 w-3.5 text-brand-700" />
              {hi ? "रिपोर्ट हर डिवाइस पर" : "Reports on every device"}
            </li>
          </ul>
          <Link
            href="/signup"
            className="mt-2.5 inline-flex items-center gap-1 text-sm font-extrabold text-brand-800 hover:underline"
          >
            {hi ? "खाता बनाएँ" : "Create account"} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {intent === "hospital" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50/70 px-4 py-3 text-sm ring-1 ring-amber-900/5">
          <span className="font-semibold text-slate-800">
            {hi ? "अभी पार्टनर नहीं हैं?" : "Not a partner yet?"}
          </span>
          <span className="flex gap-3">
            <Link href="/hospital/register" className="font-extrabold text-brand-800 hover:underline">
              {hi ? "अस्पताल जोड़ें" : "Claim your hospital"}
            </Link>
            <Link href="/partners" className="font-semibold text-slate-600 hover:underline">
              {hi ? "प्लान देखें" : "See plans"}
            </Link>
          </span>
        </div>
      )}

      <div className="space-y-2 border-t border-slate-100 pt-4">
        {onGuest ? (
          <button type="button" onClick={onGuest} className={guestClass}>
            {guestLabel}
          </button>
        ) : (
          <Link href="/" className={guestClass}>
            {guestLabel}
          </Link>
        )}
        <p className="text-center text-xs text-slate-500">
          {hi
            ? "सहायक, असली खर्च, अस्पताल खोज और तुलना बिना लॉगिन के चलते हैं।"
            : "Assistant, Asli Kharcha, Find care and Compare all work without an account."}{" "}
          <Link href="/demo" className="font-semibold text-brand-800 hover:underline">
            {hi ? "डेमो खाते" : "Demo accounts"}
          </Link>
        </p>
      </div>
    </div>
  );
}
