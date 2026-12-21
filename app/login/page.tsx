"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  HeartPulse,
  Languages,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { SignInPanel } from "@/components/auth/SignInPanel";
import { safeNextPath, type SignInRole } from "@/components/auth/SignInForm";

interface MeUser {
  email: string;
  role: "patient" | "hospital_staff" | "admin";
  fullName: string | null;
}

function LoginContent() {
  const { lang } = useLang();
  const l = lang === "hi" ? "hi" : "en";
  const hi = l === "hi";
  const searchParams = useSearchParams();
  const nextUrl = safeNextPath(searchParams.get("next"));
  const authUnavailable = searchParams.get("auth_unavailable") === "1";
  const registered = searchParams.get("registered") === "1";
  const intent: SignInRole = nextUrl?.startsWith("/portal")
    ? "hospital"
    : nextUrl?.startsWith("/admin")
    ? "admin"
    : "patient";

  // Already signed in? Say so instead of showing the form again.
  const [me, setMe] = useState<MeUser | null | undefined>(undefined);
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { authenticated?: boolean; user?: MeUser } | null) => {
        if (alive) setMe(b?.authenticated && b.user ? b.user : null);
      })
      .catch(() => alive && setMe(null));
    return () => {
      alive = false;
    };
  }, []);

  const home =
    me?.role === "admin" ? "/admin" : me?.role === "hospital_staff" ? "/portal" : "/account";

  const signOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Cookies are cleared on the next successful call
    }
    window.location.reload();
  };

  return (
    <div className="mx-auto grid max-w-5xl items-stretch gap-6 lg:grid-cols-[1fr_1.05fr]">
      {/* Why sign in (desktop) */}
      <aside className="relative hidden overflow-hidden rounded-3xl bg-night p-8 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-400/15 blur-2xl" aria-hidden />
        <div className="relative space-y-4">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-400/15 text-brand-300 ring-1 ring-brand-300/30">
            <HeartPulse className="h-6 w-6" />
          </span>
          <h1 className="text-3xl font-extrabold leading-tight">
            {hi ? "आपकी सेहत की जानकारी, एक जगह।" : "Your health plans, in one safe place."}
          </h1>
          <p className="text-sm leading-relaxed text-brand-100/80">
            {hi
              ? "साइन इन करके अपने इलाज के प्लान, रिपोर्ट और अपॉइंटमेंट हर डिवाइस पर देखें।"
              : "Sign in to see your treatment plans, reports and appointments on any device."}
          </p>
        </div>
        <ul className="relative space-y-3 text-sm text-brand-50/90">
          {[
            { icon: Lock, en: "No paid rankings: hospitals can't buy a better spot", hi: "पैसे देकर रैंकिंग नहीं: अस्पताल ऊपर की जगह नहीं खरीद सकते" },
            { icon: ShieldCheck, en: "Shared with a hospital only when you say yes", hi: "अस्पताल से तभी साझा, जब आप हाँ कहें" },
            { icon: Languages, en: "Hindi & English", hi: "हिंदी और English" },
          ].map((p) => (
            <li key={p.en} className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10">
                <p.icon className="h-4 w-4 text-brand-300" />
              </span>
              {hi ? p.hi : p.en}
            </li>
          ))}
        </ul>
      </aside>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        {registered && (
          <div className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            {hi ? "खाता बन गया! अब साइन इन करें।" : "Account created! Please sign in."}
          </div>
        )}

        {me === undefined ? (
          <div className="flex min-h-[420px] items-center justify-center text-slate-400" aria-label="Loading">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : me ? (
          <div className="flex min-h-[420px] flex-col items-center justify-center gap-4 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-7 w-7" />
            </span>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">
                {hi ? "आप पहले से साइन इन हैं" : "You're already signed in"}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{me.fullName?.trim() || me.email}</p>
            </div>
            <Link
              href={nextUrl ?? home}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand-700 px-6 text-sm font-extrabold text-white hover:bg-brand-800"
            >
              {hi ? "आगे बढ़ें" : "Continue"} <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-60"
            >
              {signingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
              {hi ? "किसी और खाते से साइन इन करें" : "Sign in with another account"}
            </button>
          </div>
        ) : (
          <SignInPanel
            lang={l}
            initialIntent={intent}
            nextUrl={nextUrl}
            headingId="login-title"
            autoFocus
            initialError={
              authUnavailable
                ? hi
                  ? "साइन इन सेवा अभी उपलब्ध नहीं है। आप गेस्ट के रूप में सब कुछ इस्तेमाल कर सकते हैं।"
                  : "Sign-in service is not reachable right now. You can keep using everything as a guest."
                : null
            }
          />
        )}
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto h-[480px] max-w-5xl animate-pulse rounded-3xl border border-slate-200 bg-slate-100" />
      }
    >
      <LoginContent />
    </Suspense>
  );
}
