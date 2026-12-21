"use client";

import React from "react";
import Link from "next/link";
import { BookOpen, Building2, Compass, Home, PhoneCall } from "lucide-react";
import { useLang } from "@/lib/i18n";

export default function NotFoundPage() {
  const { lang } = useLang();

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <Compass className="h-7 w-7" />
      </div>

      <p className="mt-4 text-xs font-bold uppercase tracking-wider text-brand-700">
        404 · Page Not Found
      </p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
        {lang === "hi"
          ? "क्षमा करें, यह पृष्ठ नहीं मिला"
          : "We could not find that page"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {lang === "hi"
          ? "आप जिस लिंक को खोज रहे हैं वह उपलब्ध नहीं है। नीचे दिए गए मुख्य विकल्पों से अपनी स्वास्थ्य यात्रा जारी रखें।"
          : "The link you followed may be outdated or mistyped. Jump straight to care navigation, cost estimation, or emergency help below."}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
        >
          <Home className="h-4 w-4" />
          <span>{lang === "hi" ? "होम पर लौटें" : "Back to Home"}</span>
        </Link>

        <Link
          href="/hospitals"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-brand-700 hover:text-brand-700"
        >
          <Building2 className="h-4 w-4 text-brand-700" />
          <span>{lang === "hi" ? "अस्पताल खोजें" : "Find Hospitals"}</span>
        </Link>

        <Link
          href="/health"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-brand-700 hover:text-brand-700"
        >
          <BookOpen className="h-4 w-4 text-brand-700" />
          <span>{lang === "hi" ? "स्वास्थ्य कोश" : "Health Library"}</span>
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
