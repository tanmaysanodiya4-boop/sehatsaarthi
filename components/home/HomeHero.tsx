"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadDangerModel } from "@/lib/assistant/triageModel";
import { isDangerNow } from "@/lib/assistant/urgentHelp";
import {
  Ambulance,
  ArrowRight,
  BadgeCheck,
  Bot,
  HeartHandshake,
  IndianRupee,
  Lock,
  Search,
  ShieldCheck,
} from "lucide-react";
import { SymptomChips } from "@/components/home/HomeSections";

const PROMPTS_EN = ["fever for 2 days", "knee replacement cost", "hospital near me", "check my hospital bill", "chest pain"];
const PROMPTS_HI = ["2 दिन से बुखार", "घुटना बदलने का खर्च", "पास का अस्पताल", "अस्पताल का बिल जाँचें", "सीने में दर्द"];

/** Types the rotating search examples letter by letter. */
function useTypingPlaceholder(words: string[]) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setText(words[0]);
      return;
    }
    let w = 0;
    let i = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const word = words[w % words.length];
      i += deleting ? -1 : 1;
      setText(word.slice(0, i));
      let wait = deleting ? 35 : 70;
      if (!deleting && i === word.length) {
        deleting = true;
        wait = 1600;
      } else if (deleting && i === 0) {
        deleting = false;
        w += 1;
        wait = 300;
      }
      timer = setTimeout(step, wait);
    };
    timer = setTimeout(step, 500);
    return () => clearTimeout(timer);
  }, [words]);
  return text;
}

export function routeQuery(q: string): string {
  const s = q.trim();
  if (!s) return "/assistant";
  // "urgent doctor, heart attack" must reach the 108 screen, not a hospital list.
  if (isDangerNow(s)) return `/assistant?q=${encodeURIComponent(s)}`;
  if (/(cost|price|kharcha|kharch|खर्च|rupee|fee|estimate|kitna)/i.test(s)) return "/cost?view=real";
  if (/(bill|बिल)/i.test(s)) return "/scan?mode=bill";
  if (/(report|रिपोर्ट)/i.test(s)) return "/scan?mode=report";
  if (/(hospital|doctor|clinic|near|paas|अस्पताल|डॉक्टर)/i.test(s)) return "/find-care?tab=hospitals";
  return `/assistant?q=${encodeURIComponent(s)}`;
}

export function HomeHero({ lang }: { lang: "en" | "hi" }) {
  const hi = lang === "hi";
  const router = useRouter();
  const [q, setQ] = useState("");
  const typed = useTypingPlaceholder(hi ? PROMPTS_HI : PROMPTS_EN);

  return (
    <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-cream via-brand-50 to-amber-50 px-5 py-10 ring-1 ring-brand-900/5 sm:px-10 sm:py-12 lg:px-14 lg:py-14">
      {/* soft background shapes */}
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand-200/40 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 right-10 h-96 w-96 rounded-full bg-amber-100/70 blur-3xl" />

      <div className="relative grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        {/* Left: message + search */}
        <div className="animate-page-in space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-1.5 text-xs font-bold text-brand-700 shadow-sm ring-1 ring-brand-100">
            <HeartHandshake className="h-4 w-4" />
            {hi ? "मरीज़ों के लिए मुफ़्त · हिंदी और English" : "Free for patients · Hindi & English"}
          </span>

          <h1 className="text-[2.15rem] font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.1rem]">
            {hi ? (
              <>
                सही इलाज, <span className="text-brand-700">सच्चा खर्च</span>,
                <br className="hidden sm:block" /> हर कदम आपके साथ।
              </>
            ) : (
              <>
                The right care, <span className="text-brand-700">the honest cost</span>,
                <br className="hidden sm:block" /> right beside you.
              </>
            )}
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
            {hi
              ? "लक्षण बताइए, असली खर्च जानिए, और अपने पास सही अस्पताल चुनिए। बिना घबराहट, बिना छुपे खर्च।"
              : "Tell us what you feel, see what treatment will really cost, and choose the right hospital near you. Calmly, with nothing hidden."}
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              router.push(routeQuery(q));
            }}
            className="group flex max-w-xl items-center gap-2 rounded-2xl bg-white p-2 shadow-lg shadow-brand-900/5 ring-1 ring-slate-200 transition focus-within:ring-2 focus-within:ring-brand-700"
          >
            <Search className="ml-3 h-5 w-5 shrink-0 text-brand-700" aria-hidden />
            <div className="relative min-w-0 flex-1">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => void loadDangerModel()}
                aria-label={hi ? "लक्षण, इलाज या अस्पताल खोजें" : "Search a symptom, treatment or hospital"}
                className="min-h-[48px] w-full bg-transparent px-2 text-base text-slate-900 outline-none focus-visible:outline-none"
              />
              {!q && (
                <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2 flex items-center truncate text-base text-slate-400">
                  {hi ? "खोजें: " : "Try: "}
                  <span className="ml-1 text-brand-700">{typed}</span>
                  <span className="sehat-caret ml-0.5 text-brand-700">|</span>
                </span>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white transition hover:bg-brand-800"
            >
              <span className="hidden sm:inline">{hi ? "शुरू करें" : "Start"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <SymptomChips lang={lang} />

          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
            {[
              { icon: Lock, en: "Your data stays on your device", hi: "आपका डेटा आपके फ़ोन में" },
              { icon: BadgeCheck, en: "Partners always labelled", hi: "पार्टनर पर हमेशा लिखा होता है" },
              { icon: ShieldCheck, en: "Guidance, not a diagnosis", hi: "सलाह, निदान नहीं" },
            ].map(({ icon: Icon, en, hi: h }) => (
              <li key={en} className="inline-flex items-center gap-2">
                <Icon className="h-4 w-4 text-brand-700" aria-hidden />
                {hi ? h : en}
              </li>
            ))}
          </ul>
        </div>

        {/* Right: floating "what it feels like" preview cards */}
        <div className="relative mx-auto h-[340px] w-full max-w-md sm:h-[380px]" aria-label={hi ? "ऐप की झलक (उदाहरण)" : "App preview (example)"}>
          <div className="absolute inset-6 rounded-[2rem] bg-gradient-to-br from-brand-700 to-brand-900 shadow-2xl shadow-brand-900/20">
            <svg viewBox="0 0 300 80" className="absolute inset-x-6 top-10 h-16 opacity-30" fill="none" aria-hidden>
              <path className="sehat-ecg-loop" d="M0 40 H90 L105 40 L117 12 L131 68 L143 24 L152 40 H300" stroke="#99F6E4" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="absolute bottom-24 left-7 hidden w-[48%] text-white sm:bottom-28 sm:block">
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-200">{hi ? "सेहतसारथी" : "SehatSaarthi"}</p>
              <p className="mt-1 text-xl font-bold leading-snug">
                {hi ? "घबराइए मत। हम साथ मिलकर समझेंगे।" : "Don't worry. We'll figure it out together."}
              </p>
            </div>
          </div>

          {/* chat bubble */}
          <div className="sehat-float absolute -left-1 top-2 w-60 rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-100 sm:-left-6">
            <p className="flex items-center gap-2 text-xs font-bold text-brand-700">
              <Bot className="h-4 w-4" /> Saarthi AI
            </p>
            <p className="mt-1.5 text-sm text-slate-700">
              {hi ? "2 दिन से बुखार? चलिए, आराम से समझते हैं।" : "Fever for 2 days? Let's look at it calmly."}
            </p>
          </div>

          {/* cost card */}
          <div className="sehat-float-slow absolute -right-1 top-[38%] w-56 rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-100 sm:-right-6" style={{ animationDelay: "1.2s" }}>
            <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
              <IndianRupee className="h-3.5 w-3.5" /> {hi ? "असली खर्च" : "Asli Kharcha"}
            </p>
            <p className="mt-1 text-xs text-slate-400 line-through">{hi ? "बिल ₹1,50,753" : "Sticker ₹1,50,753"}</p>
            <p className="text-lg font-extrabold text-slate-900">₹97,663</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full w-[64%] rounded-full bg-gradient-to-r from-brand-400 to-brand-700" />
            </div>
          </div>

          {/* ambulance card */}
          <div className="sehat-float absolute -bottom-3 -right-1 w-56 rounded-2xl sm:-right-6 bg-white p-4 shadow-xl ring-1 ring-slate-100" style={{ animationDelay: "2.4s" }}>
            <p className="flex items-center gap-2 text-xs font-bold text-red-600">
              <Ambulance className="h-4 w-4" /> {hi ? "आपातकाल" : "Emergency"}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-800">
              {hi ? "अस्पताल ने स्वीकार किया · ~5 मिनट" : "Hospital accepted · arriving ~5 min"}
            </p>
          </div>

          <p className="absolute -bottom-10 left-6 text-[11px] text-slate-400">{hi ? "उदाहरण झलक" : "Example preview"}</p>
        </div>
      </div>
    </section>
  );
}
