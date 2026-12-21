"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useLang } from "@/lib/i18n";

export default function SignupPage() {
  const { lang } = useLang();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          password,
          privacyConsent,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; signedIn?: boolean };
      if (!res.ok || !json.ok) {
        setErrorMsg(
          json.error ||
            (lang === "hi"
              ? "खाता बनाने में समस्या आई।"
              : "Could not complete signup.")
        );
        setLoading(false);
        return;
      }

      // Full page load so the new session cookie is used everywhere at once
      // (router.push + router.refresh could cancel each other and need a second click).
      window.location.assign(json.signedIn === false ? "/login?registered=1" : "/account");
      return;
    } catch {
      setErrorMsg(
        lang === "hi"
          ? "नेटवर्क त्रुटि। आप गेस्ट मोड में ऐप का उपयोग जारी रख सकते हैं।"
          : "Network unavailable. Continue using SehatSaarthi in guest mode."
      );
    }
    setLoading(false);
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7 space-y-5">
        <div className="space-y-1">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-white">
            <UserPlus className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {lang === "hi" ? "मरीज खाता बनाएं" : "Create Patient Account"}
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            {lang === "hi"
              ? "केवल तभी खाता बनाएं जब आप अपने प्लान या रिपोर्ट को दूसरे डिवाइस पर सहेजना चाहते हों।"
              : "Optional account to sync plans or opt-in parsed lab reports across devices."}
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
          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>{lang === "hi" ? "पूरा नाम" : "Full name"}</span>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={lang === "hi" ? "उदा. अनन्या शर्मा" : "e.g. Ananya Sharma"}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>{lang === "hi" ? "फ़ोन (वैकल्पिक)" : "Phone (optional)"}</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98XXXXXXXX"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>{lang === "hi" ? "ईमेल" : "Email address"}</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
            />
          </label>

          <div className="space-y-1.5">
            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>{lang === "hi" ? "मजबूत पासवर्ड" : "Strong password"}</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-600">
              {[
                { ok: hasLen, label: lang === "hi" ? "कम से कम 8 अक्षर" : "8+ characters" },
                { ok: hasUpper, label: lang === "hi" ? "1 बड़ा अक्षर (A-Z)" : "1 uppercase (A-Z)" },
                { ok: hasLower, label: lang === "hi" ? "1 छोटा अक्षर (a-z)" : "1 lowercase (a-z)" },
                { ok: hasDigit, label: lang === "hi" ? "1 अंक (0-9)" : "1 number (0-9)" },
              ].map((rule) => (
                <span
                  key={rule.label}
                  className={`inline-flex items-center gap-1 ${
                    rule.ok ? "font-semibold text-emerald-700" : "text-slate-500"
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  {rule.label}
                </span>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={privacyConsent}
              onChange={(e) => setPrivacyConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700"
            />
            <span>
              <strong className="inline-flex items-center gap-1 text-slate-900">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-700" />
                {lang === "hi" ? "गोपनीयता सूचना:" : "Privacy Notice:"}
              </strong>{" "}
              {lang === "hi"
                ? "आपका खाता प्रोफ़ाइल Supabase में सुरक्षित रूप से सहेजा जाता है और आप /account से किसी भी समय पूरा डेटा हटा सकते हैं। लैब रिपोर्ट तभी सहेजी जाती हैं जब आप अलग से सहमति देते हैं।"
                : "Your profile is stored only for account sync and can be wiped anytime from /account. Parsed reports are saved only if you opt in."}
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white shadow-xs hover:bg-brand-800 disabled:opacity-50"
          >
            <span>
              {loading
                ? lang === "hi"
                  ? "खाता बन रहा है..."
                  : "Creating account..."
                : lang === "hi"
                ? "खाता बनाएं"
                : "Create account"}
            </span>
          </button>
        </form>

        <div className="space-y-2 border-t border-slate-100 pt-4 text-xs">
          <Link
            href="/"
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 font-bold text-slate-800 hover:bg-slate-100"
          >
            <span>{lang === "hi" ? "गेस्ट के रूप में जारी रखें" : "Continue as guest"}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <p className="text-center text-slate-600">
            {lang === "hi" ? "पहले से खाता है? " : "Already have an account? "}
            <Link href="/login" className="font-semibold text-brand-700 hover:underline">
              {lang === "hi" ? "साइन इन करें" : "Sign in"}
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
