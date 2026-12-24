"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { CallMeForm } from "@/components/hospital/CallMeForm";
import { card, inr, primaryBtn, quietBtn } from "@/components/hospital/ui";
import { usePartners } from "@/components/PartnerRequestDialog";
import { TeamNoPlans } from "@/components/TeamNoPlans";
import { FREE_LISTING, PARTNER_PLANS, patientsToCover, type PartnerPlanId } from "@/lib/business";
import { useLang } from "@/lib/i18n";

export default function PartnersPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { partners } = usePartners();
  const [role, setRole] = useState<string | null>(null);
  const [value, setValue] = useState("500");

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setRole(d?.user?.role ?? null))
      .catch(() => {});
  }, []);

  if (role === "admin") return <TeamNoPlans hi={hi} />;
  const staff = role === "hospital_staff";
  const start = (plan?: PartnerPlanId) => (staff ? "/portal?tab=plan" : `/hospital/register${plan ? `?plan=${plan}` : ""}`);
  const need = patientsToCover(PARTNER_PLANS[0].monthlyFeeInr, Number(value));

  const reasons = hi
    ? [
        ["मरीज़ आपको पहले से खोज रहे हैं", "मध्य प्रदेश के अस्पताल पहले से हमारी सूची में हैं। गलत फ़ोन या कीमत दिखे तो मरीज़ कहीं और चला जाता है। इसे मुफ़्त में ठीक करें।"],
        ["कमीशन नहीं, तय फ़ीस", "दस मरीज़ आएँ या सौ, फ़ीस वही रहती है। हम हर मरीज़ पर कुछ नहीं लेते।"],
        ["मरीज़ तैयार होकर आता है", "अनुरोध में विभाग, तारीख और परेशानी लिखी होती है। आपके स्टाफ़ को बस एक कॉल करनी है।"],
        ["पहले देखें, फिर पैसे दें", "मुफ़्त डैशबोर्ड बताता है कितने मरीज़ों ने आपको देखा। फ़ायदा दिखे तभी प्लान लें।"],
      ]
    : [
        ["Patients already look you up here", "Hospitals across Madhya Pradesh are in our list today. If your phone or price is wrong, the patient goes elsewhere. Fix it for free."],
        ["A fixed fee, no commission", "Ten patients or a hundred, the fee is the same. We never take a cut per patient."],
        ["Patients arrive prepared", "A request comes with the department, the date and the problem. Your staff only has to make one call."],
        ["See the value before you pay", "The free dashboard shows how many patients looked at you. Take a plan only if that is worth it to you."],
      ];
  const steps = hi
    ? ["अपना अस्पताल चुनें और रजिस्ट्रेशन नंबर दें", "हमारी टीम जाँच कर मंज़ूरी देती है", "आपका डैशबोर्ड खुलता है, मुफ़्त", "जब चाहें प्लान चालू करें"]
    : ["Pick your hospital and give its registration number", "Our team checks and approves it", "Your dashboard opens, free", "Turn on a plan whenever you want"];

  return (
    <div className="space-y-12">
      <header className="max-w-3xl space-y-4">
        <h1 className="text-3xl font-bold leading-tight text-slate-900 sm:text-5xl">
          {hi ? "जो मरीज़ आपको खोज रहे हैं, उन तक पहुँचें" : "Reach the patients who are already looking for you"}
        </h1>
        <p className="text-base text-slate-700 sm:text-lg">
          {hi
            ? "छोटे और मध्यम अस्पतालों के लिए, जिनके पास मार्केटिंग या IT टीम नहीं है।"
            : "Made for small and mid-size hospitals that have no marketing or IT team."}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={staff ? "/portal" : start()} className={primaryBtn}>
            {staff ? (hi ? "मेरा डैशबोर्ड खोलें" : "Open my dashboard") : hi ? "मुफ़्त डैशबोर्ड पाएँ" : "Get your free dashboard"} <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/hospital/demo" className={quietBtn}>{hi ? "डेमो अस्पताल चलाकर देखें" : "Try the demo hospital"}</Link>
          {!staff && <Link href="/hospital/login" className="inline-flex min-h-[44px] items-center px-2 text-sm font-bold text-brand-800 hover:underline">{hi ? "अस्पताल लॉगिन" : "Hospital login"}</Link>}
        </div>
      </header>

      <section>
        <h2 className="text-2xl font-bold text-slate-900">{hi ? "अस्पताल क्यों जुड़े?" : "Why should a hospital join?"}</h2>
        <dl className="mt-5 grid gap-x-10 gap-y-7 md:grid-cols-2">
          {reasons.map(([t, d]) => (
            <div key={t} className="border-t-2 border-brand-700 pt-4">
              <dt className="text-lg font-bold text-slate-900">{t}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-slate-700">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-slate-900">{hi ? "प्लान" : "Plans"}</h2>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {[
            { id: null, name: hi ? FREE_LISTING.nameHi : FREE_LISTING.nameEn, fee: 0, pitch: hi ? FREE_LISTING.pitchHi : FREE_LISTING.pitchEn, features: hi ? FREE_LISTING.featuresHi : FREE_LISTING.featuresEn },
            ...PARTNER_PLANS.map((p) => ({ id: p.id, name: hi ? p.nameHi : p.nameEn, fee: p.monthlyFeeInr, pitch: hi ? p.pitchHi : p.pitchEn, features: hi ? p.featuresHi : p.featuresEn })),
          ].map((p) => (
            <div key={p.name} className={`${card} flex flex-col`}>
              <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
              <p className="mt-2 text-3xl font-extrabold tabular-nums text-slate-900">₹{inr(p.fee)}<span className="text-sm font-semibold text-slate-500"> / {hi ? "महीना" : "month"}</span></p>
              <p className="mt-2 text-sm text-slate-700">{p.pitch}</p>
              <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" /> {f}</li>)}
              </ul>
              <Link href={start(p.id ?? undefined)} className={`${p.id === "standard" ? primaryBtn : quietBtn} mt-5 w-full`}>
                {p.id ? (hi ? `${p.name} चुनें` : `Choose ${p.name}`) : hi ? "मुफ़्त शुरू करें" : "Start free"}
              </Link>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm font-semibold text-amber-900">
          {hi ? "यह प्रोटोटाइप है। अभी कोई असली पैसा नहीं लिया जाता।" : "This is a prototype. No real money is taken yet."}
        </p>
      </section>

      <section className="grid items-start gap-8 lg:grid-cols-2">
        <div className="rounded-2xl bg-night p-6 text-white sm:p-8">
          <h2 className="text-xl font-bold">{hi ? "क्या यह आपके लिए फ़ायदे का है?" : "Does it pay for you?"}</h2>
          <label className="mt-4 block text-sm font-semibold text-white/85">
            {hi ? "एक नए मरीज़ से आप औसतन कितना कमाते हैं?" : "What do you earn from one new patient, on average?"}
            <span className="mt-2 flex w-44 items-center rounded-xl bg-[#ffffff] pl-3 text-lg font-bold text-[#0f172a]">
              ₹<input type="number" min={1} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} className="min-h-[48px] w-full rounded-xl bg-transparent px-2 tabular-nums outline-none" />
            </span>
          </label>
          <p className="mt-5 text-3xl font-extrabold" aria-live="polite">
            {need === null ? "–" : hi ? `महीने में ${need} मरीज़` : `${need} ${need === 1 ? "patient" : "patients"} a month`}
          </p>
          <p className="mt-1 text-sm text-white/80">
            {hi ? `₹${inr(PARTNER_PLANS[0].monthlyFeeInr)} का पार्टनर प्लान इतने में निकल आता है।` : `is all it takes to cover the ₹${inr(PARTNER_PLANS[0].monthlyFeeInr)} Partner plan.`}
          </p>
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">{hi ? "कैसे शुरू करें" : "How to start"}</h2>
          <ol className="mt-4 space-y-4">
            {steps.map((s, i) => (
              <li key={s} className="flex items-start gap-3 text-sm font-semibold text-slate-800">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-extrabold text-white">{i + 1}</span>
                <span className="pt-1">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-slate-200 pt-8">
        <h2 className="text-xl font-bold text-slate-900">{hi ? "पैसे से क्या नहीं मिलता" : "What money cannot buy here"}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-700">
          {hi
            ? "सबसे ऊपर की जगह नहीं मिलती: प्लान से सूची में सिर्फ़ थोड़ी बढ़त मिलती है, और मरीज़ों की ख़राब रेटिंग उसे हटा देती है। मरीज़ का नंबर तभी मिलता है जब वह खुद सहमति दे। इमरजेंसी अलर्ट हर जाँचे हुए अस्पताल को मुफ़्त मिलता है, सबसे पास वाले को पहले।"
            : "Not the top spot: a plan gives only a small, labelled boost, and bad patient ratings take it away. Not a patient's number, unless the patient agrees. Emergency alerts are free for every checked hospital and go to the nearest ones first."}
        </p>
        {partners.length > 0 && (
          <p className="mt-3 text-sm text-slate-600">
            {hi ? "डेमो पार्टनर (असली समझौते नहीं): " : "Demo partners (not real tie-ups): "}
            {partners.map((p) => p.display_name).join("; ")}.
          </p>
        )}
      </section>

      {!staff && (
        <details className={`${card} group`}>
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 text-base font-bold text-slate-900">
            {hi ? "पहले बात करना चाहते हैं? हम कॉल करेंगे" : "Want to talk first? We will call you"}
            <ChevronDown className="h-5 w-5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-4"><CallMeForm hi={hi} /></div>
        </details>
      )}
    </div>
  );
}
