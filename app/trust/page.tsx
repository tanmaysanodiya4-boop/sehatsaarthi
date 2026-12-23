"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Database,
  FileWarning,
  HardDrive,
  Lock,
  PhoneCall,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { ABOUT_ANSWERS } from "@/lib/assistant/aboutAnswers";
import { useDataTrust } from "@/lib/dataProvider";
import { DataSources } from "@/components/DataSources";
import { clearAllLocalUserData } from "@/lib/appointments";
import { formatInr } from "@/components/CostCharts";
import { mlHasLowerError, modelComparisonSentence, championSentence, robustnessPoints, intentModelPoint } from "@/lib/modelFacts";

interface MetricsJson {
  modelType: string;
  targetTransform: string;
  hyperparameters: {
    n_estimators: number;
    max_depth: number;
    learning_rate: number;
    subsample: number;
    random_state: number;
  };
  totalRows: number;
  trainRows: number;
  testRows: number;
  maeInr: number;
  rmseInr: number;
  r2Inr: number;
  r2Log: number;
  holdoutResidualStd: number;
  intervalCalibration?: {
    q10: number;
    q90: number;
    rawGaussianCoverage80: number;
    calibratedCoverage80: number;
    avgIntervalWidthInr: number;
    method: string;
  };
  baselineComparison: {
    formula: string;
    baselineMaeInr: number;
    baselineRmseInr: number;
    baselineR2Inr: number;
    mlMaeInr: number;
    maeImprovementPct: number;
  };
  segmentComparison?: Array<{
    segment: string;
    count: number;
    baselineMaeInr: number;
    mlMaeInr: number;
    winner: string;
  }>;
  topFeatureImportances: Array<{
    feature: string;
    importance: number;
  }>;
  simulationAssumptions?: string[];
  syntheticNote: string;
}

export default function TrustPage() {
  const { lang, t } = useLang();
  const tp = t.trustPage;
  const { mode: dataMode, sources, assumptions, trustCounts } = useDataTrust();

  const [metrics, setMetrics] = useState<MetricsJson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [wipedDone, setWipedDone] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/model/metrics.json")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load metrics.json");
        return res.json();
      })
      .then((data: MetricsJson) => {
        if (active) {
          setMetrics(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Synthetic Dataset Banner */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-semibold text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <span>{tp.syntheticBanner}</span>
      </div>

      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3.5 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-200">
          <ShieldCheck className="h-4 w-4" />
          <span>{tp.badge}</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {tp.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
          {tp.subtitle}
        </p>
      </div>

      <section aria-labelledby="trust-questions" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 id="trust-questions" className="text-lg font-bold text-slate-900">
          {lang === "hi" ? "लोग हमसे क्या पूछते हैं" : "Questions people ask us"}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {lang === "hi" ? "सारथी से भी यही पूछिए, जवाब यही मिलेगा।" : "Ask Saarthi the same thing and you get the same answer."}
        </p>
        <div className="mt-3 divide-y divide-slate-100">
          {ABOUT_ANSWERS.map((a) => (
            <details key={a.id} className="group py-1">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
                {a.question[lang === "hi" ? "hi" : "en"]}
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition group-open:rotate-180" aria-hidden />
              </summary>
              <p className="max-w-3xl pb-3 text-sm leading-relaxed text-slate-700">
                {a.answer[lang === "hi" ? "hi" : "en"]}
                {!a.link.href.startsWith("/trust") && (
                  <>
                    {" "}
                    <Link href={a.link.href} className="font-semibold text-brand-700 underline">
                      {lang === "hi" ? a.link.labelHi : a.link.labelEn}
                    </Link>
                  </>
                )}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* Prominent Emergency Callout */}
      <section
        aria-labelledby="trust-emergency-heading"
        className="rounded-2xl border-2 border-red-300 bg-red-50 p-5 shadow-sm"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
            <div>
              <h2
                id="trust-emergency-heading"
                className="text-base font-bold text-red-900 sm:text-lg"
              >
                {lang === "hi"
                  ? "आपातकालीन सूचना — AI उत्तर का इंतज़ार न करें"
                  : "Emergency Notice — Never Wait for AI in a Crisis"}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-red-800 sm:text-sm">
                {lang === "hi"
                  ? "सीने में दर्द, सांस लेने में तकलीफ़, भारी रक्तस्राव, बेहोशी या लकवे के संकेतों पर तुरंत 108 / 112 पर कॉल करें। मानसिक संकट के लिए Tele-MANAS 14416 पर कॉल करें।"
                  : "For chest pain with sweating, trouble breathing, heavy bleeding, unconsciousness, or stroke signs, call 108 (Ambulance) or 112 immediately. For mental health crisis support, call Tele-MANAS 14416."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <a
              href="tel:108"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              <span>108</span>
            </a>
            <a
              href="tel:112"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              <span>112</span>
            </a>
            <Link
              href="/find-care?mode=emergency"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              <span>{lang === "hi" ? "आपातकालीन अस्पताल" : "ER Hospitals"}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Responsible AI Grid: Symptom Engine + Why No Diagnosis + Privacy + Synthetic Sources */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* 1. Symptom Engine: Rules + LLM */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-brand-700">
            <BrainCircuit className="h-5 w-5" />
            <h2 className="text-lg font-bold text-slate-900">
              {lang === "hi"
                ? "लक्षण इंजन कैसे काम करता है (नियम + LLM)"
                : "How the Symptom Engine Works (Rules + LLM)"}
            </h2>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
            <li>
              <strong>
                {lang === "hi" ? "1. पारदर्शी नियम पहले:" : "1. Deterministic Rules First:"}
              </strong>{" "}
              {lang === "hi"
                ? "हमारा शुद्ध टाइपस्क्रिप्ट इंजन (EN/हिंदी/हिंग्लिश) पहले तात्कालिकता (emergency / urgent / routine), लाल संकेत और सही विभाग चुनता है।"
                : "Our bilingual rule engine (EN/Hindi/Hinglish) runs first in code to score 14 hospital specialties, urgency level, and red-flag warning signs."}
            </li>
            <li>
              <strong>
                {lang === "hi" ? "2. शून्य-देरी आपातकाल बाईपास:" : "2. Zero-Latency Emergency Bypass:"}
              </strong>{" "}
              {lang === "hi"
                ? "आपातकालीन या मानसिक संकट (14416) संदेश सीधे सुरक्षित कार्ड दिखाते हैं और कभी LLM तक नहीं भेजे जाते।"
                : "Emergency symptoms and self-harm messages return verified helpline/108 action cards immediately and never wait for an LLM."}
            </li>
            <li>
              <strong>
                {lang === "hi" ? "3. सहमति-आधारित सरल व्याख्या (Gemini):" : "3. Consent-Gated Simple Phrasing (Gemini):"}
              </strong>{" "}
              {lang === "hi"
                ? "डिफ़ॉल्ट रूप से सहायक 100% नियम-आधारित चलता है। केवल जब आप 'बेहतर AI भाषा' की अनुमति देते हैं, तब गैर-आपातकालीन संदेशों (PII हटाकर) को सरल भाषा व हिंग्लिश स्पष्टीकरण के लिए Google Gemini भेजा जाता है, और उत्तर कोड द्वारा जांचा जाता है।"
                : "By default, the assistant runs 100% rule-based. Only when you explicitly enable Cloud AI phrasing are non-emergency queries (with PII scrubbed) sent to Google Gemini, and every LLM response is validated in code against diagnosis, medication, and price rules."}
            </li>
          </ul>
        </section>

        {/* 2. Why No Diagnosis */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-brand-700">
            <Stethoscope className="h-5 w-5" />
            <h2 className="text-lg font-bold text-slate-900">
              {lang === "hi"
                ? "कोई निदान (Diagnosis) क्यों नहीं?"
                : "Why There Is No Medical Diagnosis"}
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
            {lang === "hi"
              ? "सेहतसारथी एक स्वास्थ्य नेविगेशन सहायक है, डॉक्टर का विकल्प नहीं। बिना शारीरिक जांच, लैब टेस्ट और चिकित्सकीय इतिहास के बीमारी का नाम या दवाई की खुराक बताना असुरक्षित है।"
              : "SehatSaarthi is a healthcare navigation aid, not a clinician. Guessing a final disease or recommending prescription drugs/dosages without physical examination and lab confirmation is unsafe."}
          </p>
          <div className="rounded-xl bg-brand-50/70 p-3.5 text-xs text-slate-700 ring-1 ring-brand-200">
            <span className="font-bold text-brand-700">
              {lang === "hi" ? "सुरक्षा सीमा:" : "Safety-by-Design Boundary:"}
            </span>{" "}
            {lang === "hi"
              ? "हम केवल सही विशेषज्ञ विभाग, तात्कालिकता स्तर, सामान्य जांच और नजदीकी अस्पताल व पारदर्शी खर्च बताते हैं।"
              : "We surface the likely specialty department, urgency level, red flags, estimated cost ranges and nearby hospitals, never disease diagnoses or medication doses."}
          </div>
        </section>

        {/* 3. Privacy Architecture */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-brand-700">
            <Lock className="h-5 w-5" />
            <h2 className="text-lg font-bold text-slate-900">
              {lang === "hi"
                ? "गोपनीयता वास्तुकला (Privacy-First)"
                : "Privacy Architecture (Consent-Controlled)"}
            </h2>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
            <li className="flex items-start gap-2">
              <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <span>
                {lang === "hi"
                  ? "मुख्य टूल के लिए लॉगिन ज़रूरी नहीं: बजट और AI सहायक चैट मेमोरी (डिफ़ॉल्ट रूप से बंद) आपके ब्राउज़र में रहती है और एक क्लिक में हटाई जा सकती है। साइन इन करने पर अपॉइंटमेंट और अनुरोध आपके खाते में रहते हैं, जहाँ से आप उन्हें हटा सकते हैं।"
                  : "No login needed for the main tools: planned budgets, and Assistant memory (off by default, inspectable & wipeable anytime) stay in your browser. If you sign in, your appointments and requests are kept in your account and you can delete them there."}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <span>
                {lang === "hi"
                  ? "ब्राउज़र में 100% OCR: बिल जांच और लैब रिपोर्ट स्कैनर (/scan) फ़ोटो व PDF आपके डिवाइस पर Tesseract.js / PDF.js से पढ़ता है — सर्वर पर कोई फ़ाइल अपलोड नहीं होती।"
                  : "100% in-browser OCR: Bill Checker and Report Summarizer (/scan) process images & PDFs locally via Tesseract.js + PDF.js — zero file uploads."}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <span>
                {lang === "hi"
                  ? "वैकल्पिक क्लाउड AI के लिए स्पष्ट सहमति और PII हटाना: फ़ोन, ईमेल, आधार/ABHA/UHID, पिन कोड और घोषित नाम हटाने के बाद ही (जब आप Cloud AI चालू करें) संदेश Gemini को जाता है; सहेजा गया चैट इतिहास अलग अनुमति के बिना कभी नहीं भेजा जाता।"
                  : "Explicit disclosure before external AI calls: Only when you opt in to Cloud AI phrasing is redacted text (emails, phones, Aadhaar/ABHA/UHID, PINs & declared names stripped) sent to Gemini via our server (20 req/min limit). Saved chat history is never sent without separate consent."}
              </span>
            </li>
          </ul>
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                clearAllLocalUserData();
                setWipedDone(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{lang === "hi" ? "सभी डेटा हटाएं" : "Delete all my data"}</span>
            </button>
            {wipedDone && (
              <span className="text-xs font-semibold text-emerald-700">
                {lang === "hi"
                  ? "सभी स्थानीय ब्राउज़र डेटा साफ़ कर दिया गया है।"
                  : "All local appointments, comparisons & assistant memory cleared."}
              </span>
            )}
          </div>
        </section>

        {/* 4. Synthetic Data Sources & Known Limitations */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-brand-700">
            <FileWarning className="h-5 w-5" />
            <h2 className="text-lg font-bold text-slate-900">
              {lang === "hi"
                ? "डेटा स्रोत और ज्ञात सीमाएं"
                : "Data Sources & Known Limitations"}
            </h2>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
            <li>
              <strong>{lang === "hi" ? "डेटा:" : "Data:"}</strong>{" "}
              <DataSources variant="footer" className="inline" />
            </li>
            <li>
              <strong>{lang === "hi" ? "सीमा 1 — वास्तविक कोटेशन नहीं:" : "Limitation 1 — Not Real Quotes:"}</strong>{" "}
              {lang === "hi"
                ? "खर्च अनुमान और PM-JAY पात्रता केवल शैक्षणिक/सांकेतिक हैं; भर्ती से पहले अस्पताल बिलिंग डेस्क और आधिकारिक आयुष्मान ऐप से पुष्टि करें।"
                : "Prices are modeled estimates and PM-JAY flags are illustrative unless verified — not binding hospital quotes; verify coverage in the official Ayushman app or PM-JAY desk."}
            </li>
            <li>
              <strong>{lang === "hi" ? "सीमा 2 — सामान्य लैब सीमाएं:" : "Limitation 2 — Indicative Lab & OCR Accuracy:"}</strong>{" "}
              {lang === "hi"
                ? "ब्राउज़र OCR में धुंधली फ़ोटो पर त्रुटि हो सकती है — संपादन योग्य तालिका से मान सुधारें। अंतर्निहित संदर्भ सीमाएं सामान्य वयस्क मान हैं।"
                : "Mobile photos with glare can cause OCR misreads (editable tables allow instant fixes); fallback reference ranges are general adult norms rather than age/lab-specific intervals."}
            </li>
          </ul>
        </section>
      </div>

      {/* Where do these numbers come from? (generated from lib/provenance.ts) */}
      <section
        id="data-sources"
        aria-labelledby="data-sources-heading"
        className="scroll-mt-24 space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="data-sources-heading" className="text-lg font-bold text-slate-900">
          {lang === "hi" ? "ये आंकड़े कहाँ से आते हैं?" : "Where do these numbers come from?"}
        </h2>
        <DataSources variant="footer" className="text-xs leading-relaxed text-slate-700 sm:text-sm" />
        <DataSources variant="table" />
      </section>

      {/* Model Card Section */}
      <section
        id="model-card"
        className="scroll-mt-24 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-brand-700" />
            <h2 className="text-xl font-bold text-slate-900">
              {tp.modelCardTitle}
            </h2>
          </div>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
            {tp.syntheticBanner}
          </span>
        </div>

        {loading && (
          <div className="grid gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-slate-100"
              />
            ))}
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700">
            Unable to load /model/metrics.json.
          </p>
        )}

        {metrics && (
          <>
            {/* Headline Metrics Grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4">
                <p className="text-xs font-semibold text-brand-700">
                  {tp.maeLabel}
                </p>
                <p className="mt-1.5 text-2xl font-black text-slate-900">
                  {formatInr(metrics.maeInr)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-600">
                  {tp.rmseLabel}
                </p>
                <p className="mt-1.5 text-2xl font-black text-slate-900">
                  {formatInr(metrics.rmseInr)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-600">
                  {tp.r2InrLabel}
                </p>
                <p className="mt-1.5 text-2xl font-black text-brand-700">
                  {metrics.r2Inr.toFixed(4)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-600">
                  {tp.r2LogLabel}
                </p>
                <p className="mt-1.5 text-2xl font-black text-brand-700">
                  {metrics.r2Log.toFixed(4)}
                </p>
              </div>
            </div>

            {/* Architecture, Split & Baseline Comparison */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Architecture & Split */}
              <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Database className="h-4 w-4 text-brand-700" />
                  <span>
                    {tp.modelTypeLabel} & {tp.datasetSplitLabel}
                  </span>
                </div>

                <dl className="space-y-2.5 text-xs sm:text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">{tp.modelTypeLabel}</dt>
                    <dd className="font-bold text-slate-900">
                      {metrics.modelType} ({metrics.targetTransform})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">{tp.trainRowsLabel}</dt>
                    <dd className="font-bold text-slate-900">
                      {metrics.trainRows.toLocaleString("en-IN")}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">{tp.testRowsLabel}</dt>
                    <dd className="font-bold text-slate-900">
                      {metrics.testRows.toLocaleString("en-IN")}
                    </dd>
                  </div>
                  <div className="border-t border-slate-200 pt-2">
                    <dt className="text-slate-600 font-semibold mb-1.5">
                      {tp.hyperparamsLabel}
                    </dt>
                    <dd className="flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                        n_estimators={metrics.hyperparameters.n_estimators}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                        max_depth={metrics.hyperparameters.max_depth}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                        lr={metrics.hyperparameters.learning_rate}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                        subsample={metrics.hyperparameters.subsample}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Baseline vs ML Comparison */}
              <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Scale className="h-4 w-4 text-brand-700" />
                  <span>{tp.baselineTitle}</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className={`rounded-xl bg-white p-3.5 ring-1 ${mlHasLowerError ? "ring-slate-200" : "ring-2 ring-emerald-500"}`}>
                    <span className="block text-[11px] font-semibold text-slate-500">
                      {tp.baselineFormulaLabel}
                      {!mlHasLowerError && (
                        <span className="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          {lang === "hi" ? "कम त्रुटि" : "Lower error"}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-lg font-extrabold text-slate-900">
                      {formatInr(metrics.baselineComparison.baselineMaeInr)}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      R² {metrics.baselineComparison.baselineR2Inr.toFixed(4)}
                    </span>
                  </div>

                  <div className={`rounded-xl bg-white p-3.5 ring-1 ${mlHasLowerError ? "ring-2 ring-emerald-500" : "ring-slate-200"}`}>
                    <span className="block text-[11px] font-semibold text-brand-700">
                      {tp.mlModelMaeLabel}
                      {mlHasLowerError && (
                        <span className="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          {lang === "hi" ? "कम त्रुटि" : "Lower error"}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-lg font-extrabold text-brand-700">
                      {formatInr(metrics.baselineComparison.mlMaeInr)}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      R² {metrics.r2Inr.toFixed(4)}
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-700">
                  {modelComparisonSentence(lang === "hi" ? "hi" : "en")}
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  {championSentence(lang === "hi" ? "hi" : "en")}
                </p>
                <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
                  {[...robustnessPoints(lang === "hi" ? "hi" : "en"), intentModelPoint(lang === "hi" ? "hi" : "en")].map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>

                {metrics.intervalCalibration && (
                  <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        {tp.intervalCoverageLabel} (P10–P90)
                      </span>
                      <span className="mt-0.5 block text-base font-extrabold text-brand-700">
                        {(
                          metrics.intervalCalibration.calibratedCoverage80 * 100
                        ).toFixed(1)}
                        %
                      </span>
                    </div>
                    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        {tp.intervalWidthLabel}
                      </span>
                      <span className="mt-0.5 block text-base font-extrabold text-slate-900">
                        {formatInr(
                          metrics.intervalCalibration.avgIntervalWidthInr
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Segment Comparison Table */}
            {metrics.segmentComparison &&
              metrics.segmentComparison.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-base font-bold text-slate-900">
                    {tp.segmentsTitle}
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5">Segment</th>
                          <th className="px-3 py-2.5 text-right">n</th>
                          <th className="px-3 py-2.5 text-right">
                            {tp.baselineFormulaLabel}
                          </th>
                          <th className="px-3 py-2.5 text-right">
                            {tp.mlModelMaeLabel}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {metrics.segmentComparison.map((seg) => (
                          <tr key={seg.segment}>
                            <td className="px-4 py-2.5 font-semibold text-slate-800">
                              {seg.segment}
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-500">
                              {seg.count}
                            </td>
                            <td className="px-3 py-2.5 text-right font-medium text-slate-700">
                              {formatInr(seg.baselineMaeInr)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-brand-700">
                              {formatInr(seg.mlMaeInr)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            {/* Simulation Assumptions List */}
            <div className="space-y-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-5">
              <h3 className="text-sm font-bold text-slate-900">
                {tp.assumptionsTitle}
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700">
                {(lang === "hi"
                  ? tp.assumptionsHiFallback
                  : metrics.simulationAssumptions ?? tp.assumptionsHiFallback
                ).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            {/* Top 8 Feature Importances */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-brand-700" />
                <h3 className="text-base font-bold text-slate-900">
                  {tp.topFeaturesTitle}
                </h3>
              </div>
              <p className="text-xs text-slate-600">{tp.topFeaturesSub}</p>

              <div className="grid gap-3 sm:grid-cols-2">
                {metrics.topFeatureImportances.slice(0, 8).map((item) => {
                  const pct = Math.round(item.importance * 1000) / 10;
                  return (
                    <div
                      key={item.feature}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-slate-800">
                          {item.feature}
                        </span>
                        <span className="font-bold text-brand-700">
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-brand-700"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      {/* Responsible AI & Privacy Safeguards */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {tp.safeguardsTitle}
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {tp.safeguards.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* D7: Live Provenance Counts, Registered Sources & Editable Assumptions */}
      <section className="space-y-5 rounded-2xl border border-brand-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Data Trust Registry: Provenance Counts, Licenses &amp; Assumptions
          </h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              dataMode === "live"
                ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
            }`}
          >
            {dataMode === "live" ? "Live Supabase Provenance" : "Offline Fallback Mode"}
          </span>
        </div>

        {/* Counts by provenance */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500 font-semibold">Facilities Total</div>
            <div className="mt-1 text-lg font-black text-slate-900">
              {trustCounts.totalFacilities.toLocaleString("en-IN")}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500 font-semibold">From OpenStreetMap</div>
            <div className="mt-1 text-lg font-black text-brand-700">
              {(trustCounts.osmFacilities ?? 0).toLocaleString("en-IN")}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500 font-semibold">HBP Official</div>
            <div className="mt-1 text-lg font-black text-emerald-700">
              {trustCounts.hbpOfficial}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500 font-semibold">HBP Modeled Pending</div>
            <div className="mt-1 text-lg font-black text-amber-700">
              {trustCounts.hbpModeled}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500 font-semibold">PM-JAY Unverified (NULL)</div>
            <div className="mt-1 text-lg font-black text-slate-800">
              {(trustCounts.nullPmjay ?? 0).toLocaleString("en-IN")}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500 font-semibold">Cost Episodes</div>
            <div className="mt-1 text-lg font-black text-slate-900">
              {(trustCounts.totalCostRecords ?? 50000).toLocaleString("en-IN")}
            </div>
          </div>
        </div>

        {/* Registered Sources & Licenses */}
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-slate-900">
            Data Sources &amp; Attribution Licenses
          </h3>
          {sources.length === 0 ? (
            <p className="text-xs text-slate-600">
              Map data © OpenStreetMap contributors (ODbL 1.0); HBP 2022 Rate Documentation (NHA); synthetic fallback datasets in /data.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Source</th>
                    <th className="px-3 py-2">Provenance</th>
                    <th className="px-3 py-2">License / Attribution</th>
                    <th className="px-3 py-2">Version</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sources.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        {s.name}
                      </td>
                      <td className="px-3 py-2 uppercase font-bold text-brand-700">
                        {s.provenance}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{s.license}</td>
                      <td className="px-3 py-2 font-mono text-slate-500">
                        {s.version || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Editable Pricing & Quality Assumptions Summary */}
        {assumptions.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">
              Documented Pricing &amp; Quality Index Assumptions (`pricing_assumptions`)
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Kind : Key</th>
                    <th className="px-3 py-2 text-right">Low</th>
                    <th className="px-3 py-2 text-right">High</th>
                    <th className="px-3 py-2">Rationale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assumptions.map((a) => (
                    <tr key={a.id}>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                        {a.kind}: {a.key}
                      </td>
                      <td className="px-3 py-2 text-right font-bold">{a.low}</td>
                      <td className="px-3 py-2 text-right font-bold">{a.high}</td>
                      <td className="px-3 py-2 text-slate-600">{a.rationale}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
