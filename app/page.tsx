"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardList,
  GitCompare,
  IndianRupee,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { UpcomingRemindersBanner } from "@/components/UpcomingRemindersBanner";
import { AsliKharchaCompactCard } from "@/components/AsliKharchaCompactCard";

export default function HomePage() {
  const { t } = useLang();

  const featureCards = [
    {
      href: "/assistant",
      key: "assistant" as const,
      icon: Stethoscope,
      accent: "bg-teal-50 text-[#0F766E]",
    },
    {
      href: "/cost",
      key: "cost" as const,
      icon: IndianRupee,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      href: "/hospitals",
      key: "hospitals" as const,
      icon: Building2,
      accent: "bg-sky-50 text-sky-700",
    },
    {
      href: "/compare",
      key: "compare" as const,
      icon: GitCompare,
      accent: "bg-indigo-50 text-indigo-700",
    },
    {
      href: "/plan",
      key: "plan" as const,
      icon: ClipboardList,
      accent: "bg-amber-50 text-amber-700",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Visible Medical Disclaimer Banner */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <span>{t.disclaimer}</span>
      </div>

      {/* Upcoming Health Plan Reminders (shown when plans have today/tomorrow/overdue steps) */}
      <UpcomingRemindersBanner />

      {/* Hero Section */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] ring-1 ring-teal-200">
              <ShieldCheck className="h-4 w-4" />
              <span>{t.brandName} · Tier 2 / Tier 3 India</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
              {t.tagline}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.subtitle}
            </p>

            {/* Primary Navigation CTAs */}
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
              <Link
                href="/assistant"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-6 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#115E59]"
              >
                <Stethoscope className="h-5 w-5" />
                <span>{t.startAssistantBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href="/hospitals"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3.5 text-base font-semibold text-slate-800 transition-colors hover:border-[#0F766E]/40 hover:bg-teal-50/50 hover:text-[#0F766E]"
              >
                <Building2 className="h-5 w-5 text-[#0F766E]" />
                <span>{t.exploreHospitalsBtn}</span>
              </Link>
            </div>
          </div>

          {/* Big Red Emergency 108 Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-red-700">
                {t.emergencySub}
              </p>
              <Link
                href="/hospitals?mode=emergency"
                className="mt-4 flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-red-600 px-6 py-4 text-lg font-bold text-white shadow-md transition-transform hover:bg-red-700 active:scale-[0.99]"
              >
                <PhoneCall className="h-6 w-6 shrink-0" />
                <span>{t.emergencyBtn}</span>
              </Link>
              <a
                href="tel:108"
                className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>108 Direct Ambulance Dial</span>
              </a>

              <div className="mt-5 grid grid-cols-2 gap-3 text-xs font-medium text-slate-700">
                <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                  {t.stats.hospitals}
                </div>
                <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                  {t.stats.cities}
                </div>
                <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                  {t.stats.treatments}
                </div>
                <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                  {t.stats.transparent}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Signature Module: Asli Kharcha */}
      <AsliKharchaCompactCard />

      {/* 5 Feature Module Cards */}
      <section className="space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {t.modulesHeading}
          </h2>
          <p className="text-sm text-slate-600 sm:text-base">
            {t.modulesSubheading}
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featureCards.map((card) => {
            const Icon = card.icon;
            const copy = t.features[card.key];

            return (
              <Link
                key={card.href}
                href={card.href}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#0F766E]/40 hover:shadow-md"
              >
                <div>
                  <div
                    className={`mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl ${card.accent}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-[#0F766E]">
                    {copy.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {copy.desc}
                  </p>
                </div>

                <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E]">
                  <span>{t.openModule}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
