"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  Cpu,
  FileHeart,
  GitCompare,
  IndianRupee,
  Lock,
  PhoneCall,
  PlayCircle,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Wifi,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { DataSources } from "@/components/DataSources";
import { calculateRealCost } from "@/lib/realCost";
import { formatInr } from "@/components/CostCharts";
import { NextAppointmentWidget } from "@/components/NextAppointmentWidget";

export default function HomePage() {
  const { lang, t } = useLang();
  const { trustCounts } = useDataTrust();

  // Signature comparison preview computed live from Asli Kharcha engine (Synthetic Bhopal Knee Replacement from Sehore)
  const signaturePreview = useMemo(() => {
    return calculateRealCost({
      treatmentId: "trt-07",
      hospitalId: "bhp-05",
      roomType: "general",
      homeTownId: "twn-sehore",
      attendants: 2,
      dailyWageLost: 600,
      savings: 45000,
      eligibility: {
        hasAyushmanCard: "yes",
        age70Plus: false,
        incomeBand: "low",
      },
      privateInsuranceCover: 0,
    });
  }, []);

  const featureCards = [
    {
      href: "/assistant",
      key: "assistant" as const,
      icon: Stethoscope,
      accent: "bg-teal-50 text-[#0F766E]",
    },
    {
      href: "/health",
      key: "health" as const,
      icon: BookOpen,
      accent: "bg-cyan-50 text-cyan-700",
    },
    {
      href: "/cost",
      key: "cost" as const,
      icon: IndianRupee,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      href: "/find-care",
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
      href: "/appointments",
      key: "plan" as const,
      icon: Calendar,
      accent: "bg-amber-50 text-amber-700",
    },
  ];

  const facilityCount = trustCounts.totalFacilities.toLocaleString("en-IN");
  const statStrip: Array<{
    icon: typeof Building2;
    value: string;
    label: string;
    href?: string;
  }> = [
    {
      icon: Building2,
      value: lang === "hi" ? `${facilityCount} अस्पताल` : `${facilityCount} Hospitals`,
      label: lang === "hi" ? "मानचित्र पर (OpenStreetMap)" : "Mapped (OpenStreetMap)",
    },
    {
      icon: Cpu,
      value: lang === "hi" ? "व्याख्या-योग्य खर्च मॉडल" : "Explainable cost model",
      label: lang === "hi" ? "त्रुटि बनाम फॉर्मूला देखें →" : "See error vs formula →",
      href: "/trust#model-card",
    },
    {
      icon: Lock,
      value: lang === "hi" ? "100% ब्राउज़र OCR" : "100% Browser OCR",
      label: lang === "hi" ? "बिना लॉगिन · डिवाइस पर" : "Zero Upload · Local Plan",
    },
    {
      icon: Wifi,
      value: lang === "hi" ? "EN + हिंदी PWA" : "EN + हिंदी PWA",
      label: lang === "hi" ? "ऑफ़लाइन तैयार" : "Offline Capable",
    },
  ];

  const threeSteps = [
    {
      num: "01",
      title:
        lang === "hi"
          ? "लक्षण समझें और सही विभाग पाएं"
          : "Check Symptoms & Right Department",
      desc:
        lang === "hi"
          ? "अंग्रेज़ी, हिंदी या हिंग्लिश में लक्षण बताएं। आपातकाल होने पर सीधे 108/112 कार्ड और नज़दीकी ER अस्पताल दिखते हैं।"
          : "Describe symptoms in EN, Hindi, or Hinglish. Rules detect urgency instantly, surface 108 emergency hospitals if urgent, and never invent a diagnosis.",
      href: "/assistant",
      cta: lang === "hi" ? "सहायक खोलें" : "Open Assistant",
    },
    {
      num: "02",
      title:
        lang === "hi"
          ? "स्टीकर बनाम असली खर्च देखें और तुलना करें"
          : "See Real Cost & Compare Hospitals",
      desc:
        lang === "hi"
          ? "अस्पताल बिल के अलावा आयुष्मान PM-JAY, जन औषधि जेनेरिक, गांव से यात्रा, परिजन खर्च और दिहाड़ी नुकसान जोड़कर सही अस्पताल चुनें।"
          : "Go beyond hospital sticker price: include Ayushman PM-JAY, Jan Aushadhi generics, travel, attendant food/stay, and lost wages, then compare side by side.",
      href: "/cost?view=real",
      cta: lang === "hi" ? "असली खर्च देखें" : "Open Asli Kharcha",
    },
    {
      num: "03",
      title:
        lang === "hi"
          ? "बिल/रिपोर्ट जांचें और अपॉइंटमेंट सहेजें"
          : "Scan Bills/Reports & Track Appointments",
      desc:
        lang === "hi"
          ? "बढ़ाए गए अस्पताल बिल या लैब रिपोर्ट को सीधे ब्राउज़र में पढ़ें और कैलेंडर रिमाइंडर (.ics) व बजट के साथ अपॉइंटमेंट सहेजें।"
          : "Scan hospital bills and lab reports privately in-browser with Tesseract OCR, flag overcharges, and save appointments with .ics calendar reminders locally.",
      href: "/scan?mode=bill",
      cta: lang === "hi" ? "बिल/रिपोर्ट स्कैन खोलें" : "Open Scan Tool",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Visible Medical Disclaimer Banner */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
        <span>{t.disclaimer}</span>
      </div>

      {/* Next Appointment Reminder Widget (with full-width red days-left bar) */}
      <NextAppointmentWidget />

      {/* SIGNATURE FEATURE LEAD: Sticker Price vs Your Real Cost + Emergency 108 */}
      <section className="rounded-2xl border border-teal-200/80 bg-white p-6 shadow-sm sm:p-8 lg:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] ring-1 ring-teal-200">
              <ShieldCheck className="h-4 w-4" />
              <span>{t.brandName} · Tier 2 / Tier 3 India</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
              {t.tagline}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.subtitle}
            </p>

            {/* Primary Actions: Signature Asli Kharcha + Guided Demo + Assistant */}
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
              <Link
                href="/cost?view=real"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-6 py-3.5 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#115E59]"
              >
                <Sparkles className="h-5 w-5" />
                <span>
                  {lang === "hi"
                    ? "अपना असली खर्च जांचें"
                    : "Check Sticker vs Real Cost"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href="/demo"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-[#0F766E]/30 bg-teal-50/70 px-5 py-3.5 text-base font-bold text-[#0F766E] transition-colors hover:bg-teal-100"
              >
                <PlayCircle className="h-5 w-5" />
                <span>
                  {lang === "hi" ? "5-चरण डेमो शुरू करें" : "Start 5-Step Demo"}
                </span>
              </Link>

              <Link
                href="/assistant"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-base font-semibold text-slate-800 transition-colors hover:border-[#0F766E]/40 hover:bg-teal-50/50 hover:text-[#0F766E]"
              >
                <Stethoscope className="h-5 w-5 text-[#0F766E]" />
                <span>{t.startAssistantBtn}</span>
              </Link>
            </div>
          </div>

          {/* Big Red Emergency 108 Action Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border-2 border-red-200 bg-red-50/80 p-6 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-red-700">
                {t.emergencySub}
              </p>
              <Link
                href="/emergency"
                className="mt-4 flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-red-600 px-6 py-4 text-lg font-bold text-white shadow-md transition-transform hover:bg-red-700 active:scale-[0.99]"
              >
                <PhoneCall className="h-6 w-6 shrink-0" />
                <span>{t.emergencyBtn}</span>
              </Link>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <a
                  href="tel:108"
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span>108 Ambulance</span>
                </a>
                <a
                  href="tel:112"
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span>112 Emergency</span>
                </a>
              </div>
              <p className="mt-3 text-center text-[11px] font-medium text-red-900/80">
                {lang === "hi"
                  ? "मानसिक स्वास्थ्य हेल्पलाइन: Tele-MANAS 14416"
                  : "Mental health crisis support: Tele-MANAS 14416"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Big "Sticker Price vs Your Real Cost" Signature Spotlight */}
      <section
        aria-labelledby="asli-spotlight-heading"
        className="rounded-2xl border-2 border-[#0F766E]/30 bg-gradient-to-br from-teal-50/90 via-white to-emerald-50/70 p-6 shadow-sm sm:p-8"
      >
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] px-3 py-1 text-xs font-bold text-white">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {lang === "hi"
                  ? "प्रमुख इंजन · असली खर्च"
                  : "Signature Feature · Asli Kharcha"}
              </span>
            </span>

            <h2
              id="asli-spotlight-heading"
              className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
            >
              {lang === "hi"
                ? "स्टीकर कीमत बनाम आपका असली जेब खर्च"
                : "Sticker Price vs Your Real Out-of-Pocket Cost"}
            </h2>

            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              {lang === "hi"
                ? "अस्पतालों के विज्ञापन में दिखने वाली कीमत अधूरी होती है। सेहतसारथी आयुष्मान PM-JAY, जन औषधि जेनेरिक, कस्बे/गांव से यात्रा, परिजन के ठहरने और दिहाड़ी नुकसान को जोड़कर वास्तविक खर्च दिखाता है।"
                : "Hospital rate cards miss half the story. For a sample knee replacement in Bhopal from Sehore, our engine calculates scheme deductions, Jan Aushadhi medicine savings, plus family travel, lodging, and lost daily wages."}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/cost?view=real"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#115E59]"
              >
                <span>
                  {lang === "hi"
                    ? "अपना असली खर्च निकालें"
                    : "Calculate Your Asli Kharcha"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/scan?mode=bill"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:border-[#0F766E] hover:text-[#0F766E]"
              >
                <ReceiptText className="h-4 w-4 text-[#0F766E]" />
                <span>
                  {lang === "hi" ? "बिल जांचें" : "Check a Hospital Bill"}
                </span>
              </Link>
            </div>
          </div>

          {/* Live Engine Waterfall Comparison Card */}
          {signaturePreview && (
            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === "hi" ? "अस्पताल का स्टीकर खर्च" : "Hospital Sticker Price"}
                </p>
                <p className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">
                  {formatInr(signaturePreview.stickerPrice.expected)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {signaturePreview.treatmentName} ({signaturePreview.hospitalName})
                </p>
              </div>

              <div className="rounded-2xl border-2 border-[#0F766E] bg-white p-5 shadow-xs">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  {lang === "hi" ? "आपका संभावित असली खर्च" : "Your Likely Real Cost"}
                </p>
                <p className="mt-2 text-2xl font-black text-[#0F766E] sm:text-3xl">
                  {formatInr(signaturePreview.realOutOfPocket.expected)}
                </p>
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  −{formatInr(signaturePreview.schemeCoverage.expected)} PM-JAY · −
                  {formatInr(signaturePreview.medicinesSaving.expected)} Generics
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                  <span className="font-semibold">
                    {lang === "hi"
                      ? "अदृश्य खर्च जोड़े गए (यात्रा + ठहरना + 6 दिन दिहाड़ी):"
                      : "Hidden costs added (Sehore travel + food/stay + wages):"}
                  </span>
                  <span className="font-bold text-amber-800">
                    +{formatInr(signaturePreview.indirectCosts.total)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Stat Strip */}
      <section aria-label="Platform highlights" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statStrip.map((item) => {
          const Icon = item.icon;
          const Wrapper = (item.href ? Link : "div") as React.ElementType;
          return (
            <Wrapper
              key={item.value}
              {...(item.href ? { href: item.href } : {})}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                  {item.value}
                </p>
                <p className="truncate text-xs text-slate-500">{item.label}</p>
              </div>
            </Wrapper>
          );
        })}
      </section>

      <DataSources variant="compact" />

      {/* 3 Steps Care Journey */}
      <section aria-labelledby="three-steps-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="three-steps-heading"
            className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
          >
            {lang === "hi"
              ? "सेहतसारथी कैसे काम करता है — 3 आसान कदम"
              : "How SehatSaarthi Works in 3 Simple Steps"}
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {threeSteps.map((st) => (
            <div
              key={st.num}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div>
                <span className="inline-flex rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-extrabold text-[#0F766E]">
                  {lang === "hi" ? `कदम ${st.num}` : `STEP ${st.num}`}
                </span>
                <h3 className="mt-3 text-lg font-bold text-slate-900">
                  {st.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {st.desc}
                </p>
              </div>
              <Link
                href={st.href}
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#0F766E] hover:underline"
              >
                <span>{st.cta}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* All Core Feature Module Cards */}
      <section className="space-y-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {t.modulesHeading}
            </h2>
            <p className="text-sm text-slate-600 sm:text-base">
              {t.modulesSubheading}
            </p>
          </div>
          <Link
            href="/scan?mode=report"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline"
          >
            <FileHeart className="h-4 w-4" />
            <span>
              {lang === "hi" ? "लैब रिपोर्ट सारांशक" : "Lab Report Summarizer"}
            </span>
          </Link>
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
