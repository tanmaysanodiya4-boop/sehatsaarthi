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
      accent: "bg-teal-50 text-[#0F766E]",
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
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" />
        <p>{tp.disclaimer}</p>
      </div>

      <section className="rounded-2xl border border-teal-100 bg-white p-6 shadow-sm sm:p-8">
        <span className="inline-flex rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0F766E]">
          {tp.badge}
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">
          {tp.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
          {tp.subtitle}
        </p>
      </section>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.href}
              href={tool.href}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#0F766E] hover:shadow-md"
            >
              <div>
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl ${tool.accent}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900 group-hover:text-[#0F766E]">
                  {tool.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {tool.desc}
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E]">
                <span>{tp.openTool}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
