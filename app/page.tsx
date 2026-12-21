"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Building2,
  IndianRupee,
  PhoneCall,
  Search,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { NextAppointmentWidget } from "@/components/NextAppointmentWidget";

/**
 * Clean, modern interactive Home page starter shell.
 * Keeps hospital discovery & detailed panels inside their dedicated routes/menus
 * so the landing canvas stays uncluttered and ready for custom content sections.
 */
export default function HomePage() {
  const { lang, t } = useLang();
  const router = useRouter();
  const [quickQuery, setQuickQuery] = useState("");

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) {
      router.push("/assistant");
      return;
    }
    const lower = q.toLowerCase();
    if (/(cost|price|kharcha|bill|rupee|fee|estimate)/i.test(lower)) {
      router.push("/cost?view=real");
    } else if (/(hospital|doctor|clinic|near|map)/i.test(lower)) {
      router.push(`/find-care?tab=hospitals`);
    } else {
      router.push(`/assistant?q=${encodeURIComponent(q)}`);
    }
  };

  const quickPrompts = [
    {
      labelEn: "Fever & body ache",
      labelHi: "बुखार और शरीर दर्द",
      href: `/assistant?q=${encodeURIComponent("I have fever and body ache")}`,
    },
    {
      labelEn: "Check treatment cost",
      labelHi: "इलाज का खर्च देखें",
      href: "/cost?view=real",
    },
    {
      labelEn: "Find nearby hospitals",
      labelHi: "नज़दीकी अस्पताल खोजें",
      href: "/find-care?tab=hospitals",
    },
    {
      labelEn: "Browse Health Book",
      labelHi: "हेल्थ बुक पढ़ें",
      href: "/health",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Upcoming Appointment Reminder (renders only if saved) */}
      <NextAppointmentWidget />

      {/* Modern Interactive Hero Shell */}
      <section className="relative overflow-hidden rounded-3xl border border-teal-500/20 bg-gradient-to-br from-[#071C19] via-[#0B2823] to-[#0E473F] p-6 text-white shadow-xl sm:p-10 lg:p-12">
        {/* Subtle ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-teal-400/15 blur-3xl"
        />

        <div className="relative mx-auto max-w-3xl space-y-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3.5 py-1.5 text-xs font-semibold text-teal-200 backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-teal-300" />
            <span>
              {lang === "hi"
                ? "स्मार्ट स्वास्थ्य और खर्च मार्गदर्शन"
                : "Smart Healthcare & Real Cost Companion"}
            </span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            {t.tagline}
          </h1>

          <p className="mx-auto max-w-xl text-sm leading-relaxed text-teal-100/80 sm:text-base">
            {t.subtitle}
          </p>

          {/* Interactive Search / Prompt Bar */}
          <form
            onSubmit={handleQuickSearch}
            className="mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-white/15 bg-white/10 p-1.5 backdrop-blur-md transition focus-within:border-teal-300/60 focus-within:bg-white/15"
          >
            <Search className="ml-3 h-4 w-4 shrink-0 text-teal-200/80" />
            <input
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder={
                lang === "hi"
                  ? "लक्षण पूछें, इलाज का खर्च देखें या अस्पताल खोजें..."
                  : "Ask about symptoms, treatment cost, or hospitals..."
              }
              aria-label={
                lang === "hi" ? "त्वरित स्वास्थ्य खोज" : "Quick healthcare search"
              }
              className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm text-white placeholder:text-teal-100/50 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-teal-400 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-teal-300 sm:text-sm"
            >
              <span>{lang === "hi" ? "शुरू करें" : "Go"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          {/* Interactive Suggestion Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {quickPrompts.map((chip) => (
              <Link
                key={chip.href}
                href={chip.href}
                className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-teal-100 transition hover:border-teal-300/40 hover:bg-teal-500/20 hover:text-white"
              >
                {lang === "hi" ? chip.labelHi : chip.labelEn}
              </Link>
            ))}
          </div>

          {/* Primary Quick Actions */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/assistant"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#0B2823] shadow-sm transition hover:-translate-y-0.5 hover:bg-teal-50"
            >
              <Stethoscope className="h-4 w-4 text-[#0F766E]" />
              <span>{lang === "hi" ? "हेल्थ चेक शुरू करें" : "Start Health Check"}</span>
            </Link>

            <Link
              href="/cost?view=real"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <IndianRupee className="h-4 w-4 text-teal-300" />
              <span>{lang === "hi" ? "असली खर्च अनुमान" : "Asli Kharcha"}</span>
            </Link>

            <Link
              href="/find-care"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-teal-50 transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <Building2 className="h-4 w-4 text-teal-300" />
              <span>{lang === "hi" ? "अस्पताल" : "Hospitals"}</span>
            </Link>

            <Link
              href="/health"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-teal-50 transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <BookOpen className="h-4 w-4 text-teal-300" />
              <span>{lang === "hi" ? "हेल्थ बुक" : "Health Book"}</span>
            </Link>

            <Link
              href="/emergency"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-red-600/90 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-red-500"
            >
              <PhoneCall className="h-4 w-4" />
              <span>108</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Clean Minimal Home Canvas (open space for upcoming home sections) */}
      <section
        aria-label={lang === "hi" ? "होम कंटेंट क्षेत्र" : "Home canvas"}
        className="rounded-3xl border border-dashed border-slate-200 bg-white/70 p-8 text-center shadow-xs"
      >
        <p className="text-sm font-semibold text-slate-700">
          {lang === "hi"
            ? "ऊपर दिए गए मेनू या बाएँ डैशबोर्ड से सभी सुविधाएं तुरंत खोलें।"
            : "Use the quick search above, top dropdown tabs, or the Dashboard drawer to explore any module."}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {t.disclaimer}
        </p>
      </section>
    </div>
  );
}
