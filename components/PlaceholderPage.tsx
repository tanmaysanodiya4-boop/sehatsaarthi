"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";
import { useLang } from "@/lib/i18n";

interface PlaceholderPageProps {
  featureKey: "assistant" | "cost" | "hospitals" | "compare" | "plan";
  icon: React.ReactNode;
}

/**
 * Reusable placeholder view for scaffolded routes before full feature build-out.
 */
export function PlaceholderPage({ featureKey, icon }: PlaceholderPageProps) {
  const { t } = useLang();
  const feature = t.features[featureKey];

  return (
    <div className="mx-auto max-w-2xl py-6 sm:py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            {icon}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
            <Clock className="h-3.5 w-3.5" />
            {t.comingSoonBadge}
          </span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {feature.title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          {feature.desc}
        </p>

        <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 ring-1 ring-slate-200/70">
          {t.comingSoonDesc}
        </div>

        <div className="mt-8">
          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-brand-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.backHome}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
