"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Ambulance,
  ArrowRight,
  Baby,
  BadgeCheck,
  BookOpen,
  Bone,
  Bot,
  Brain,
  Building2,
  CircleCheck,
  Clock3,
  CloudDrizzle,
  Crown,
  Droplets,
  Ear,
  Eye,
  FileHeart,
  Frown,
  Handshake,
  HeartPulse,
  IndianRupee,
  Languages,
  Lock,
  MapPinned,
  MessageCircleHeart,
  Ribbon,
  ScanLine,
  Scale,
  ShieldCheck,
  Siren,
  Smile,
  Stethoscope,
  Thermometer,
  Venus,
  Wind,
} from "lucide-react";
import { CountUp, Reveal, useInView } from "@/components/home/HomeMotion";
import { useDataTrust } from "@/lib/dataProvider";
import { FREE_CONSULT_MINUTES, PREMIUM_CONSULT_MINUTES, PREMIUM_PRICE_INR } from "@/lib/business";

type L = { lang: "en" | "hi" };

function SectionHead({
  eyebrow,
  title,
  sub,
  action,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
  action?: { href: string; label: string };
}) {
  return (
    <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F766E]">{eyebrow}</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{title}</h2>
        {sub && <p className="mt-3 text-base leading-relaxed text-slate-600">{sub}</p>}
      </div>
      {action && (
        <Link href={action.href} className="group inline-flex items-center gap-1.5 text-sm font-bold text-[#0F766E] hover:underline">
          {action.label}
          <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
        </Link>
      )}
    </Reveal>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Four big "what do you need" tiles (picture 4 idea)              */
/* ------------------------------------------------------------------ */
export function QuickTiles({ lang }: L) {
  const hi = lang === "hi";
  const tiles = [
    { href: "/assistant", icon: Bot, en: "Check symptoms", hi: "लक्षण जाँचें", subEn: "Talk to Saarthi AI", subHi: "सारथी AI से बात करें", tone: "from-teal-500 to-[#0F766E]" },
    { href: "/cost?view=real", icon: IndianRupee, en: "Real treatment cost", hi: "इलाज का असली खर्च", subEn: "Beyond the sticker price", subHi: "सिर्फ़ बिल नहीं, पूरा खर्च", tone: "from-amber-400 to-orange-500" },
    { href: "/find-care?tab=hospitals", icon: Building2, en: "Find a hospital", hi: "अस्पताल खोजें", subEn: "Near you, compared fairly", subHi: "पास में, ईमानदार तुलना", tone: "from-sky-500 to-blue-600" },
    { href: "/scan?mode=report", icon: ScanLine, en: "Understand a report", hi: "रिपोर्ट समझें", subEn: "Photo of report or bill", subHi: "रिपोर्ट या बिल की फ़ोटो", tone: "from-violet-500 to-purple-600" },
  ];
  return (
    <section aria-label={hi ? "आपको क्या चाहिए" : "What do you need"} className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
      {tiles.map((t, i) => (
        <Reveal key={t.href} delay={i * 90}>
          <Link
            href={t.href}
            className="group relative flex h-full flex-col items-start gap-5 overflow-hidden rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70 transition duration-300 hover:-translate-y-1.5 hover:shadow-xl hover:ring-teal-200 sm:p-7"
          >
            <span className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${t.tone} text-white shadow-md transition duration-300 group-hover:scale-110 group-hover:rotate-3`}>
              <t.icon className="h-7 w-7" />
            </span>
            <div>
              <p className="text-base font-bold text-slate-900 sm:text-lg">{hi ? t.hi : t.en}</p>
              <p className="mt-1 text-sm text-slate-500">{hi ? t.subHi : t.subEn}</p>
            </div>
            <ArrowRight className="absolute right-5 top-6 h-5 w-5 text-slate-300 transition group-hover:translate-x-1 group-hover:text-[#0F766E]" />
          </Link>
        </Reveal>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Specialities + symptoms                                         */
/* ------------------------------------------------------------------ */
const SPECIALITIES = [
  { s: "General Medicine", icon: Stethoscope, en: "General physician", hi: "सामान्य डॉक्टर" },
  { s: "Cardiology", icon: HeartPulse, en: "Heart", hi: "हृदय" },
  { s: "Orthopedics", icon: Bone, en: "Bones & joints", hi: "हड्डी और जोड़" },
  { s: "Pediatrics", icon: Baby, en: "Children", hi: "बच्चे" },
  { s: "Gynecology & Obstetrics", icon: Venus, en: "Women & pregnancy", hi: "महिला व गर्भावस्था" },
  { s: "Neurology", icon: Brain, en: "Brain & nerves", hi: "दिमाग व नसें" },
  { s: "Ophthalmology", icon: Eye, en: "Eyes", hi: "आँखें" },
  { s: "ENT", icon: Ear, en: "Ear, nose, throat", hi: "कान, नाक, गला" },
  { s: "Dental", icon: Smile, en: "Teeth", hi: "दाँत" },
  { s: "Oncology", icon: Ribbon, en: "Cancer care", hi: "कैंसर" },
  { s: "Clinical Psychology/Counselling", icon: MessageCircleHeart, en: "Mind & mood", hi: "मन व भावनाएँ" },
  { s: "Pulmonology", icon: Wind, en: "Lungs & breathing", hi: "फेफड़े व साँस" },
];

const SYMPTOMS = [
  { icon: Thermometer, en: "Fever", hi: "बुखार", q: "I have fever" },
  { icon: CloudDrizzle, en: "Cough & cold", hi: "खाँसी-जुकाम", q: "I have cough and cold" },
  { icon: Frown, en: "Headache", hi: "सिरदर्द", q: "I have a headache" },
  { icon: Droplets, en: "Loose motions", hi: "दस्त", q: "I have loose motions" },
  { icon: Activity, en: "Body pain", hi: "बदन दर्द", q: "I have body pain" },
  { icon: Wind, en: "Breathlessness", hi: "साँस फूलना", q: "I feel breathless" },
];

export function SpecialitiesAndSymptoms({ lang }: L) {
  const hi = lang === "hi";
  return (
    <section>
      <SectionHead
        eyebrow={hi ? "विशेषज्ञता" : "Specialities"}
        title={hi ? "किस डॉक्टर के पास जाएँ?" : "Which doctor do you need?"}
        sub={hi ? "एक विशेषज्ञता चुनिए, हम पास के सही अस्पताल और डॉक्टर दिखाएँगे।" : "Pick a speciality and we'll show the right hospitals and doctors near you."}
        action={{ href: "/find-care?tab=doctors", label: hi ? "सभी डॉक्टर" : "All doctors" }}
      />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
        {SPECIALITIES.map((x, i) => (
          <Reveal key={x.s} delay={(i % 6) * 60}>
            <Link
              href={`/find-care?tab=hospitals&specialty=${encodeURIComponent(x.s)}`}
              className="group flex h-full flex-col items-center gap-3 rounded-2xl bg-white px-2 py-5 text-center ring-1 ring-slate-200/70 transition duration-300 hover:-translate-y-1 hover:bg-teal-50/60 hover:shadow-lg hover:ring-teal-200 sm:py-6"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-[#0F766E] ring-1 ring-teal-100 transition duration-300 group-hover:scale-110 group-hover:bg-[#0F766E] group-hover:text-white">
                <x.icon className="h-6 w-6" />
              </span>
              <span className="text-[13px] font-semibold leading-tight text-slate-800 sm:text-sm">{hi ? x.hi : x.en}</span>
              <span className="text-[11px] font-bold text-[#0F766E] opacity-80 sm:opacity-0 sm:transition sm:group-hover:opacity-100">
                {hi ? "देखें →" : "See care →"}
              </span>
            </Link>
          </Reveal>
        ))}
      </div>

      <Reveal className="mt-14">
        <h3 className="text-xl font-bold text-slate-900">{hi ? "आम तकलीफ़ें" : "Common symptoms"}</h3>
        <p className="mt-1 text-sm text-slate-500">
          {hi ? "छुएँ और सारथी से आराम से पूछें।" : "Tap one to talk it through calmly with Saarthi."}
        </p>
      </Reveal>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {SYMPTOMS.map((x, i) => (
          <Reveal key={x.en} delay={i * 60}>
            <Link
              href={`/assistant?q=${encodeURIComponent(x.q)}`}
              className="group flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 ring-1 ring-slate-200/70 transition hover:ring-rose-200 hover:shadow-md"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500 transition group-hover:bg-rose-500 group-hover:text-white">
                <x.icon className="h-5 w-5" />
              </span>
              <span className="text-sm font-semibold text-slate-800">{hi ? x.hi : x.en}</span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 3. How it works: auto-advancing 4-step stepper (picture 3 idea)    */
/* ------------------------------------------------------------------ */
const STEPS = [
  { icon: MessageCircleHeart, en: ["Tell us what you feel", "Type or speak in Hindi or English. Saarthi listens calmly and asks simple questions."], hi: ["बताइए क्या तकलीफ़ है", "हिंदी या English में लिखिए या बोलिए। सारथी आराम से सुनता है और आसान सवाल पूछता है।"] },
  { icon: Stethoscope, en: ["Understand the right care", "Get the right speciality and urgency level, with clear red-flag warnings when it matters."], hi: ["सही इलाज समझिए", "सही विशेषज्ञ और कितना ज़रूरी है, यह जानिए। ख़तरे के संकेत हों तो साफ़ चेतावनी।"] },
  { icon: IndianRupee, en: ["See the real cost", "Hospital bill plus travel, stay, food and lost wages, and which scheme can cover it."], hi: ["असली खर्च देखिए", "अस्पताल का बिल, साथ में सफ़र, रुकना, खाना, छुट्टी का नुकसान, और कौन-सी योजना मदद करेगी।"] },
  { icon: Building2, en: ["Choose your hospital", "Compare nearby hospitals honestly and request an appointment at a partner hospital."], hi: ["अपना अस्पताल चुनिए", "पास के अस्पतालों की ईमानदार तुलना करें और पार्टनर अस्पताल में अपॉइंटमेंट माँगें।"] },
];
const STEP_MS = 5000;

export function HowItWorks({ lang }: L) {
  const hi = lang === "hi";
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const { ref, inView } = useInView<HTMLDivElement>();

  useEffect(() => {
    if (!inView || paused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setActive((a) => (a + 1) % STEPS.length), STEP_MS);
    return () => clearTimeout(t);
  }, [active, inView, paused]);

  const step = STEPS[active];
  const [title, body] = hi ? step.hi : step.en;

  return (
    <section ref={ref} className="grid items-center gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-16">
      <div>
        <Reveal>
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#0F766E]">
            <ShieldCheck className="h-4 w-4" /> {hi ? "आसान 4 कदम" : "Simple 4-step journey"}
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {hi ? "सेहतसारथी कैसे काम करता है" : "How SehatSaarthi works"}
          </h2>
          <p className="mt-3 max-w-md text-base leading-relaxed text-slate-600">
            {hi ? "तकलीफ़ से लेकर सही अस्पताल तक, हर कदम आसान।" : "From the first worry to the right hospital, each step made simple."}
          </p>
        </Reveal>
        <ol className="mt-8 space-y-1">
          {STEPS.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  setActive(i);
                  setPaused(true);
                }}
                aria-current={i === active ? "step" : undefined}
                className={`flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left transition ${
                  i === active ? "bg-teal-50 text-slate-900" : "text-slate-500 hover:bg-slate-50"
                }`}
              >
                <span className={`text-xs font-bold ${i === active ? "text-[#0F766E]" : ""}`}>0{i + 1}</span>
                <span className={`text-base ${i === active ? "font-bold" : "font-medium"}`}>{hi ? s.hi[0] : s.en[0]}</span>
              </button>
            </li>
          ))}
        </ol>
        <Link
          href="/assistant"
          className="mt-8 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0F766E] px-6 text-sm font-bold text-white shadow-md transition hover:bg-[#115E59]"
        >
          {hi ? "अभी शुरू करें" : "Start now"} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div>
        <div
          key={active}
          className="animate-page-in relative min-h-[320px] overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#0F766E] via-[#0D5F59] to-[#073B37] p-8 text-white shadow-2xl shadow-teal-900/20 sm:p-10"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <span aria-hidden className="pointer-events-none absolute -right-4 -top-10 select-none text-[11rem] font-black leading-none text-white/[0.06]">
            0{active + 1}
          </span>
          <span className="inline-flex rounded-full border border-white/20 px-3 py-1 text-[11px] font-bold tracking-widest text-teal-100">
            {hi ? "कदम" : "STEP"} 0{active + 1} / 04
          </span>
          <span className="mt-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-[#0F766E] shadow-lg">
            <step.icon className="h-8 w-8" />
          </span>
          <h3 className="mt-6 text-3xl font-extrabold sm:text-4xl">{title}</h3>
          <p className="mt-3 max-w-md text-base leading-relaxed text-teal-50/90">{body}</p>
        </div>
        <div className="mt-5 grid grid-cols-4 gap-2" aria-hidden>
          {STEPS.map((_, i) => (
            <div key={i} className="h-1.5 overflow-hidden rounded-full bg-teal-100">
              {i < active && <div className="h-full w-full bg-[#0F766E]" />}
              {i === active && (
                <div
                  key={`${active}-${paused}`}
                  className={`h-full w-full bg-[#0F766E] ${paused || !inView ? "" : "sehat-progress-fill"}`}
                  style={{ ["--step-ms" as string]: `${STEP_MS}ms` }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Feature showcase: big alternating panels with live mini-visuals */
/* ------------------------------------------------------------------ */
function CostVisual({ hi }: { hi: boolean }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const rows = [
    { en: "Hospital bill", hi: "अस्पताल बिल", v: 62, c: "bg-teal-500" },
    { en: "Travel & stay", hi: "सफ़र व रुकना", v: 18, c: "bg-sky-400" },
    { en: "Food & medicines", hi: "खाना व दवाइयाँ", v: 12, c: "bg-amber-400" },
    { en: "Lost wages", hi: "कमाई का नुकसान", v: 8, c: "bg-rose-400" },
  ];
  return (
    <div ref={ref} className="space-y-4 rounded-3xl bg-white/95 p-6 text-slate-800 shadow-2xl">
      <p className="text-xs font-bold uppercase tracking-widest text-amber-600">{hi ? "उदाहरण: असली खर्च" : "Example: the real cost"}</p>
      {rows.map((r, i) => (
        <div key={r.en}>
          <div className="flex justify-between text-sm">
            <span>{hi ? r.hi : r.en}</span>
            <span className="font-bold">{r.v}%</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${r.c} transition-[width] duration-1000 ease-out`}
              style={{ width: inView ? `${r.v}%` : "0%", transitionDelay: `${i * 150}ms` }}
            />
          </div>
        </div>
      ))}
      <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
        {hi ? "अनुमान, कोटेशन नहीं · आपकी स्थिति के हिसाब से बदलता है" : "Modeled estimate, not a quote · changes with your situation"}
      </p>
    </div>
  );
}

function ScanVisual({ hi }: { hi: boolean }) {
  return (
    <div className="relative mx-auto w-full max-w-sm overflow-hidden rounded-3xl bg-white/95 p-6 text-slate-800 shadow-2xl">
      <span aria-hidden className="sehat-scan absolute inset-x-4 h-0.5 rounded-full bg-violet-500 shadow-[0_0_14px_3px_rgba(139,92,246,0.5)]" />
      <p className="text-xs font-bold uppercase tracking-widest text-violet-600">{hi ? "रिपोर्ट पढ़ी जा रही है" : "Reading your report"}</p>
      {[
        { en: "Haemoglobin", v: "10.8 g/dL", s: "low", sEn: "Slightly low", sHi: "थोड़ा कम" },
        { en: "Blood sugar (F)", v: "92 mg/dL", s: "ok", sEn: "Normal", sHi: "सामान्य" },
        { en: "TSH", v: "2.1 mIU/L", s: "ok", sEn: "Normal", sHi: "सामान्य" },
      ].map((r) => (
        <div key={r.en} className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
          <span className="font-medium">{r.en}</span>
          <span className="flex items-center gap-2">
            <span className="text-slate-500">{r.v}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${r.s === "low" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
              {hi ? r.sHi : r.sEn}
            </span>
          </span>
        </div>
      ))}
      <p className="mt-4 text-xs text-slate-500">{hi ? "उदाहरण · डॉक्टर से ज़रूर पूछें" : "Example · always confirm with a doctor"}</p>
    </div>
  );
}

function EmergencyVisual({ hi }: { hi: boolean }) {
  return (
    <div className="mx-auto w-full max-w-sm rounded-3xl bg-white/95 p-6 text-slate-800 shadow-2xl">
      <div className="flex items-center gap-3">
        <span className="relative flex h-11 w-11 items-center justify-center">
          <span className="sehat-ring absolute inset-0 rounded-full bg-red-400/50" />
          <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-red-600 text-white">
            <Siren className="h-5 w-5" />
          </span>
        </span>
        <div>
          <p className="text-sm font-bold">{hi ? "AIIMS भोपाल ने स्वीकार किया" : "AIIMS Bhopal accepted"}</p>
          <p className="text-xs text-slate-500">{hi ? "3.6 किमी · 45 किमी/घं" : "3.6 km · at 45 km/h"}</p>
        </div>
      </div>
      <div className="relative mt-6 h-2 rounded-full bg-slate-100">
        <span className="sehat-drive absolute top-1/2 -translate-x-1/2 -translate-y-1/2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white shadow ring-2 ring-red-500">
            <Ambulance className="h-4 w-4 text-red-600" />
          </span>
        </span>
      </div>
      <div className="mt-4 flex justify-between text-xs text-slate-500">
        <span>{hi ? "अस्पताल" : "Hospital"}</span>
        <span className="font-bold text-slate-800">{hi ? "~5 मिनट" : "~5 min"}</span>
        <span>{hi ? "आप" : "You"}</span>
      </div>
      <p className="mt-4 text-xs text-slate-500">{hi ? "डेमो · असली आपात स्थिति में 108 पर कॉल करें" : "Demo · in a real emergency call 108"}</p>
    </div>
  );
}

function HealthBookVisual({ hi }: { hi: boolean }) {
  const items = hi
    ? ["डायबिटीज़ में क्या खाएँ", "बच्चों का टीकाकरण", "बुखार में कब डॉक्टर के पास जाएँ"]
    : ["What to eat with diabetes", "Child vaccination schedule", "When fever needs a doctor"];
  return (
    <div className="mx-auto w-full max-w-sm space-y-3">
      {items.map((t, i) => (
        <div
          key={t}
          className="sehat-float flex items-center gap-3 rounded-2xl bg-white/95 p-4 text-slate-800 shadow-xl"
          style={{ animationDelay: `${i * 0.8}s`, marginLeft: `${i * 18}px` }}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <BookOpen className="h-5 w-5" />
          </span>
          <span className="text-sm font-semibold">{t}</span>
        </div>
      ))}
    </div>
  );
}

const FEATURES = [
  {
    key: "cost",
    tag: { en: "Asli Kharcha", hi: "असली खर्च" },
    icon: IndianRupee,
    title: { en: "Know the full cost before you go", hi: "जाने से पहले पूरा खर्च जानिए" },
    body: {
      en: "The hospital bill is only part of it. We add travel, stay, food and lost wages, then show which government scheme can help.",
      hi: "अस्पताल का बिल सिर्फ़ एक हिस्सा है। हम सफ़र, रुकना, खाना और कमाई का नुकसान जोड़ते हैं, और बताते हैं कौन-सी सरकारी योजना मदद करेगी।",
    },
    points: { en: ["Machine-learning estimate with a clear range", "PM-JAY and state scheme check", "Ways to save, ranked"], hi: ["ML अनुमान, साफ़ रेंज के साथ", "PM-JAY और राज्य योजना जाँच", "बचत के तरीके"] },
    href: "/cost?view=real",
    cta: { en: "Calculate my cost", hi: "मेरा खर्च निकालें" },
    bg: "from-amber-500 via-orange-500 to-rose-500",
    Visual: CostVisual,
  },
  {
    key: "scan",
    tag: { en: "AI Scan", hi: "AI स्कैन" },
    icon: ScanLine,
    title: { en: "Understand any report or bill in plain words", hi: "कोई भी रिपोर्ट या बिल आसान भाषा में समझिए" },
    body: {
      en: "Take a photo of a lab report or hospital bill. We explain each value simply and flag charges that look higher than usual.",
      hi: "लैब रिपोर्ट या अस्पताल बिल की फ़ोटो लीजिए। हम हर वैल्यू आसान भाषा में समझाते हैं और ज़्यादा लगने वाले चार्ज बताते हैं।",
    },
    points: { en: ["Normal / high / low, explained", "Overcharge flags on bills", "Which specialist to see next"], hi: ["सामान्य / ज़्यादा / कम, समझाकर", "बिल में ज़्यादा चार्ज की पहचान", "आगे किस डॉक्टर के पास जाएँ"] },
    href: "/scan?mode=report",
    cta: { en: "Scan a report", hi: "रिपोर्ट स्कैन करें" },
    bg: "from-violet-600 via-purple-600 to-indigo-700",
    Visual: ScanVisual,
  },
  {
    key: "sos",
    tag: { en: "Emergency", hi: "आपातकाल" },
    icon: Siren,
    title: { en: "One tap alerts your hospitals", hi: "एक टैप में आपके अस्पतालों को अलर्ट" },
    body: {
      en: "Save up to 3 trusted hospitals. In an emergency we alert them and the nearest ones, and show who accepted and when help will arrive.",
      hi: "3 भरोसेमंद अस्पताल सेव कीजिए। आपात स्थिति में हम उन्हें और पास के अस्पतालों को अलर्ट करते हैं, और दिखाते हैं किसने स्वीकार किया और मदद कब पहुँचेगी।",
    },
    points: { en: ["Your saved hospitals first", "Live arrival time at 45 km/h", "108 always one tap away"], hi: ["आपके सेव अस्पताल पहले", "45 किमी/घं पर पहुँचने का समय", "108 हमेशा एक टैप पर"] },
    href: "/emergency",
    cta: { en: "Set up emergency", hi: "आपातकाल सेट करें" },
    bg: "from-rose-600 via-red-600 to-red-800",
    Visual: EmergencyVisual,
  },
  {
    key: "book",
    tag: { en: "Health Book", hi: "हेल्थ बुक" },
    icon: BookOpen,
    title: { en: "Trusted health guides, in your language", hi: "भरोसेमंद स्वास्थ्य जानकारी, आपकी भाषा में" },
    body: {
      en: "Short, doctor-style guides on common conditions, diet, children's health and when to seek care, in Hindi and English.",
      hi: "आम बीमारियों, खान-पान, बच्चों की सेहत और कब डॉक्टर के पास जाएँ, इस पर छोटी और आसान जानकारी, हिंदी और English में।",
    },
    points: { en: ["Simple, no jargon", "Clear warning signs", "Works offline once loaded"], hi: ["आसान भाषा", "ख़तरे के संकेत साफ़", "एक बार खुलने पर ऑफ़लाइन भी"] },
    href: "/health",
    cta: { en: "Open Health Book", hi: "हेल्थ बुक खोलें" },
    bg: "from-emerald-500 via-teal-600 to-[#0F766E]",
    Visual: HealthBookVisual,
  },
];

export function FeatureShowcase({ lang }: L) {
  const hi = lang === "hi";
  return (
    <section>
      <SectionHead
        eyebrow={hi ? "हमारी खास सुविधाएँ" : "What makes us special"}
        title={hi ? "हर मुश्किल पल के लिए एक साथी" : "A companion for every hard moment"}
        sub={hi ? "बीमारी में सबसे बड़ी परेशानी है अनिश्चितता। हम उसे कम करते हैं।" : "The hardest part of falling ill is not knowing. We take that uncertainty away."}
      />
      <div className="space-y-8 sm:space-y-12">
        {FEATURES.map((f, i) => (
          <Reveal key={f.key}>
            <article className={`relative overflow-hidden rounded-[2rem] bg-gradient-to-br ${f.bg} p-6 text-white shadow-xl sm:p-10 lg:p-14`}>
              <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
              <div className={`relative grid items-center gap-10 lg:grid-cols-2 lg:gap-16 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}>
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold backdrop-blur-sm">
                    <f.icon className="h-4 w-4" /> {hi ? f.tag.hi : f.tag.en}
                  </span>
                  <h3 className="mt-4 text-2xl font-extrabold leading-tight sm:text-4xl">{hi ? f.title.hi : f.title.en}</h3>
                  <p className="mt-4 max-w-lg text-base leading-relaxed text-white/90">{hi ? f.body.hi : f.body.en}</p>
                  <ul className="mt-6 grid gap-3 sm:grid-cols-1">
                    {(hi ? f.points.hi : f.points.en).map((p) => (
                      <li key={p} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-sm font-medium backdrop-blur-sm">
                        <CircleCheck className="h-5 w-5 shrink-0" /> {p}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={f.href}
                    className="mt-7 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-slate-900 shadow-lg transition hover:-translate-y-0.5"
                  >
                    {hi ? f.cta.hi : f.cta.en} <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
                <f.Visual hi={hi} />
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Trust: honest numbers + promises                                */
/* ------------------------------------------------------------------ */
export function TrustSection({ lang }: L) {
  const hi = lang === "hi";
  const { mode, trustCounts: c } = useDataTrust();
  const p = { mode };
  // Only real counts here: doctor listings are demo data, so they are not shown as a trust number.
  const stats = [
    { v: c.totalFacilities, en: "hospital & clinic locations", hi: "अस्पताल और क्लिनिक" },
    { v: c.totalDistricts, en: "districts covered", hi: "ज़िले शामिल" },
    { v: c.totalTreatments, en: "treatments with cost estimates", hi: "इलाज, खर्च अनुमान के साथ" },
    { v: 2, en: "languages: Hindi & English", hi: "भाषाएँ: हिंदी और English" },
  ].filter((s) => s.v > 0);
  const promises = [
    { icon: Lock, en: ["Your data is yours", "Health details stay on your device. We share with a hospital only when you say yes."], hi: ["आपका डेटा आपका है", "सेहत की जानकारी आपके फ़ोन में रहती है। अस्पताल से सिर्फ़ आपकी हाँ पर साझा होती है।"] },
    { icon: Scale, en: ["No paid rankings", "Hospitals can't pay to rank higher. Partners are clearly labelled."], hi: ["पैसे से रैंकिंग नहीं", "कोई अस्पताल पैसे देकर ऊपर नहीं आ सकता। पार्टनर साफ़ लिखे होते हैं।"] },
    { icon: BadgeCheck, en: ["Honest about our data", "Every number says where it came from: official, modeled or demo."], hi: ["डेटा पर ईमानदारी", "हर आँकड़ा बताता है कि वह कहाँ से आया: सरकारी, अनुमान या डेमो।"] },
    { icon: ShieldCheck, en: ["Safety first", "Danger signs always point you to 108 or the nearest hospital, fast."], hi: ["सुरक्षा सबसे पहले", "ख़तरे के संकेत पर हमेशा तुरंत 108 या पास का अस्पताल।"] },
  ];
  return (
    <section className="rounded-[2rem] bg-gradient-to-b from-[#F4FBF8] to-white px-5 py-12 ring-1 ring-teal-900/5 sm:px-10 sm:py-16">
      <SectionHead
        eyebrow={hi ? "भरोसा" : "Why trust us"}
        title={hi ? "सच्चाई पर बना, आपकी सुविधा के लिए" : "Built on honesty, made for your comfort"}
        action={{ href: "/trust", label: hi ? "हमारा डेटा कैसे काम करता है" : "How our data works" }}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s, i) => (
          <Reveal key={s.en} delay={i * 80}>
            <div className="h-full rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200/70">
              <p className="text-3xl font-extrabold text-[#0F766E] sm:text-4xl">
                <CountUp value={s.v} />
                {s.v > 2 ? "+" : ""}
              </p>
              <p className="mt-2 text-sm text-slate-600">{hi ? s.hi : s.en}</p>
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-400">
        {p.mode === "live"
          ? hi ? "लाइव डेटाबेस से गिनती" : "Counts from the live database"
          : hi ? "ऑफ़लाइन डेमो डेटा से गिनती" : "Counts from the offline demo data"}
      </p>
      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        {promises.map((x, i) => (
          <Reveal key={x.en[0]} delay={(i % 2) * 100}>
            <div className="flex h-full gap-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200/70 transition hover:shadow-md">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-[#0F766E]">
                <x.icon className="h-6 w-6" />
              </span>
              <div>
                <p className="text-base font-bold text-slate-900">{hi ? x.hi[0] : x.en[0]}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{hi ? x.hi[1] : x.en[1]}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 6. Plans: Free / Premium / for hospitals (picture 2 idea)          */
/* ------------------------------------------------------------------ */
export function PlansSection({ lang }: L) {
  const hi = lang === "hi";
  return (
    <section>
      <SectionHead
        eyebrow={hi ? "प्लान" : "Plans"}
        title={hi ? "डॉक्टर से बात, आपकी ज़रूरत के हिसाब से" : "Talk to a doctor, your way"}
        sub={hi ? "मुफ़्त में शुरू करें। ज़्यादा समय चाहिए तो प्रीमियम लें। (अभी डेमो, कोई असली भुगतान नहीं)" : "Start free. Choose Premium when you want more time. (Demo for now, no real payment.)"}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Reveal>
          <div className="flex h-full flex-col rounded-[2rem] bg-white p-8 shadow-sm ring-1 ring-slate-200/70">
            <p className="text-lg font-bold text-[#0F766E]">{hi ? "मुफ़्त" : "Free"}</p>
            <p className="mt-2 text-4xl font-extrabold text-slate-900">₹0</p>
            <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-700">
              {(hi
                ? ["सारथी AI और लक्षण जाँच", "असली खर्च और अस्पताल तुलना", `डॉक्टर से ${FREE_CONSULT_MINUTES} मिनट की कॉल, कतार में`]
                : ["Saarthi AI & symptom check", "Real cost & hospital comparison", `${FREE_CONSULT_MINUTES}-minute doctor call, queued`]
              ).map((t) => (
                <li key={t} className="flex gap-2.5"><CircleCheck className="h-5 w-5 shrink-0 text-[#0F766E]" />{t}</li>
              ))}
            </ul>
            <Link href="/assistant" className="mt-8 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#0F766E] text-sm font-bold text-white transition hover:bg-[#115E59]">
              {hi ? "मुफ़्त शुरू करें" : "Start free"} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Reveal>
        <Reveal delay={100}>
          <div className="relative flex h-full flex-col overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#0F766E] to-[#063B36] p-8 text-white shadow-2xl shadow-teal-900/20 lg:-translate-y-3">
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
            <span className="inline-flex w-fit rounded-full bg-amber-300 px-3 py-1 text-[11px] font-extrabold text-amber-950">{hi ? "लोकप्रिय" : "POPULAR"}</span>
            <p className="mt-3 flex items-center gap-2 text-lg font-bold text-amber-200"><Crown className="h-5 w-5" /> Premium</p>
            <p className="mt-2 text-4xl font-extrabold">₹{PREMIUM_PRICE_INR}<span className="text-base font-medium text-teal-100">{hi ? "/महीना" : "/month"}</span></p>
            <ul className="mt-6 flex-1 space-y-3 text-sm text-teal-50">
              {(hi
                ? ["तुरंत ऑनलाइन डॉक्टर अपॉइंटमेंट", `डॉक्टर से ${PREMIUM_CONSULT_MINUTES} मिनट तक बात`, "मुफ़्त की सारी सुविधाएँ"]
                : ["Instant online doctor appointment", `Up to ${PREMIUM_CONSULT_MINUTES} minutes with a doctor`, "Everything in Free"]
              ).map((t) => (
                <li key={t} className="flex gap-2.5"><CircleCheck className="h-5 w-5 shrink-0 text-amber-200" />{t}</li>
              ))}
            </ul>
            <Link href="/premium" className="mt-8 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-slate-900 transition hover:-translate-y-0.5">
              {hi ? "प्रीमियम देखें" : "See Premium"} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Reveal>
        <Reveal delay={200}>
          <div className="flex h-full flex-col rounded-[2rem] bg-[#FFF8EE] p-8 ring-1 ring-amber-200/70">
            <p className="flex items-center gap-2 text-lg font-bold text-amber-800"><Handshake className="h-5 w-5" /> {hi ? "अस्पतालों के लिए" : "For hospitals"}</p>
            <p className="mt-2 text-base text-slate-700">
              {hi ? "पार्टनर बनिए और ऐप से सीधे मरीज़ों के अपॉइंटमेंट पाइए, उनकी सहमति के साथ।" : "Become a partner and receive appointment requests directly, always with the patient's consent."}
            </p>
            <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-700">
              {(hi ? ["तय मासिक फ़ीस, कोई कमीशन नहीं", "हॉस्पिटल डैशबोर्ड", "सत्यापित बैज"] : ["Fixed monthly fee, no commission", "Hospital dashboard", "Verified badge"]).map((t) => (
                <li key={t} className="flex gap-2.5"><CircleCheck className="h-5 w-5 shrink-0 text-amber-700" />{t}</li>
              ))}
            </ul>
            <Link href="/partners" className="mt-8 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-amber-700/30 text-sm font-bold text-amber-900 transition hover:bg-amber-100">
              {hi ? "पार्टनर बनें" : "Partner with us"} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 7. Closing reassurance + help line                                 */
/* ------------------------------------------------------------------ */
export function ClosingCta({ lang }: L) {
  const hi = lang === "hi";
  return (
    <Reveal>
      <section className="relative overflow-hidden rounded-[2rem] bg-[#071C19] px-6 py-14 text-center text-white sm:px-12 sm:py-20">
        <svg viewBox="0 0 600 80" className="pointer-events-none absolute inset-x-0 top-4 mx-auto h-16 w-full opacity-20" fill="none" aria-hidden>
          <path className="sehat-ecg-loop" d="M0 40 H220 L240 40 L256 8 L276 72 L292 20 L304 40 H600" stroke="#5EEAD4" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="relative mx-auto max-w-2xl">
          <HeartPulse className="mx-auto h-10 w-10 text-teal-300" />
          <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">
            {hi ? "आप अकेले नहीं हैं।" : "You don't have to figure it out alone."}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-teal-100/85">
            {hi ? "जब भी चिंता हो, सारथी से पूछिए। हम आराम से, आपकी भाषा में, सही रास्ता दिखाएँगे।" : "Whenever you're worried, ask Saarthi. We'll calmly show you the right way, in your language."}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/assistant" className="inline-flex min-h-[50px] items-center gap-2 rounded-full bg-teal-400 px-7 text-sm font-extrabold text-slate-950 transition hover:bg-teal-300">
              <Bot className="h-5 w-5" /> {hi ? "सारथी से बात करें" : "Talk to Saarthi"}
            </Link>
            <a href="tel:108" className="inline-flex min-h-[50px] items-center gap-2 rounded-full border border-red-400/50 bg-red-600/90 px-7 text-sm font-bold transition hover:bg-red-500">
              <Siren className="h-5 w-5" /> {hi ? "आपातकाल: 108" : "Emergency: 108"}
            </a>
          </div>
          <p className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-teal-100/60">
            <span className="inline-flex items-center gap-1.5"><Languages className="h-4 w-4" /> {hi ? "हिंदी और English" : "Hindi & English"}</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4" /> {hi ? "24x7 उपलब्ध" : "Available 24x7"}</span>
            <span className="inline-flex items-center gap-1.5"><MapPinned className="h-4 w-4" /> {hi ? "टियर 2/3 शहरों के लिए" : "Made for Tier 2/3 India"}</span>
            <span className="inline-flex items-center gap-1.5"><FileHeart className="h-4 w-4" /> {hi ? "सलाह, निदान नहीं" : "Guidance, not a diagnosis"}</span>
          </p>
        </div>
      </section>
    </Reveal>
  );
}
