"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Loader2, LogOut } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { AuthFrame } from "@/components/auth/AuthUi";
import { SignInPanel } from "@/components/auth/SignInPanel";
import { safeNextPath } from "@/components/auth/SignInForm";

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
  const router = useRouter();
  // Old links that lead to a hospital page go to the hospital login.
  const hospital = Boolean(nextUrl?.startsWith("/portal") || nextUrl?.startsWith("/hospital"));
  useEffect(() => {
    if (hospital && nextUrl) router.replace(`/hospital/login?next=${encodeURIComponent(nextUrl)}`);
  }, [hospital, nextUrl, router]);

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
    <AuthFrame lang={l} audience="patient">
        {me === undefined || hospital ? (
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
            initialIntent={nextUrl?.startsWith("/admin") ? "admin" : "patient"}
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
    </AuthFrame>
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
