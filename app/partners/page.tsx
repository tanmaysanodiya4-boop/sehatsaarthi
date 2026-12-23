"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, Handshake, LayoutDashboard, Loader2, MessageSquare, ShieldCheck, Users } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { PARTNER_PLANS, type PartnerPlanId } from "@/lib/business";
import { usePartners } from "@/components/PartnerRequestDialog";

export default function PartnersPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { partners, loaded } = usePartners();
  const [form, setForm] = useState({
    hospitalName: "",
    city: "",
    contactName: "",
    contactPhone: "",
    contactEmail: "",
    plan: "standard" as PartnerPlanId,
    message: "",
  });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/business/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const steps = hi
    ? [
        { icon: Handshake, t: "टाई-अप करें", d: "तय मासिक शुल्क पर पार्टनर बनें। ऐप में अपॉइंटमेंट सिर्फ़ पार्टनर अस्पतालों में होते हैं।" },
        { icon: Users, t: "मरीज़ आपसे जुड़ते हैं", d: "मरीज़ Find care पर “Request appointment” दबाता है। सहमति देने पर ही उसका नाम और फ़ोन आपको मिलता है।" },
        { icon: LayoutDashboard, t: "अपना डैशबोर्ड", d: "Hospital Portal में सारे अपॉइंटमेंट अनुरोध, स्टेटस, कीमतें और इमरजेंसी अलर्ट एक जगह।" },
        { icon: MessageSquare, t: "हमसे सीधे बात", d: "डैशबोर्ड से सेहतसारथी टीम को कभी भी मैसेज करें।" },
      ]
    : [
        { icon: Handshake, t: "Tie up with us", d: "Become a partner for a fixed monthly fee. In the app, appointments go only to partner hospitals." },
        { icon: Users, t: "Patients reach you", d: "A patient taps “Request appointment” on Find care. You get their name and phone only after they tick consent." },
        { icon: LayoutDashboard, t: "Your own dashboard", d: "The Hospital Portal shows your appointment requests, their status, your prices and emergency alerts in one place." },
        { icon: MessageSquare, t: "Talk to us directly", d: "Message the SehatSaarthi team from your dashboard at any time." },
      ];

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-900 ring-1 ring-amber-200">
          {hi ? "प्रोटोटाइप: कोई बिलिंग नहीं" : "Prototype: no billing yet"}
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
          <Building2 className="h-7 w-7 text-brand-700" aria-hidden />
          {hi ? "अस्पतालों के लिए: सेहतसारथी पार्टनर बनें" : "For hospitals: become a SehatSaarthi partner"}
        </h1>
        <p className="max-w-2xl text-sm text-slate-600">
          {hi
            ? "मरीज़ सही अस्पताल और स्पष्ट कीमत खोजने के लिए सेहतसारथी का उपयोग करते हैं। पार्टनर बनकर उनसे सीधे जुड़ें।"
            : "Patients across cities and towns use SehatSaarthi to find the right hospital at a transparent price. Partner with us to reach them directly."}
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(({ icon: Icon, t, d }, i) => (
          <div key={t} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="text-sm font-bold text-slate-900">
              {i + 1}. {t}
            </h2>
            <p className="text-xs text-slate-600">{d}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {PARTNER_PLANS.map((p) => (
          <div key={p.id} className={`space-y-3 rounded-2xl bg-white p-5 shadow-sm ${p.id === "plus" ? "border-2 border-brand-700" : "border border-slate-200"}`}>
            <h2 className="text-lg font-bold text-slate-900">{hi ? p.nameHi : p.nameEn}</h2>
            <p className="text-2xl font-extrabold text-brand-700">
              ₹{p.monthlyFeeInr.toLocaleString("en-IN")}
              <span className="text-sm font-semibold text-slate-500"> / {hi ? "महीना" : "month"}</span>
            </p>
            <ul className="space-y-1.5 text-sm text-slate-700">
              {(hi ? p.featuresHi : p.featuresEn).map((f) => (
                <li key={f} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50/60 p-4 text-sm text-slate-800">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden />
        <p>
          {hi
            ? "मरीज़ की जानकारी: अस्पताल को सिर्फ़ वही मिलता है जो मरीज़ ने ख़ुद भेजा (नाम, फ़ोन, अनुरोध), और सिर्फ़ तब जब मरीज़ ने सहमति दी हो। सहमति का वाक्य हर अनुरोध के साथ सेव होता है। पैसा देकर रैंकिंग नहीं बदलती।"
            : "Patient data: a hospital receives only what the patient chose to send (name, phone, request), and only after the patient ticks consent. The exact consent sentence is stored with every request. The fee is fixed: there is no commission per patient, and paying never changes search ranking."}
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">{hi ? "पार्टनर बनने का अनुरोध" : "Ask to become a partner"}</h2>
          {sent ? (
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              {hi ? "धन्यवाद! हमारी टीम जल्द संपर्क करेगी।" : "Thank you! Our team will contact you soon."}
            </p>
          ) : (
            <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["hospitalName", hi ? "अस्पताल का नाम" : "Hospital name", "organization", true],
                  ["city", hi ? "शहर" : "City", "address-level2", true],
                  ["contactName", hi ? "संपर्क व्यक्ति" : "Contact person", "name", true],
                  ["contactPhone", hi ? "मोबाइल" : "Mobile", "tel", true],
                  ["contactEmail", hi ? "ईमेल (वैकल्पिक)" : "Email (optional)", "email", false],
                ] as const
              ).map(([k, label, ac, req]) => (
                <label key={k} className="block text-xs font-semibold text-slate-700">
                  {label}
                  <input
                    required={req}
                    autoComplete={ac}
                    value={form[k]}
                    onChange={set(k)}
                    maxLength={140}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
                  />
                </label>
              ))}
              <label className="block text-xs font-semibold text-slate-700">
                {hi ? "प्लान" : "Plan"}
                <select
                  value={form.plan}
                  onChange={set("plan")}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                >
                  {PARTNER_PLANS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {(hi ? p.nameHi : p.nameEn) + ` · ₹${p.monthlyFeeInr.toLocaleString("en-IN")}`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                {hi ? "संदेश (वैकल्पिक)" : "Message (optional)"}
                <textarea
                  value={form.message}
                  onChange={set("message")}
                  maxLength={800}
                  rows={3}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
                />
              </label>
              {error && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 sm:col-span-2">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50 sm:col-span-2 sm:justify-self-start"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {hi ? "अनुरोध भेजें" : "Send request"}
              </button>
            </form>
          )}
        </section>

        <aside className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">{hi ? "डेमो पार्टनर (असली नहीं)" : "Demo partners (not real tie-ups)"}</h2>
          {!loaded ? (
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          ) : partners.length === 0 ? (
            <p className="text-xs text-slate-500">{hi ? "अभी कोई नहीं।" : "None yet."}</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {partners.map((p) => (
                <li key={p.facility_id} className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="font-semibold text-slate-900">{p.display_name} <span className="text-xs font-semibold text-amber-800">({hi ? "डेमो" : "demo"})</span></p>
                  <p className="text-slate-500">
                    {p.city ?? ""} {p.is_demo ? (hi ? "· डेमो पार्टनर" : "· demo partner") : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/find-care?tab=hospitals&partner=1" className="block text-xs font-bold text-brand-700 underline">
            {hi ? "Find care पर देखें" : "See them on Find care"}
          </Link>
          <Link href="/portal" className="block text-xs font-bold text-brand-700 underline">
            {hi ? "पहले से पार्टनर? पोर्टल खोलें" : "Already a partner? Open the portal"}
          </Link>
        </aside>
      </div>
    </div>
  );
}
