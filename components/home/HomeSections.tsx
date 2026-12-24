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
  Droplet,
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
  Scissors,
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
import { useDoctorSpecialties } from "@/lib/useDoctorSpecialties";
import { FREE_CONSULT_MINUTES, PREMIUM_CONSULT_MINUTES, PREMIUM_CONSULTS_PER_MONTH, PREMIUM_PRICE_INR } from "@/lib/business";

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
    <Reveal className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">{eyebrow}</p>
        <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{title}</h2>
        {sub && <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">{sub}</p>}
      </div>
      {action && (
        <Link href={action.href} className="group inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:underline">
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
    { href: "/assistant", icon: Bot, en: "Check symptoms", hi: "लक्षण जाँचें", subEn: "Talk to Saarthi AI", subHi: "सारथी AI से बात करें", tone: "from-brand-500 to-brand-700" },
    { href: "/cost?view=real", icon: IndianRupee, en: "Real treatment cost", hi: "इलाज का असली खर्च", subEn: "Beyond the sticker price", subHi: "सिर्फ़ बिल नहीं, पूरा खर्च", tone: "from-amber-400 to-orange-500" },
    { href: "/find-care?tab=hospitals", icon: Building2, en: "Find a hospital", hi: "अस्पताल खोजें", subEn: "Near you, compared fairly", subHi: "पास में, ईमानदार तुलना", tone: "from-sky-500 to-blue-600" },
    { href: "/scan?mode=report", icon: ScanLine, en: "Understand a report", hi: "रिपोर्ट समझें", subEn: "Photo of report or bill", subHi: "रिपोर्ट या बिल की फ़ोटो", tone: "from-violet-500 to-purple-600" },
  ];
  return (
    <section aria-label={hi ? "आपको क्या चाहिए" : "What do you need"} className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
      {tiles.map((t, i) => (
        <Reveal key={t.href} delay={i * 90}>
          <Link
            href={t.href}
            className="group relative flex h-full items-center gap-4 overflow-hidden rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:ring-brand-200 sm:p-5"
          >
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${t.tone} text-white shadow-md transition duration-300 group-hover:scale-110 group-hover:rotate-3`}>
              <t.icon className="h-6 w-6" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900 sm:text-base">{hi ? t.hi : t.en}</p>
              <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{hi ? t.subHi : t.subEn}</p>
            </div>
            <ArrowRight className="ml-auto hidden h-5 w-5 shrink-0 text-slate-300 transition group-hover:translate-x-1 group-hover:text-brand-700 sm:block" />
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
  { s: "General Surgery", icon: Scissors, en: "Operations", hi: "ऑपरेशन" },
  { s: "Nephrology", icon: Droplet, en: "Kidney", hi: "गुर्दे" },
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
  const withDoctors = useDoctorSpecialties();
  return (
    <section>
      <SectionHead
        eyebrow={hi ? "विशेषज्ञता" : "Specialities"}
        title={hi ? "किस डॉक्टर के पास जाएँ?" : "Which doctor do you need?"}
        action={{ href: "/find-care?tab=doctors", label: hi ? "सभी डॉक्टर" : "All doctors" }}
      />
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
        {SPECIALITIES.filter((x) => withDoctors.includes(x.s)).map((x, i) => (
          <Reveal key={x.s} delay={(i % 6) * 50}>
            <Link
              href={`/find-care?tab=hospitals&specialty=${encodeURIComponent(x.s)}`}
              className="group flex h-full flex-col items-center gap-2 rounded-2xl bg-white px-2 py-3.5 text-center ring-1 ring-slate-200/70 transition duration-300 hover:-translate-y-1 hover:bg-brand-50/60 hover:shadow-md hover:ring-brand-200"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition duration-300 group-hover:scale-110 group-hover:bg-brand-700 group-hover:text-white">
                <x.icon className="h-5 w-5" />
              </span>
              <span className="text-[12px] font-semibold leading-tight text-slate-800">{hi ? x.hi : x.en}</span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** Common symptoms as small chips (used under the hero search). */
export function SymptomChips({ lang }: L) {
  const hi = lang === "hi";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-slate-500">{hi ? "आम तकलीफ़ें:" : "Common:"}</span>
      {SYMPTOMS.map((x) => (
        <Link
          key={x.en}
          href={`/assistant?q=${encodeURIComponent(x.q)}`}
          className="group inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:text-rose-600 hover:ring-rose-200"
        >
          <x.icon className="h-3.5 w-3.5 text-rose-500" />
          {hi ? x.hi : x.en}
        </Link>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. How it works: auto-advancing 4-step stepper (picture 3 idea)    */
/* ------------------------------------------------------------------ */
const STEPS = [
  { icon: MessageCircleHeart, en: ["Tell us what you feel", "Type or speak in Hindi or English. Saarthi listens calmly and asks simple questions."], hi: ["बताइए क्या तकलीफ़ है", "हिंदी या English में लिखिए या बोलिए। सारथी आराम से सुनता है और आसान सवाल पूछता है।"] },
  { icon: Stethoscope, en: ["Understand the right care", "Get the right speciality and urgency level, with clear red-flag warnings when it matters."], hi: ["सही इलाज समझिए", "सही विशेषज्ञ और कितना ज़रूरी है, यह जानिए। ख़तरे के संकेत हों तो साफ़ चेतावनी।"] },
  { icon: IndianRupee, en: ["See the real cost", "Hospital bill plus travel, stay and food, and which scheme can cover it."], hi: ["असली खर्च देखिए", "अस्पताल का बिल, साथ में सफ़र, रुकना और खाना, और कौन-सी योजना मदद करेगी।"] },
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

  return (
    <section ref={ref} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <SectionHead
        eyebrow={hi ? "आसान 4 कदम" : "Simple 4-step journey"}
        title={hi ? "सेहतसारथी कैसे काम करता है" : "How SehatSaarthi works"}
        action={{ href: "/assistant", label: hi ? "अभी शुरू करें" : "Start now" }}
      />
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((st, i) => {
          const on = i === active;
          const [title, body] = hi ? st.hi : st.en;
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  setActive(i);
                  setPaused(true);
                }}
                aria-current={on ? "step" : undefined}
                className={`relative flex h-full w-full flex-col items-start gap-2 overflow-hidden rounded-2xl p-4 text-left transition-all duration-500 ${
                  on
                    ? "bg-gradient-to-br from-brand-700 to-brand-900 text-white shadow-lg shadow-brand-900/15"
                    : "bg-white text-slate-800 ring-1 ring-slate-200/70 hover:ring-brand-200"
                }`}
              >
                <span aria-hidden className={`absolute right-4 top-4 text-4xl font-black leading-none ${on ? "text-white/45" : "text-brand-300"}`}>
                  0{i + 1}
                </span>
                <span className={`relative flex h-10 w-10 items-center justify-center rounded-xl ${on ? "bg-white text-brand-700" : "bg-brand-50 text-brand-700"}`}>
                  <st.icon className="h-5 w-5" />
                </span>
                <span className="relative text-sm font-bold">{title}</span>
                <span className={`relative text-xs leading-relaxed ${on ? "text-brand-50/90" : "text-slate-500"}`}>{body}</span>
                <span className="relative mt-auto block h-1 w-full overflow-hidden rounded-full bg-black/10">
                  {on && (
                    <span
                      key={`${active}-${paused}`}
                      className={`block h-full w-full bg-amber-300 ${paused || !inView ? "" : "sehat-progress-fill"}`}
                      style={{ ["--step-ms" as string]: `${STEP_MS}ms` }}
                    />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Feature showcase: big alternating panels with live mini-visuals */
/* ------------------------------------------------------------------ */
function CostVisual({ hi }: { hi: boolean }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const rows = [
    { en: "Hospital bill", hi: "अस्पताल बिल", v: 66, c: "bg-brand-500" },
    { en: "Travel & stay", hi: "सफ़र व रुकना", v: 20, c: "bg-sky-400" },
    { en: "Food & medicines", hi: "खाना व दवाइयाँ", v: 14, c: "bg-amber-400" },
  ];
  return (
    <div ref={ref} className="mb-4 space-y-2.5 rounded-2xl bg-white/95 p-4 text-slate-800 shadow-xl">
      <p className="text-xs font-bold uppercase tracking-widest text-amber-600">{hi ? "उदाहरण: असली खर्च" : "Example: the real cost"}</p>
      {rows.map((r, i) => (
        <div key={r.en}>
          <div className="flex justify-between text-xs">
            <span>{hi ? r.hi : r.en}</span>
            <span className="font-bold">{r.v}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${r.c} transition-[width] duration-1000 ease-out`}
              style={{ width: inView ? `${r.v}%` : "0%", transitionDelay: `${i * 150}ms` }}
            />
          </div>
        </div>
      ))}
      <p className="border-t border-slate-100 pt-2 text-[10px] text-slate-500">
        {hi ? "उदाहरण अनुमान, कोटेशन नहीं" : "Example estimate, not a quote"}
      </p>
    </div>
  );
}

function ScanVisual({ hi }: { hi: boolean }) {
  return (
    <div className="relative mb-4 w-full overflow-hidden rounded-2xl bg-white/95 p-4 text-slate-800 shadow-xl">
      <span aria-hidden className="sehat-scan absolute inset-x-4 h-0.5 rounded-full bg-violet-500 shadow-[0_0_14px_3px_rgba(139,92,246,0.5)]" />
      <p className="text-xs font-bold uppercase tracking-widest text-violet-600">{hi ? "रिपोर्ट पढ़ी जा रही है" : "Reading your report"}</p>
      {[
        { en: "Haemoglobin", v: "10.8 g/dL", s: "low", sEn: "Slightly low", sHi: "थोड़ा कम" },
        { en: "Blood sugar (F)", v: "92 mg/dL", s: "ok", sEn: "Normal", sHi: "सामान्य" },
        { en: "TSH", v: "2.1 mIU/L", s: "ok", sEn: "Normal", sHi: "सामान्य" },
      ].map((r) => (
        <div key={r.en} className="mt-2 flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs">
          <span className="font-medium">{r.en}</span>
          <span className="flex items-center gap-2">
            <span className="text-slate-500">{r.v}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${r.s === "low" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
              {hi ? r.sHi : r.sEn}
            </span>
          </span>
        </div>
      ))}
      <p className="mt-2 text-[10px] text-slate-500">{hi ? "उदाहरण · डॉक्टर से ज़रूर पूछें" : "Example · always confirm with a doctor"}</p>
    </div>
  );
}

function EmergencyVisual({ hi }: { hi: boolean }) {
  return (
    <div className="mb-4 w-full rounded-2xl bg-white/95 p-4 text-slate-800 shadow-xl">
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
      <div className="relative mt-5 h-2 rounded-full bg-slate-100">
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
      <p className="mt-2 text-[10px] text-slate-500">{hi ? "डेमो · असली आपात स्थिति में 108" : "Demo · real emergency: call 108"}</p>
    </div>
  );
}

function HealthBookVisual({ hi }: { hi: boolean }) {
  const items = hi
    ? ["डायबिटीज़ में क्या खाएँ", "बच्चों का टीकाकरण", "बुखार में कब डॉक्टर के पास जाएँ"]
    : ["What to eat with diabetes", "Child vaccination schedule", "When fever needs a doctor"];
  return (
    <div className="mb-4 w-full space-y-2">
      {items.map((t, i) => (
        <div
          key={t}
          className="sehat-float flex items-center gap-2.5 rounded-xl bg-white/95 p-2.5 text-slate-800 shadow-lg"
          style={{ animationDelay: `${i * 0.8}s`, marginLeft: `${i * 10}px` }}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <BookOpen className="h-4 w-4" />
          </span>
          <span className="text-xs font-semibold">{t}</span>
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
      en: "The hospital bill is only part of it. We add travel, stay and food, then show which government scheme can help.",
      hi: "अस्पताल का बिल सिर्फ़ एक हिस्सा है। हम सफ़र, रुकना और खाना जोड़ते हैं, और बताते हैं कौन-सी सरकारी योजना मदद करेगी।",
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
    bg: "from-brand-500 via-brand-600 to-brand-800",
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
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {FEATURES.map((f, i) => (
          <Reveal key={f.key} delay={i * 90}>
            <article className={`group relative flex h-full flex-col overflow-hidden rounded-3xl bg-gradient-to-br ${f.bg} p-5 text-white shadow-lg transition duration-300 hover:-translate-y-1 hover:shadow-2xl`}>
              <span className="relative inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold backdrop-blur-sm">
                <f.icon className="h-3.5 w-3.5" /> {hi ? f.tag.hi : f.tag.en}
              </span>
              <h3 className="relative mt-3 text-lg font-extrabold leading-snug">{hi ? f.title.hi : f.title.en}</h3>
              <p className="relative mt-1.5 text-[13px] leading-relaxed text-white/85">{hi ? f.body.hi : f.body.en}</p>
              <div className="relative mt-4 origin-top scale-[0.92] transition duration-500 group-hover:scale-95">
                <f.Visual hi={hi} />
              </div>
              <Link
                href={f.href}
                className="relative mt-auto inline-flex min-h-[40px] w-fit items-center gap-1.5 rounded-full bg-white px-4 pt-0 text-xs font-bold text-slate-900 shadow-md transition hover:-translate-y-0.5"
              >
                {hi ? f.cta.hi : f.cta.en} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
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
  const { mode, savedAt, trustCounts: c } = useDataTrust();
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
    { icon: Scale, en: ["We say who pays us", "Trusted partners show a little higher, always with a tag. Never in an emergency, and bad ratings remove it."], hi: ["कौन पैसे देता है, हम बताते हैं", "भरोसेमंद पार्टनर थोड़ा ऊपर दिखते हैं, हमेशा टैग के साथ। इमरजेंसी में कभी नहीं, और ख़राब रेटिंग पर टैग हट जाता है।"] },
    { icon: BadgeCheck, en: ["Honest about our data", "Every number says where it came from: official, modeled or demo."], hi: ["डेटा पर ईमानदारी", "हर आँकड़ा बताता है कि वह कहाँ से आया: सरकारी, अनुमान या डेमो।"] },
    { icon: ShieldCheck, en: ["Safety first", "Danger signs always point you to 108 or the nearest hospital, fast."], hi: ["सुरक्षा सबसे पहले", "ख़तरे के संकेत पर हमेशा तुरंत 108 या पास का अस्पताल।"] },
  ];
  return (
    <section className="rounded-3xl bg-gradient-to-b from-cream to-white px-5 py-7 ring-1 ring-brand-900/5 sm:px-8 sm:py-8">
      <SectionHead
        eyebrow={hi ? "भरोसा" : "Why trust us"}
        title={hi ? "सच्चाई पर बना, आपकी सुविधा के लिए" : "Built on honesty, made for your comfort"}
        action={{ href: "/trust", label: hi ? "हमारा डेटा कैसे काम करता है" : "How our data works" }}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s, i) => (
          <Reveal key={s.en} delay={i * 80}>
            <div className="h-full rounded-2xl bg-white p-4 text-center shadow-sm ring-1 ring-slate-200/70">
              <p className="text-2xl font-extrabold text-brand-700 sm:text-3xl">
                <CountUp value={s.v} />
                {s.v > 2 ? "+" : ""}
              </p>
              <p className="mt-1 text-xs text-slate-600 sm:text-sm">{hi ? s.hi : s.en}</p>
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-400">
        {p.mode === "live"
          ? savedAt
            ? hi ? "हमारी सहेजी गई कॉपी से गिनती" : "Counts from our saved copy"
            : hi ? "लाइव डेटाबेस से गिनती" : "Counts from the live database"
          : hi ? "ऑफ़लाइन डेमो डेटा से गिनती" : "Counts from the offline demo data"}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {promises.map((x, i) => (
          <Reveal key={x.en[0]} delay={(i % 2) * 100}>
            <div className="flex h-full gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 transition hover:shadow-md">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <x.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900">{hi ? x.hi[0] : x.en[0]}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{hi ? x.hi[1] : x.en[1]}</p>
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
      <div className="grid gap-4 lg:grid-cols-3">
        <Reveal>
          <div className="flex h-full flex-col rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200/70">
            <p className="text-lg font-bold text-brand-700">{hi ? "मुफ़्त" : "Free"}</p>
            <p className="mt-1 text-3xl font-extrabold text-slate-900">₹0</p>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">
              {(hi
                ? ["सारथी AI और लक्षण जाँच", "असली खर्च और अस्पताल तुलना", `डॉक्टर से ${FREE_CONSULT_MINUTES} मिनट की कॉल, कतार में`]
                : ["Saarthi AI & symptom check", "Real cost & hospital comparison", `${FREE_CONSULT_MINUTES}-minute doctor call, queued`]
              ).map((t) => (
                <li key={t} className="flex gap-2.5"><CircleCheck className="h-5 w-5 shrink-0 text-brand-700" />{t}</li>
              ))}
            </ul>
            <Link href="/assistant" className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-brand-700 text-sm font-bold text-white transition hover:bg-brand-800">
              {hi ? "मुफ़्त शुरू करें" : "Start free"} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Reveal>
        <Reveal delay={100}>
          <div className="relative flex h-full flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 to-[#063B36] p-6 text-white shadow-xl shadow-brand-900/20">
            <span className="inline-flex w-fit rounded-full bg-amber-300 px-3 py-1 text-[11px] font-extrabold text-slate-950">{hi ? "लोकप्रिय" : "POPULAR"}</span>
            <p className="mt-3 flex items-center gap-2 text-lg font-bold text-amber-200"><Crown className="h-5 w-5" /> Premium</p>
            <p className="mt-1 text-3xl font-extrabold">₹{PREMIUM_PRICE_INR}<span className="text-base font-medium text-brand-100">{hi ? "/महीना" : "/month"}</span></p>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-brand-50">
              {(hi
                ? [`हर महीने ${PREMIUM_CONSULTS_PER_MONTH} तुरंत डॉक्टर कॉल, ${PREMIUM_CONSULT_MINUTES} मिनट तक`, "डॉक्टर को दोबारा दिखाएँ, 39% या कम फ़ीस में", "पार्टनर अस्पतालों में छूट", "अपॉइंटमेंट का अनुरोध सूची में ऊपर", "पूरे परिवार के लिए"]
                : [`${PREMIUM_CONSULTS_PER_MONTH} instant doctor calls a month, up to ${PREMIUM_CONSULT_MINUTES} minutes`, "See the doctor again for 39% of the fee or less", "Discounts at partner hospitals", "Your visit requests go to the top", "For your whole family"]
              ).map((t) => (
                <li key={t} className="flex gap-2.5"><CircleCheck className="h-5 w-5 shrink-0 text-amber-200" />{t}</li>
              ))}
            </ul>
            <Link href="/premium" className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-slate-900 transition hover:-translate-y-0.5">
              {hi ? "प्रीमियम देखें" : "See Premium"} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Reveal>
        <Reveal delay={200}>
          <div className="flex h-full flex-col rounded-3xl bg-amber-50 p-6 ring-1 ring-amber-200/70">
            <p className="flex items-center gap-2 text-lg font-bold text-amber-800"><Handshake className="h-5 w-5" /> {hi ? "अस्पतालों के लिए" : "For hospitals"}</p>
            <p className="mt-1 text-sm text-slate-700">
              {hi ? "पार्टनर बनिए और ऐप से सीधे मरीज़ों के अपॉइंटमेंट पाइए, उनकी सहमति के साथ।" : "Become a partner and receive appointment requests directly, always with the patient's consent."}
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">
              {(hi ? ["तय मासिक फ़ीस, कोई कमीशन नहीं", "हॉस्पिटल डैशबोर्ड", "भरोसेमंद टैग और सूची में थोड़ी बढ़त"] : ["Fixed monthly fee, no commission", "Hospital dashboard", "Trusted tag and a small boost in the list"]).map((t) => (
                <li key={t} className="flex gap-2.5"><CircleCheck className="h-5 w-5 shrink-0 text-amber-700" />{t}</li>
              ))}
            </ul>
            <Link href="/partners" className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-2 border-amber-700/30 text-sm font-bold text-amber-900 transition hover:bg-amber-100">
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
      <section className="relative overflow-hidden rounded-3xl bg-night px-6 py-8 text-white sm:px-10">
        <svg viewBox="0 0 600 80" className="pointer-events-none absolute inset-x-0 top-2 mx-auto h-14 w-full opacity-20" fill="none" aria-hidden>
          <path className="sehat-ecg-loop" d="M0 40 H220 L240 40 L256 8 L276 72 L292 20 L304 40 H600" stroke="#5EEAD4" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="relative flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-400/15 text-brand-300 ring-1 ring-brand-300/30">
              <HeartPulse className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                {hi ? "आप अकेले नहीं हैं।" : "You don't have to figure it out alone."}
              </h2>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-brand-100/85">
                {hi ? "जब भी चिंता हो, सारथी से पूछिए। हम आराम से, आपकी भाषा में, सही रास्ता दिखाएँगे।" : "Whenever you're worried, ask Saarthi. We'll calmly show you the right way, in your language."}
              </p>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-brand-100/60">
                <span className="inline-flex items-center gap-1.5"><Languages className="h-3.5 w-3.5" /> {hi ? "हिंदी और English" : "Hindi & English"}</span>
                <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> {hi ? "24x7 उपलब्ध" : "Available 24x7"}</span>
                <span className="inline-flex items-center gap-1.5"><MapPinned className="h-3.5 w-3.5" /> {hi ? "टियर 2/3 शहरों के लिए" : "Made for Tier 2/3 India"}</span>
                <span className="inline-flex items-center gap-1.5"><FileHeart className="h-3.5 w-3.5" /> {hi ? "सलाह, निदान नहीं" : "Guidance, not a diagnosis"}</span>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link href="/assistant" className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-brand-400 px-6 text-sm font-extrabold text-slate-950 transition hover:bg-brand-300">
              <Bot className="h-5 w-5" /> {hi ? "सारथी से बात करें" : "Talk to Saarthi"}
            </Link>
            <a href="tel:108" className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-red-400/50 bg-red-600/90 px-6 text-sm font-bold transition hover:bg-red-500">
              <Siren className="h-5 w-5" /> {hi ? "आपातकाल: 108" : "Emergency: 108"}
            </a>
          </div>
        </div>
      </section>
    </Reveal>
  );
}
