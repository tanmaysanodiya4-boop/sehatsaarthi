"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useLang } from "@/lib/i18n";

function LoginFormContent() {
  const { lang } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "";
  const authUnavailable = searchParams.get("auth_unavailable") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    authUnavailable
      ? lang === "hi"
        ? "लॉगिन सेवा अभी उपलब्ध नहीं है। आप गेस्ट मोड में सभी मुख्य सुविधाओं का उपयोग जारी रख सकते हैं।"
        : "Authentication service is temporarily unreachable. You can continue using all core features in Guest Mode."
      : null
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        user?: { role?: string };
      };

      if (!res.ok || !json.ok) {
        setErrorMsg(
          json.error ||
            (lang === "hi"
              ? "ईमेल या पासवर्ड गलत है।"
              : "Invalid email or password.")
        );
        return;
      }

      const role = json.user?.role;
      const target =
        nextUrl && nextUrl.startsWith("/")
          ? nextUrl
          : role === "admin"
          ? "/admin"
          : role === "hospital_staff"
          ? "/portal"
          : "/account";

      router.push(target);
      router.refresh();
    } catch {
      setErrorMsg(
        lang === "hi"
          ? "लॉगिन सेवा से संपर्क नहीं हो सका। आप गेस्ट मोड में आगे बढ़ सकते हैं।"
          : "Could not reach login service. Continue as guest anytime."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs font-medium text-teal-950">
        <span className="font-bold">
          {lang === "hi" ? "गेस्ट मोड हमेशा खुला है:" : "Guest Mode Always Available:"}
        </span>{" "}
        {lang === "hi"
          ? "सहायक, खर्च अनुमानक, अस्पताल खोज और हेल्थ लाइब्रेरी के लिए लॉगिन ज़रूरी नहीं है।"
          : "No login needed for Assistant, Cost Estimator, Hospitals, Compare, Tools, or Health Library."}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 space-y-5">
        <div className="space-y-1">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E] text-white">
            <LogIn className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {lang === "hi" ? "साइन इन करें" : "Sign in to SehatSaarthi"}
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            {lang === "hi"
              ? "डिवाइस के बीच डेटा सहेजने, अस्पताल पोर्टल या एडमिन पैनल के लिए लॉगिन करें।"
              : "Sign in to sync saved plans/reports across devices or open Hospital & Admin portals."}
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
            <span>{lang === "hi" ? "ईमेल" : "Email address"}</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
            <span>{lang === "hi" ? "पासवर्ड" : "Password"}</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-bold text-white shadow-xs hover:bg-[#115E59] disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            <span>
              {loading
                ? lang === "hi"
                  ? "साइन इन हो रहा है..."
                  : "Signing in..."
                : lang === "hi"
                ? "साइन इन करें"
                : "Sign in"}
            </span>
          </button>
        </form>

        <div className="space-y-2.5 border-t border-slate-100 pt-4 text-xs">
          <Link
            href="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 font-bold text-slate-800 hover:bg-slate-100"
          >
            <span>{lang === "hi" ? "गेस्ट के रूप में जारी रखें" : "Continue as guest"}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-slate-600">
            <Link
              href="/signup"
              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{lang === "hi" ? "नया मरीज खाता बनाएं" : "Create patient account"}</span>
            </Link>
            <Link
              href="/hospital/register"
              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>{lang === "hi" ? "अस्पताल दावा करें" : "Claim hospital listing"}</span>
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E]" />
          <span>
            {lang === "hi"
              ? "डेमो जजिंग खाते /demo पेज पर उपलब्ध हैं।"
              : "Judge demo credentials are listed on /demo."}
          </span>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md h-72 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
