"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpToLine, BadgePercent, Check, Clock, Crown, Loader2, Repeat, Stethoscope, Users, Video, X, Zap } from "lucide-react";
import { PhoneFold } from "@/components/PhoneFold";
import { useLang } from "@/lib/i18n";
import { offerText, FREE_CONSULT_MINUTES, PREMIUM_CONSULT_MINUTES, PREMIUM_CONSULTS_PER_MONTH, PREMIUM_PRICE_INR } from "@/lib/business";
import { FOLLOWUP_DAYS, FOLLOWUP_MAX_PCT, followupFee, followupText } from "@/lib/followup";
import { PartnerRequestDialog, usePartners } from "@/components/PartnerRequestDialog";

interface PremiumState {
  signedIn: boolean;
  role?: string;
  active: boolean;
  expiresAt: string | null;
}

export default function PremiumPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const { partners, loaded } = usePartners();
  const offers = partners.filter((p) => p.offer || p.followupPct !== null).sort((a, b) => (b.offer?.pct ?? 0) - (a.offer?.pct ?? 0));
  const consultPartners = partners.filter((p) => p.accepts_online_consults);
  const [state, setState] = useState<PremiumState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const [consultFor, setConsultFor] = useState<{ id: string; name: string } | null>(null);
  const [visitTo, setVisitTo] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/business/premium").then((x) => x.json()).catch(() => null);
    setState(r ?? { signedIn: false, active: false, expiresAt: null });
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!pick && consultPartners[0]) setPick(consultPartners[0].facility_id);
  }, [consultPartners, pick]);

  const change = async (method: "POST" | "DELETE") => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/business/premium", { method });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      setMsg(
        method === "POST"
          ? hi
            ? "Premium (डेमो) 30 दिन के लिए चालू हो गया। कोई पैसा नहीं लिया गया।"
            : "Premium (demo) is on for 30 days. No money was charged."
          : hi
            ? "Premium बंद कर दिया गया।"
            : "Premium cancelled."
      );
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const rows: Array<[string, string, string]> = hi
    ? [
        ["ऑनलाइन डॉक्टर से बात", `कतार में, ${FREE_CONSULT_MINUTES} मिनट`, `महीने में ${PREMIUM_CONSULTS_PER_MONTH} तुरंत कॉल, ${PREMIUM_CONSULT_MINUTES} मिनट`],
        ["इलाज के बाद डॉक्टर को दोबारा दिखाना", "पूरी फ़ीस", `ज़्यादा से ज़्यादा ${FOLLOWUP_MAX_PCT}% फ़ीस, ${FOLLOWUP_DAYS} दिन तक`],
        ["पार्टनर अस्पतालों में छूट", "नहीं", "हाँ, जितनी अस्पताल तय करे"],
        ["पार्टनर अस्पताल में अपॉइंटमेंट अनुरोध", "हाँ", "हाँ, सूची में ऊपर"],
        ["परिवार के लिए", "हाँ", "हाँ, वही कॉल और छूट"],
        ["Health Check, Asli Kharcha, बिल जाँच", "हाँ", "हाँ"],
        ["आपातकालीन मदद (108/112)", "हमेशा मुफ़्त", "हमेशा मुफ़्त"],
      ]
    : [
        ["Talk to a doctor online", `Queued, ${FREE_CONSULT_MINUTES} min call`, `${PREMIUM_CONSULTS_PER_MONTH} instant calls a month, ${PREMIUM_CONSULT_MINUTES} min`],
        ["Show the same doctor again after treatment", "Full fee", `${FOLLOWUP_MAX_PCT}% of the fee or less, for ${FOLLOWUP_DAYS} days`],
        ["Discount at partner hospitals", "No", "Yes, set by each hospital"],
        ["Appointment requests at partner hospitals", "Yes", "Yes, at the top of their list"],
        ["For your family", "Yes", "Yes, same calls and discounts"],
        ["Health Check, Asli Kharcha, bill check", "Yes", "Yes"],
        ["Emergency help (108/112)", "Always free", "Always free"],
      ];

  const active = Boolean(state?.active);
  const isAdmin = state?.role === "admin";

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-2xs font-bold text-amber-900 ring-1 ring-amber-200">
          {hi ? "डेमो प्लान: कोई भुगतान नहीं लिया जाता" : "Demo plan: no payment is taken"}
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
          <Crown className="h-7 w-7 text-amber-500" aria-hidden />
          SehatSaarthi Premium
        </h1>
        <p className="max-w-2xl text-sm text-slate-600">
          {hi
            ? `हर महीने ${PREMIUM_CONSULTS_PER_MONTH} तुरंत डॉक्टर कॉल, और पार्टनर अस्पतालों में छूट जो सिर्फ़ यहीं मिलती है। मुफ़्त में भी डॉक्टर से बात होती है, बस कतार में और कम समय के लिए।`
            : `${PREMIUM_CONSULTS_PER_MONTH} instant doctor calls every month, and discounts at partner hospitals that you get only here. Free users can talk to a doctor too, just in a queue and for a shorter call.`}
        </p>
      </header>

      {/* Plans */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">{hi ? "मुफ़्त" : "Free"}</h2>
          <p className="text-2xl font-extrabold text-slate-900">₹0</p>
          <ul className="space-y-1.5 text-sm text-slate-700">
            <li className="flex gap-2"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />{hi ? `डॉक्टर से ${FREE_CONSULT_MINUTES} मिनट की कॉल, कतार में` : `${FREE_CONSULT_MINUTES}-minute doctor call, in a queue`}</li>
            <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{hi ? "सारे टूल मुफ़्त" : "All tools free"}</li>
          </ul>
          {!active && state?.signedIn && (
            <p className="text-xs font-semibold text-slate-500">{hi ? "आपका मौजूदा प्लान" : "Your current plan"}</p>
          )}
        </section>

        <section className="space-y-3 rounded-2xl border-2 border-brand-700 bg-white p-5 shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Premium</h2>
            {active && (
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-2xs font-bold text-brand-700 ring-1 ring-brand-200">
                {hi ? "चालू" : "Active"}
              </span>
            )}
          </div>
          {isAdmin ? (
            <p className="text-lg font-extrabold text-brand-700">{hi ? "आपके एडमिन खाते में शामिल" : "Included with your admin account"}</p>
          ) : (
            <p className="text-2xl font-extrabold text-brand-700">
              ₹{PREMIUM_PRICE_INR}
              <span className="text-sm font-semibold text-slate-500"> / {hi ? "महीना (डेमो)" : "month (demo)"}</span>
            </p>
          )}
          <ul className="space-y-1.5 text-sm text-slate-700">
            <li className="flex gap-2"><Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />{hi ? `महीने में ${PREMIUM_CONSULTS_PER_MONTH} बार तुरंत डॉक्टर से ऑनलाइन बात` : `${PREMIUM_CONSULTS_PER_MONTH} instant online doctor calls every month`}</li>
            <li className="flex gap-2"><Video className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />{hi ? `${PREMIUM_CONSULT_MINUTES} मिनट तक की कॉल` : `Calls up to ${PREMIUM_CONSULT_MINUTES} minutes`}</li>
            <li className="flex gap-2"><Repeat className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />{hi ? `${FOLLOWUP_DAYS} दिन के अंदर उसी डॉक्टर को दोबारा दिखाएँ, ${FOLLOWUP_MAX_PCT}% या उससे कम फ़ीस में` : `See the same doctor again within ${FOLLOWUP_DAYS} days for ${FOLLOWUP_MAX_PCT}% of the fee or less`}</li>
            <li className="flex gap-2"><BadgePercent className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />{hi ? "पार्टनर अस्पतालों में सिर्फ़ Premium वाली छूट" : "Premium-only discounts at partner hospitals"}</li>
            <li className="flex gap-2"><ArrowUpToLine className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />{hi ? "अपॉइंटमेंट का अनुरोध अस्पताल की सूची में ऊपर" : "Your visit request goes to the top of the hospital's list"}</li>
            <li className="flex gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />{hi ? "पूरे परिवार के लिए एक ही प्लान" : "One plan for your whole family"}</li>
            <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{hi ? "मुफ़्त प्लान की सभी सुविधाएँ" : "Everything in Free"}</li>
          </ul>

          {state === null ? (
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          ) : !state.signedIn ? (
            <Link
              href="/login?next=/premium"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-brand-700 px-4 text-sm font-bold text-white hover:bg-brand-800"
            >
              {hi ? "Premium के लिए साइन इन करें" : "Sign in to start Premium"}
            </Link>
          ) : isAdmin ? null : active ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-600">
                {hi ? "समाप्ति" : "Valid until"}: {state.expiresAt ? new Date(state.expiresAt).toLocaleDateString(hi ? "hi-IN" : "en-IN") : "-"}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => change("DELETE")}
                className="text-xs font-semibold text-slate-500 underline hover:text-slate-800"
              >
                {hi ? "Premium बंद करें" : "Cancel Premium"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => change("POST")}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {hi ? "30 दिन का डेमो शुरू करें (मुफ़्त)" : "Start 30-day demo (free)"}
            </button>
          )}
        </section>
      </div>

      {msg && (
        <p role="status" className="rounded-xl bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700">
          {msg}
        </p>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Repeat className="h-5 w-5 text-brand-700" aria-hidden /> {hi ? "फ़ॉलो-अप कैसे चलता है" : "How a follow-up works"}
        </h2>
        <ol className="mt-4 grid gap-4 text-sm text-slate-700 md:grid-cols-3">
          {(hi
            ? [
                ["पहली बार दिखाएँ", "उदाहरण: डॉक्टर की फ़ीस ₹500"],
                ["दवा लें, नई रिपोर्ट कराएँ", `${FOLLOWUP_DAYS} दिन के अंदर दोनों रिपोर्ट स्कैन करें`],
                [`₹${followupFee(500, FOLLOWUP_MAX_PCT)} में दोबारा दिखाएँ`, "डॉक्टर को दिखेगा कि क्या बदला। नया इलाज या जाँच अलग से।"],
              ]
            : [
                ["See the doctor once", "Example: the doctor's fee is ₹500"],
                ["Take the medicine, test again", `Scan both reports within ${FOLLOWUP_DAYS} days`],
                [`Show them again for ₹${followupFee(500, FOLLOWUP_MAX_PCT)}`, "The doctor sees what changed. New treatment or tests cost extra."],
              ]
          ).map(([title, line], i) => (
            <li key={title} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">{i + 1}</span>
              <span><strong className="block text-slate-900">{title}</strong>{line}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Discounts, set by the hospitals themselves */}
      {loaded && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <BadgePercent className="h-5 w-5 text-brand-700" />
            {hi ? "Premium सदस्यों को यहाँ फ़ायदा" : "Hospitals with Premium benefits"}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {hi ? "हर अस्पताल अपनी छूट खुद तय करता है। हमारी साइट से अपॉइंटमेंट माँगने पर ही मिलती है।" : "Each hospital sets its own. You get it only when you ask for the visit through our site."}
          </p>
          {offers.length === 0 ? (
            <p className="mt-3 text-sm font-semibold text-slate-700">{hi ? "अभी कोई अस्पताल छूट या फ़ॉलो-अप नहीं दे रहा।" : "No hospital is giving a discount or follow-up right now."}</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {offers.map((p) => (
                <li key={p.facility_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="text-sm">
                    <span className="block font-bold text-slate-900">{p.display_name}{p.is_demo ? (hi ? " (डेमो)" : " (demo)") : ""}</span>
                    <span className="font-semibold text-amber-900">{[p.offer && offerText(p.offer, hi), p.followupPct !== null && followupText(p.followupPct, hi)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setVisitTo({ id: p.facility_id, name: p.display_name })}
                    className="min-h-[44px] rounded-xl border border-brand-700 px-4 text-sm font-bold text-brand-700 hover:bg-brand-50"
                  >
                    {hi ? "अपॉइंटमेंट माँगें" : "Request appointment"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Talk to a doctor */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Stethoscope className="h-5 w-5 text-brand-700" />
          {hi ? "अभी डॉक्टर से बात करें" : "Talk to a doctor now"}
        </h2>
        <p className="text-xs text-slate-600">
          {active
            ? hi
              ? `आप Premium पर हैं: महीने की ${PREMIUM_CONSULTS_PER_MONTH} कॉल तुरंत, लगभग 5 मिनट में। उसके बाद की कॉल कतार में।`
              : `You're on Premium: ${PREMIUM_CONSULTS_PER_MONTH} calls a month come in about 5 minutes. After that, calls join the queue.`
            : hi
              ? `मुफ़्त प्लान: आप कतार में होंगे और ${FREE_CONSULT_MINUTES} मिनट की कॉल मिलेगी।`
              : `Free plan: you join the queue and get a ${FREE_CONSULT_MINUTES}-minute call.`}
        </p>
        {!loaded ? (
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        ) : consultPartners.length === 0 ? (
          <p className="text-xs text-slate-500">
            {hi ? "अभी कोई पार्टनर अस्पताल ऑनलाइन परामर्श नहीं ले रहा।" : "No partner hospital is taking online consults right now."}
          </p>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              aria-label={hi ? "अस्पताल चुनें" : "Choose hospital"}
              className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-sm"
            >
              {consultPartners.map((p) => (
                <option key={p.facility_id} value={p.facility_id}>
                  {p.display_name} ({hi ? "डेमो" : "demo"})
                  {p.city ? ` · ${p.city}` : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!state?.signedIn}
              onClick={() => {
                const p = consultPartners.find((x) => x.facility_id === pick);
                if (p) setConsultFor({ id: p.facility_id, name: p.display_name });
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50"
            >
              <Video className="h-4 w-4" />
              {active ? (hi ? "तुरंत जुड़ें" : "Connect instantly") : hi ? "कतार में जुड़ें" : "Join the queue"}
            </button>
          </div>
        )}
        {state && !state.signedIn && (
          <p className="text-xs text-slate-500">
            <Link href="/login?next=/premium" className="font-semibold text-brand-700 underline">
              {hi ? "साइन इन" : "Sign in"}
            </Link>{" "}
            {hi ? "करें ताकि डॉक्टर आपको कॉल कर सकें।" : "so a doctor can call you back."}
          </p>
        )}
      </section>

      {/* Comparison */}
      <PhoneFold title={hi ? "मुफ़्त और Premium में फ़र्क" : "Free and Premium, side by side"} className="rounded-2xl border border-slate-200 bg-white px-5 py-3 sm:p-6">
        <div className="-mx-5 overflow-x-auto sm:mx-0">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">{hi ? "सुविधा" : "Feature"}</th>
              <th className="px-4 py-3">{hi ? "मुफ़्त" : "Free"}</th>
              <th className="px-4 py-3 text-brand-700">Premium</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([f, free, prem]) => (
              <tr key={f} className="border-t border-slate-100">
                <td className="px-4 py-3 font-semibold text-slate-800">{f}</td>
                <td className="px-4 py-3 text-slate-600">{free}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">{prem}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </PhoneFold>

      <p className="flex items-start gap-2 text-xs text-slate-500">
        <X className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        {hi
          ? "यह प्रोटोटाइप है: कोई भुगतान नहीं होता और पार्टनर अस्पताल डेमो हैं। आपातकाल में हमेशा 108/112 पर कॉल करें।"
          : "Prototype: no payment is taken and partner hospitals are demo partners. In an emergency, always call 108/112."}
      </p>

      {visitTo && <PartnerRequestDialog hospital={visitTo} kind="appointment" onClose={() => setVisitTo(null)} />}
      {consultFor && (
        <PartnerRequestDialog hospital={consultFor} kind="online_consult" onClose={() => setConsultFor(null)} />
      )}
    </div>
  );
}
