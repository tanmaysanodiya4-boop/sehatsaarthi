"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Home, PhoneCall, RotateCcw } from "lucide-react";
import { useLang } from "@/lib/i18n";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { lang } = useLang();

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm sm:p-10">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <AlertTriangle className="h-7 w-7" />
      </div>

      <p className="mt-4 text-xs font-bold uppercase tracking-wider text-red-600">
        500 · Application Error
      </p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
        {lang === "hi"
          ? "कुछ तकनीकी समस्या आ गई है"
          : "Something unexpected went wrong"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {lang === "hi"
          ? "आपका लोकल डेटा सुरक्षित है। कृपया पुनः प्रयास करें या होम पेज पर लौटें। आपात स्थिति में सीधे 108 पर कॉल करें।"
          : "Your local data remains safe on this device. Please try again or return home. In a medical emergency, call 108 immediately."}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59]"
        >
          <RotateCcw className="h-4 w-4" />
          <span>{lang === "hi" ? "पुनः प्रयास करें" : "Try again"}</span>
        </button>

        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-[#0F766E] hover:text-[#0F766E]"
        >
          <Home className="h-4 w-4" />
          <span>{lang === "hi" ? "होम पर लौटें" : "Back to Home"}</span>
        </Link>

        <a
          href="tel:108"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700"
        >
          <PhoneCall className="h-4 w-4" />
          <span>{lang === "hi" ? "आपातकाल 108" : "Emergency 108"}</span>
        </a>
      </div>
    </div>
  );
}
