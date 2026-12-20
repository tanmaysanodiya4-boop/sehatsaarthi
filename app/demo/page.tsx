"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  GitCompare,
  IndianRupee,
  PlayCircle,
  ReceiptText,
  RotateCcw,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { analyze } from "@/lib/symptomEngine";
import { estimate } from "@/lib/costEstimator";
import { calculateRealCost } from "@/lib/realCost";
import { SYNTHETIC_SAMPLE_BILLS, parseBillText } from "@/lib/billParser";
import { analyzeBill } from "@/lib/billAnalyzer";
import { formatInr } from "@/components/CostCharts";
import {
  PENDING_PLAN_KEY,
  PLANS_STORAGE_KEY,
  PROFILE_STORAGE_KEY,
  clearAllPlanData,
} from "@/lib/planStore";
import { useCompare } from "@/lib/compareStore";

const COMPARE_IDS = ["bhp-01", "bhp-05", "bhp-06"];

export default function DemoModePage() {
  const { lang } = useLang();
  const { clearCompare, toggleCompare, isSelected } = useCompare();

  const [activeStep, setActiveStep] = useState<number>(0);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  // Live precomputed sample outputs across the 5-step pipeline
  const demoData = useMemo(() => {
    const samplePromptEn =
      "My mother (62) has severe knee pain while walking up stairs and joint swelling for 2 weeks";
    const samplePromptHi =
      "मेरी माँ (62 वर्ष) को सीढ़ियां चढ़ते समय घुटने में तेज दर्द और सूजन है";

    const assistantPreview = analyze(samplePromptEn, lang);

    const costPreview = estimate({
      treatmentId: "trt-07",
      city: "Bhopal",
      hospitalType: "private",
      roomType: "semi-private",
      ageBand: "56+",
    });

    const realCostEmpanelled = calculateRealCost({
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

    const realCostNonEmpanelled = calculateRealCost({
      treatmentId: "trt-07",
      hospitalId: "bhp-06",
      roomType: "semi-private",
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

    const inflatedSample =
      SYNTHETIC_SAMPLE_BILLS.find((s) => s.id === "inflated") ??
      SYNTHETIC_SAMPLE_BILLS[0];
    const parsedBill = parseBillText(inflatedSample.rawText);
    const billAudit = analyzeBill({
      items: parsedBill.items,
      treatmentId: inflatedSample.treatmentId,
      city: inflatedSample.city,
      hospitalType: inflatedSample.hospitalType,
      roomType: inflatedSample.roomType,
      statedTotal: parsedBill.statedTotal,
    });

    return {
      samplePromptEn,
      samplePromptHi,
      assistantPreview,
      costPreview,
      realCostEmpanelled,
      realCostNonEmpanelled,
      inflatedSample,
      billAudit,
    };
  }, [lang]);

  const steps = [
    {
      id: "assistant",
      num: 1,
      icon: Stethoscope,
      title:
        lang === "hi"
          ? "चरण 1: लक्षण सहायक (AI Assistant)"
          : "Step 1: Symptom Assistant",
      badge: lang === "hi" ? "नियम + Gemini · कोई निदान नहीं" : "Rules + LLM · No Diagnosis",
      summary:
        lang === "hi"
          ? "रोगी हिंदी, अंग्रेज़ी या हिंग्लिश में लक्षण लिखता है। पारदर्शी नियम इंजन तुरंत सही विभाग (Orthopedics), तात्कालिकता और संभावित उपचार पैकेज चुनता है।"
          : "A family describes symptoms in EN, Hindi, or Hinglish. Deterministic rules immediately pick the department (Orthopedics), urgency level, and linked treatment.",
      sampleInput: lang === "hi" ? demoData.samplePromptHi : demoData.samplePromptEn,
      metrics: [
        {
          label: lang === "hi" ? "सुझाया गया विभाग" : "Department",
          value: demoData.assistantPreview.primarySpecialty,
        },
        {
          label: lang === "hi" ? "तात्कालिकता" : "Urgency",
          value: demoData.assistantPreview.urgency.toUpperCase(),
        },
        {
          label: lang === "hi" ? "मिलते शब्द" : "Matched Keywords",
          value: demoData.assistantPreview.matchedKeywords.join(", ") || "knee pain",
        },
      ],
      ctaHref: `/assistant?q=${encodeURIComponent(demoData.samplePromptEn)}`,
      ctaLabel:
        lang === "hi"
          ? "लाइव AI सहायक खोलें"
          : "Open Step 1 in Live AI Assistant",
    },
    {
      id: "cost",
      num: 2,
      icon: IndianRupee,
      title:
        lang === "hi"
          ? "चरण 2: ML खर्च अनुमानक (Cost Estimator)"
          : "Step 2: ML Cost Estimator",
      badge: lang === "hi" ? "120 ग्रेडिएंट बूस्टेड ट्री" : "120 Gradient Boosted Trees",
      summary:
        lang === "hi"
          ? "टोटल नी रिप्लेसमेंट (भोपाल, निजी अस्पताल, सेमी-प्राइवेट रूम, 56+ आयु) के लिए ML मॉडल अनुमानित स्टीकर कीमत, P10–P90 सीमा और 5-मद विवरण दिखाता है।"
          : "For Total Knee Replacement (Bhopal, Private Hospital, Semi-Private Room, Age 56+), the trained GBT model computes sticker price range, confidence %, and itemized split.",
      sampleInput: "Total Knee Replacement · Bhopal · Private · Semi-Private · 56+",
      metrics: [
        {
          label: lang === "hi" ? "ML अनुमान (अपेक्षित)" : "ML Expected Estimate",
          value: demoData.costPreview
            ? formatInr(demoData.costPreview.mlEstimate)
            : "—",
        },
        {
          label: lang === "hi" ? "अनुमानित सीमा" : "Confidence Range",
          value: demoData.costPreview
            ? `${formatInr(demoData.costPreview.range.low)} – ${formatInr(
                demoData.costPreview.range.high
              )}`
            : "—",
        },
        {
          label: lang === "hi" ? "विश्वास स्कोर" : "Model Confidence",
          value: demoData.costPreview
            ? `${demoData.costPreview.confidencePercent}%`
            : "—",
        },
      ],
      ctaHref:
        "/cost?treatment=trt-07&city=Bhopal&hospitalType=private&roomType=semi-private",
      ctaLabel:
        lang === "hi"
          ? "लाइव खर्च अनुमानक खोलें"
          : "Open Step 2 in Live Cost Estimator",
    },
    {
      id: "asli-kharcha",
      num: 3,
      icon: Sparkles,
      title:
        lang === "hi"
          ? "चरण 3: असली खर्च (Signature Real Cost)"
          : "Step 3: Asli Kharcha (Real Out-of-Pocket)",
      badge: lang === "hi" ? "प्रमुख सुविधा" : "Signature Feature",
      summary:
        lang === "hi"
          ? "स्टीकर कीमत वास्तविक बिल नहीं होती। सिहोर से आने वाले परिवार के लिए PM-JAY सूचीबद्ध ट्रस्ट अस्पताल vs गैर-सूचीबद्ध निजी अस्पताल, जन औषधि बचत, यात्रा व दिहाड़ी नुकसान देखें।"
          : "Sticker price hides real life costs. Compare PM-JAY Trust Care vs Non-Empanelled Private for a Sehore family including Jan Aushadhi generics, travel, stay, and lost daily wages.",
      sampleInput:
        "Sehore Village · 2 Attendants · ₹600/day Wage Lost · Ayushman Card: Yes",
      metrics: [
        {
          label: lang === "hi" ? "सूचीबद्ध ट्रस्ट (असली खर्च)" : "PM-JAY Trust Real Cost",
          value: demoData.realCostEmpanelled
            ? formatInr(demoData.realCostEmpanelled.realOutOfPocket.expected)
            : "—",
        },
        {
          label: lang === "hi" ? "गैर-सूचीबद्ध निजी (असली खर्च)" : "Non-PMJAY Private Real Cost",
          value: demoData.realCostNonEmpanelled
            ? formatInr(demoData.realCostNonEmpanelled.realOutOfPocket.expected)
            : "—",
        },
        {
          label: lang === "hi" ? "यात्रा+ठहरना+मजदूरी" : "Indirect Costs Included",
          value: demoData.realCostEmpanelled
            ? formatInr(demoData.realCostEmpanelled.indirectCosts.total)
            : "—",
        },
      ],
      ctaHref: "/asli-kharcha?treatment=trt-07&hospital=bhp-05",
      ctaLabel:
        lang === "hi"
          ? "लाइव असली खर्च खोलें"
          : "Open Step 3 in Live Asli Kharcha",
    },
    {
      id: "compare",
      num: 4,
      icon: GitCompare,
      title:
        lang === "hi"
          ? "चरण 4: अस्पताल तुलना (Compare Hospitals)"
          : "Step 4: Compare Hospitals Side-by-Side",
      badge: lang === "hi" ? "सरकारी बनाम ट्रस्ट बनाम निजी" : "Govt vs Trust vs Private",
      summary:
        lang === "hi"
          ? "भोपाल के 3 आर्थोपेडिक अस्पतालों (Hamidia Govt, Narmada Janseva Trust, Kolar Private) की वास्तविक लागत, दूरी, सुविधाएं और पारदर्शी 'क्यों सुझाया गया' तर्क की तुलना करें।"
          : "Compare 3 Bhopal Orthopedics hospitals side by side on sticker cost, real out-of-pocket cost, distance, facilities, and weighted recommendation score.",
      sampleInput:
        "Hamidia Medical Center (bhp-01) vs Narmada Trust (bhp-05) vs Kolar Private (bhp-06)",
      metrics: [
        { label: "Govt PM-JAY", value: "Hamidia (bhp-01)" },
        { label: "Trust PM-JAY", value: "Narmada Janseva (bhp-05)" },
        { label: "Private Non-PMJAY", value: "Kolar Ortho (bhp-06)" },
      ],
      ctaHref: `/compare?ids=${COMPARE_IDS.join(",")}&treatment=trt-07`,
      ctaLabel:
        lang === "hi"
          ? "3 अस्पताल तुलना खोलें"
          : "Open Step 4 in Live Compare",
    },
    {
      id: "bill-check",
      num: 5,
      icon: ReceiptText,
      title:
        lang === "hi"
          ? "चरण 5: अस्पताल बिल जांच (100% ब्राउज़र OCR)"
          : "Step 5: Hospital Bill Checker (Browser OCR)",
      badge: lang === "hi" ? "कोई सर्वर अपलोड नहीं" : "Zero Upload · Pure Browser Audit",
      summary:
        lang === "hi"
          ? "बढ़ाए गए सिंथेटिक बिल को हमारे लागत मॉडल से जांचें: डुप्लीकेट लाइनें, >2× ओवरचार्ज लाल फ्लैग, उचित मूल्य स्कोर और अस्पताल से पूछने के 5 सवाल देखें।"
          : "Audit a preloaded inflated hospital bill against the ML cost model: catches duplicate items, >2x overcharges, fair-price score, and 5 questions to ask billing.",
      sampleInput: lang === "hi" ? demoData.inflatedSample.labelHi : demoData.inflatedSample.labelEn,
      metrics: [
        {
          label: lang === "hi" ? "उचित मूल्य स्कोर" : "Fair Price Score",
          value: `${demoData.billAudit.fairPriceScore} / 100`,
        },
        {
          label: lang === "hi" ? "अतिरिक्त वसूली अनुमान" : "Est. Overcharge Range",
          value: `${formatInr(
            demoData.billAudit.estimatedOvercharge.low
          )} – ${formatInr(demoData.billAudit.estimatedOvercharge.high)}`,
        },
        {
          label: lang === "hi" ? "कुल बिल राशि" : "Total Billed",
          value: formatInr(demoData.billAudit.totalBilled),
        },
      ],
      ctaHref: "/bill-check?sample=inflated",
      ctaLabel:
        lang === "hi"
          ? "बढ़ाए गए बिल के साथ खोलें"
          : "Open Step 5 with Inflated Sample Bill",
    },
  ];

  const current = steps[activeStep];
  const CurrentIcon = current.icon;

  const handleLoadCompareIntoStorage = () => {
    clearCompare();
    for (const id of COMPARE_IDS) {
      if (!isSelected(id)) {
        toggleCompare(id);
      }
    }
    setResetMessage(
      lang === "hi"
        ? "डेमो के 3 भोपाल अस्पताल तुलना सूची में सहेजे गए!"
        : "Saved the 3 Bhopal demo hospitals into your local comparison store!"
    );
  };

  const handleResetDemoData = () => {
    try {
      clearAllPlanData();
      window.localStorage.removeItem(PLANS_STORAGE_KEY);
      window.localStorage.removeItem(PROFILE_STORAGE_KEY);
      window.localStorage.removeItem(PENDING_PLAN_KEY);
      window.localStorage.removeItem("sehatsaarthi_compare_ids");
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
    clearCompare();
    setActiveStep(0);
    setResetMessage(
      lang === "hi"
        ? "सभी डेमो व स्थानीय ब्राउज़र डेटा (प्लान, प्रोफ़ाइल, लंबित प्लान और तुलना सूची) साफ़ कर दिए गए हैं।"
        : "Demo data reset: cleared all local plans, health profile, pending plan, and hospital comparison selections."
    );
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div
        role="note"
        className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs font-medium text-amber-900 sm:flex-row sm:items-center sm:text-sm"
      >
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
          <span>
            {lang === "hi"
              ? "जज एवं त्वरित डेमो मोड — सभी डेटा व कीमतें सिंथेटिक और सांकेतिक हैं।"
              : "Judge & Walkthrough Demo Mode — uses preloaded synthetic patient scenarios; indicative only."}
          </span>
        </div>

        <button
          type="button"
          onClick={handleResetDemoData}
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-bold text-amber-950 shadow-xs hover:bg-amber-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>
            {lang === "hi" ? "डेमो डेटा रीसेट करें" : "Reset demo data"}
          </span>
        </button>
      </div>

      {resetMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 sm:text-sm"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{resetMessage}</span>
        </div>
      )}

      {/* Judge Demo Accounts Banner */}
      <section className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              {lang === "hi"
                ? "जजिंग के लिए डेमो खाते; वास्तविक उपयोग के लिए नहीं"
                : "Demo accounts for judging; not for real use"}
            </span>
            <h2 className="mt-1.5 text-base font-bold text-slate-900">
              {lang === "hi"
                ? "रोल-आधारित डेमो लॉगिन क्रेडेंशियल (`/login`)"
                : "Role-Based Demo Credentials (Test /account, /portal, /admin)"}
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/login"
              className="rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-bold text-white"
            >
              Open /login
            </Link>
            <Link
              href="/emergency"
              className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white"
            >
              Open /emergency
            </Link>
          </div>
        </div>
        <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
          {[
            { role: "Patient", email: "patient.demo@sehatsaarthi.in", dest: "/account" },
            { role: "Admin", email: "admin.demo@sehatsaarthi.in", dest: "/admin" },
            { role: "Bhopal Staff", email: "staff.bhopal@sehatsaarthi.in", dest: "/portal" },
            { role: "Tier 2 Staff (Indore)", email: "staff.tier2@sehatsaarthi.in", dest: "/portal" },
            { role: "Tier 3 Staff (Vidisha)", email: "staff.tier3@sehatsaarthi.in", dest: "/portal" },
          ].map((acc) => (
            <div key={acc.email} className="rounded-xl border border-teal-200 bg-white p-3">
              <p className="font-bold text-[#0F766E]">{acc.role}</p>
              <p className="mt-0.5 break-all font-mono text-[11px] text-slate-800">{acc.email}</p>
              <p className="mt-1 text-[10px] text-slate-500">
                Pass: <span className="font-mono">SehatDemo#2026</span> · {acc.dest}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Hero Header */}
      <section className="rounded-2xl border border-teal-200 bg-gradient-to-br from-[#0F766E] to-[#115E59] p-6 text-white shadow-sm sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-teal-50">
          <PlayCircle className="h-3.5 w-3.5" />
          <span>
            {lang === "hi"
              ? "5-चरण गाइडेड वॉकथ्रू"
              : "5-Step Guided Walkthrough"}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          {lang === "hi"
            ? "सेहतसारथी एंड-टू-एंड लाइव डेमो"
            : "SehatSaarthi End-to-End Patient Journey Demo"}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-teal-50/95 sm:text-base">
          {lang === "hi"
            ? "सिहोर (म.प्र.) की एक 62 वर्षीय रोगी के घुटने के दर्द से लेकर असली जेब खर्च, अस्पताल तुलना और बिल ऑडिट तक की पूरी यात्रा एक क्लिक में देखें।"
            : "Follow one realistic Tier 2/3 family scenario (a 62-year-old mother from Sehore needing knee care) across all 5 modules with live preloaded calculations."}
        </p>

        {/* 5 Step Stepper Buttons */}
        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {steps.map((s, idx) => {
            const Icon = s.icon;
            const isActive = idx === activeStep;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveStep(idx)}
                className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl p-3 text-left transition-all ${
                  isActive
                    ? "bg-white text-[#0F766E] shadow-md ring-2 ring-teal-200"
                    : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-80">
                  <Icon className="h-3.5 w-3.5" />
                  <span>Step {s.num}</span>
                </span>
                <span className="mt-0.5 line-clamp-1 text-xs font-bold">
                  {s.id === "assistant"
                    ? lang === "hi"
                      ? "सहायक"
                      : "Assistant"
                    : s.id === "cost"
                    ? lang === "hi"
                      ? "खर्च"
                      : "Cost ML"
                    : s.id === "asli-kharcha"
                    ? lang === "hi"
                      ? "असली खर्च"
                      : "Asli Kharcha"
                    : s.id === "compare"
                    ? lang === "hi"
                      ? "तुलना"
                      : "Compare"
                    : lang === "hi"
                    ? "बिल जांच"
                    : "Bill Check"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Step Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <span className="inline-flex rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200">
              {current.badge}
            </span>
            <h2 className="flex items-center gap-2.5 text-xl font-bold text-slate-900 sm:text-2xl">
              <CurrentIcon className="h-6 w-6 shrink-0 text-[#0F766E]" />
              <span>{current.title}</span>
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activeStep === 0}
              onClick={() => setActiveStep((p) => Math.max(0, p - 1))}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              {lang === "hi" ? "पिछला" : "Prev"}
            </button>
            <button
              type="button"
              disabled={activeStep === steps.length - 1}
              onClick={() =>
                setActiveStep((p) => Math.min(steps.length - 1, p + 1))
              }
              className="min-h-[40px] rounded-xl bg-teal-50 px-3.5 py-2 text-xs font-semibold text-[#0F766E] ring-1 ring-teal-200 hover:bg-teal-100 disabled:opacity-40"
            >
              {lang === "hi" ? "अगला चरण" : "Next Step"}
            </button>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-700 sm:text-base">
          {current.summary}
        </p>

        {/* Preloaded Input Preview */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {lang === "hi" ? "प्रीलोडेड डेमो इनपुट" : "Preloaded Sample Input"}
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {current.sampleInput}
          </p>
        </div>

        {/* Live Computed Output Metrics */}
        <div className="grid gap-3 sm:grid-cols-3">
          {current.metrics.map((m) => (
            <div
              key={m.label}
              className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-4"
            >
              <p className="text-xs font-semibold text-[#0F766E]">{m.label}</p>
              <p className="mt-1 text-base font-extrabold text-slate-900 sm:text-lg">
                {m.value}
              </p>
            </div>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href={current.ctaHref}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#115E59]"
          >
            <span>{current.ctaLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>

          {current.id === "compare" && (
            <button
              type="button"
              onClick={handleLoadCompareIntoStorage}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:border-[#0F766E] hover:text-[#0F766E]"
            >
              <Building2 className="h-4 w-4 text-[#0F766E]" />
              <span>
                {lang === "hi"
                  ? "तुलना सूची में सहेजें"
                  : "Save Demo Hospitals to Compare"}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Quick Jump Checklist of All 5 Steps */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">
          {lang === "hi"
            ? "सीधे किसी भी डेमो चरण पर जाएं"
            : "Quick Launch All 5 Preloaded Modules"}
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((s) => (
            <Link
              key={s.id}
              href={s.ctaHref}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs font-bold text-slate-800 transition-colors hover:border-[#0F766E] hover:bg-teal-50 hover:text-[#0F766E]"
            >
              <span className="truncate">{s.title}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
