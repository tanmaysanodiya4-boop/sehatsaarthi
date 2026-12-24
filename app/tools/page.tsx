"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Building2,
  ClipboardList,
  FileHeart,
  GitCompare,
  IndianRupee,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { useLang } from "@/lib/i18n";

export default function ToolsHubPage() {
  const { lang, t } = useLang();
  const tp = t.toolsPage;

  const tools = [
    {
      href: "/assistant",
      title: t.features.assistant.title,
      desc: t.features.assistant.desc,
      icon: Stethoscope,
      accent: "bg-brand-50 text-brand-700",
    },
    {
      href: "/cost",
      title: t.features.cost.title,
      desc: t.features.cost.desc,
      icon: IndianRupee,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      href: "/cost?view=real",
      title: t.asliKharchaPage.title,
      desc: t.asliKharchaPage.subtitle,
      icon: Sparkles,
      accent: "bg-amber-50 text-amber-700",
    },
    {
      href: "/scan?mode=bill",
      title: t.billCheckPage.title,
      desc: t.billCheckPage.subtitle,
      icon: ReceiptText,
      accent: "bg-rose-50 text-rose-700",
    },
    {
      href: "/scan?mode=report",
      title: t.reportPage.title,
      desc: t.reportPage.subtitle,
      icon: FileHeart,
      accent: "bg-indigo-50 text-indigo-700",
    },
    {
      href: "/find-care",
      title: t.features.hospitals.title,
      desc: t.features.hospitals.desc,
      icon: Building2,
      accent: "bg-sky-50 text-sky-700",
    },
    {
      href: "/compare",
      title: t.features.compare.title,
      desc: t.features.compare.desc,
      icon: GitCompare,
      accent: "bg-violet-50 text-violet-700",
    },
    {
      href: "/appointments",
      title: lang === "hi" ? "मेरे अपॉइंटमेंट्स" : "My Appointments",
      desc:
        lang === "hi"
          ? "इलाज के बजट, अस्पताल विज़िट की तारीखें और काउंटडाउन रिमाइंडर देखें।"
          : "Track upcoming hospital visits, planned budgets, and days-left reminders.",
      icon: ClipboardList,
      accent: "bg-orange-50 text-orange-700",
    },
    {
      href: "/health",
      title: t.features.health.title,
      desc: t.features.health.desc,
      icon: BookOpen,
      accent: "bg-cyan-50 text-cyan-700",
    },
    {
      href: "/trust",
      title:
        lang === "hi"
          ? "AI मॉडल पारदर्शिता एवं भरोसा कार्ड"
          : "ML Model Card & Transparency",
      desc:
        lang === "hi"
          ? "सिंथेटिक डेटा सीमाएं, MAE/RMSE मेट्रिक्स और सिमुलेशन मान्यताएं देखें।"
          : "Inspect ML cost model error metrics, baseline comparison, and synthetic data assumptions.",
      icon: ShieldCheck,
      accent: "bg-slate-100 text-slate-700",
    },
  ];

  return (
    <div className="space-y-8">
      <section className="sm:rounded-3xl sm:bg-gradient-to-br sm:from-night sm:to-[#0E473F] sm:p-8 sm:text-white">
        <span className="hidden sm:inline-flex rounded-full border border-brand-400/30 bg-brand-500/15 px-3 py-1 text-xs font-semibold text-brand-200">
          {tp.badge}
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 sm:mt-3 sm:text-3xl sm:text-white">
          {tp.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 max-sm:hidden sm:text-base sm:text-brand-100/85">
          {tp.subtitle}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 sm:mt-3 sm:text-xs sm:text-brand-200/75">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{tp.disclaimer}</span>
        </p>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.href}
              href={tool.href}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-brand-700 hover:shadow-md sm:flex-col sm:items-stretch sm:p-6"
            >
              <div className="flex min-w-0 items-center gap-4 sm:block">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${tool.accent}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <h2 className="font-sans text-base font-bold sm:mt-4 sm:font-display sm:text-lg text-slate-900 group-hover:text-brand-700">
                  {tool.title}
                </h2>
                <p className="mt-2 text-sm text-slate-600 max-sm:hidden">
                  {tool.desc}
                </p>
              </div>
              <div className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-700 sm:mt-5">
                <span className="max-sm:hidden">{tp.openTool}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
