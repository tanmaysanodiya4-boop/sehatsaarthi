"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { AudienceTabs } from "@/components/auth/AuthUi";
import { SignInForm, type SignedInUser, type SignInRole } from "@/components/auth/SignInForm";

const COPY: Record<SignInRole, { en: string; hi: string }> = {
  patient: {
    en: "Open your plans, reports and appointments.",
    hi: "अपने प्लान, रिपोर्ट और अपॉइंटमेंट खोलें।",
  },
  hospital: {
    en: "Open patient requests, beds and emergency alerts.",
    hi: "मरीज़ों के अनुरोध, बेड और इमरजेंसी अलर्ट खोलें।",
  },
  admin: {
    en: "For the SehatSaarthi team only.",
    hi: "केवल SehatSaarthi टीम के लिए।",
  },
};

interface Props {
  lang: "en" | "hi";
  initialIntent?: SignInRole;
  nextUrl?: string | null;
  headingId?: string;
  autoFocus?: boolean;
  initialError?: string | null;
  onSignedIn?: (user: SignedInUser, target: string) => boolean | void;
  onIntentChange?: (intent: SignInRole) => void;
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
  onIntentChange,
  onGuest,
}: Props) {
  const hi = lang === "hi";
  const [intent, setIntentState] = useState<SignInRole>(initialIntent);
  const setIntent = (next: SignInRole) => {
    setIntentState(next);
    onIntentChange?.(next);
  };

  const guestLabel = hi ? "बिना खाते के जारी रखें" : "Continue without an account";
  const guestClass =
    "inline-flex min-h-[46px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50";

  return (
    <div className="space-y-5">
      <div className="pr-8">
        <h2 id={headingId} className="text-2xl font-bold tracking-tight text-slate-900">
          {hi ? "साइन इन करें" : "Sign in"}
        </h2>
        <p className="mt-1 text-sm text-slate-600">{COPY[intent][lang]}</p>
      </div>

      <AudienceTabs lang={lang} value={intent === "admin" ? null : intent} onChange={setIntent} />

      {/* Not remounted on a tab change: what was typed stays. */}
      <SignInForm
        lang={lang}
        intent={intent}
        nextUrl={nextUrl}
        autoFocus={autoFocus}
        initialError={initialError}
        onSignedIn={onSignedIn}
      />

      {intent !== "admin" && (
        <p className="rounded-xl bg-brand-50/70 px-4 py-3 text-center text-sm text-slate-700 ring-1 ring-brand-900/5">
          {intent === "hospital"
            ? hi ? "आपका अस्पताल अभी नहीं जुड़ा?" : "Hospital not registered yet?"
            : hi ? "नए हैं?" : "New here?"}{" "}
          <Link
            href={intent === "hospital" ? "/signup?for=hospital" : nextUrl && nextUrl !== "/" ? `/signup?next=${encodeURIComponent(nextUrl)}` : "/signup"}
            className="font-extrabold text-brand-800 hover:underline"
          >
            {intent === "hospital"
              ? hi ? "अस्पताल जोड़ें" : "Register your hospital"
              : hi ? "मुफ़्त खाता बनाएँ" : "Create a free account"}
          </Link>
        </p>
      )}

      <div className="space-y-3 border-t border-slate-100 pt-4">
        {onGuest ? (
          <button type="button" onClick={onGuest} className={guestClass}>
            {guestLabel}
          </button>
        ) : (
          <Link href="/" className={guestClass}>
            {guestLabel}
          </Link>
        )}
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs font-semibold text-slate-500">
          <Link href="/demo" className="inline-flex min-h-[32px] items-center hover:text-slate-800 hover:underline">
            {hi ? "डेमो खाते" : "Demo accounts"}
          </Link>
          <button
            type="button"
            onClick={() => setIntent(intent === "admin" ? "patient" : "admin")}
            className="inline-flex min-h-[32px] items-center gap-1 hover:text-slate-800 hover:underline"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {intent === "admin"
              ? hi ? "मरीज़ साइन इन पर लौटें" : "Back to patient sign in"
              : hi ? "SehatSaarthi टीम" : "SehatSaarthi team"}
          </button>
        </div>
      </div>
    </div>
  );
}
