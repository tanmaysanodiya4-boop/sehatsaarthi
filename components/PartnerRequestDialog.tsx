"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Crown, Loader2, ShieldCheck, X } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { refreshPremium, usePremium } from "@/lib/usePremium";
import { consentText, consentTextHi, offerText, type PremiumOffer, type RatingSummary } from "@/lib/business";

export interface PartnerHospital {
  facility_id: string;
  display_name: string;
  city: string | null;
  plan: string;
  accepts_online_consults: boolean;
  is_demo: boolean;
  trusted: boolean;
  offer: PremiumOffer | null;
  /** Share of the first fee for a follow-up. Null when this hospital gives none. */
  followupPct: number | null;
}

/** Active partner hospitals and patient ratings (public list). Empty when the DB is offline. */
export function usePartners() {
  const [partners, setPartners] = useState<PartnerHospital[]>([]);
  const [ratings, setRatings] = useState<Record<string, RatingSummary>>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/business/partners")
      .then((r) => r.json())
      .then((d: { partners?: PartnerHospital[]; ratings?: Record<string, RatingSummary> }) => {
        if (!alive) return;
        setPartners(d.partners ?? []);
        setRatings(d.ratings ?? {});
      })
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);
  return useMemo(() => {
    const byId = new Map(partners.map((p) => [p.facility_id, p]));
    return { partners, ratings, loaded, byId, partnerIds: new Set(byId.keys()), trustedIds: new Set(partners.filter((p) => p.trusted).map((p) => p.facility_id)) };
  }, [partners, ratings, loaded]);
}

interface Props {
  hospital: { id: string; name: string };
  kind: "appointment" | "online_consult";
  department?: string;
  treatmentId?: string;
  onClose: () => void;
}

interface Result {
  hospitalName: string;
  kind: string;
  consult: { tier: string; minutes: number; waitEn: string; waitHi: string } | null;
  premiumUsed?: boolean;
  offer?: PremiumOffer | null;
  queuePosition: number | null;
}

/**
 * Request form for a PARTNER hospital. Nothing is shared until the patient ticks consent;
 * the exact consent sentence shown here is stored with the request.
 */
export function PartnerRequestDialog({ hospital, kind, department, treatmentId, onClose }: Props) {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Result | null>(null);
  const offer = usePartners().byId.get(hospital.id)?.offer ?? null;
  const { state: plan, isPremium } = usePremium();
  const premium = Boolean(plan?.active);
  // Read again: the plan may have ended since the page opened.
  useEffect(() => {
    refreshPremium();
  }, []);
  // The consent sentence changes with the plan, so a tick given before must be given again.
  useEffect(() => setConsent(false), [premium]);
  const firstRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const today = new Date().toISOString().slice(0, 10);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!consent) {
      setError(hi ? "कृपया सहमति वाला बॉक्स चुनें।" : "Please tick the consent box first.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/business/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facilityId: hospital.id,
          kind,
          name,
          phone,
          preferredDate: date,
          department,
          treatmentId,
          reason,
          consent: true,
          sharePremium: premium,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setDone(data as Result);
      if (kind === "online_consult") refreshPremium();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  const title =
    kind === "online_consult"
      ? hi
        ? "डॉक्टर से ऑनलाइन बात करें"
        : "Talk to a doctor online"
      : hi
        ? "अपॉइंटमेंट का अनुरोध"
        : "Request an appointment";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-2 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">{title}</h2>
            <p className="mt-0.5 text-xs text-slate-600">{hospital.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={hi ? "बंद करें" : "Close"}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="space-y-3 px-5 py-5 text-sm text-slate-700">
            <p className="flex items-center gap-2 font-bold text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              {hi ? "अनुरोध भेज दिया गया" : "Request sent"}
            </p>
            <p>
              {hi
                ? `${done.hospitalName} को आपका नाम, फ़ोन और अनुरोध मिल गया है। वे सीधे आपसे संपर्क करेंगे।`
                : `${done.hospitalName} now has your name, phone and request. They will contact you directly.`}
            </p>
            {done.offer && (
              <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">
                <Crown className="h-4 w-4 shrink-0" aria-hidden />
                {hi ? `आपकी Premium छूट: ${offerText(done.offer, true)}। अस्पताल को पता है।` : `Your Premium discount: ${offerText(done.offer, false)}. The hospital can see it.`}
              </p>
            )}
            {done.consult && (
              <div
                className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                  done.consult.tier === "premium" ? "bg-brand-50 text-brand-700" : "bg-amber-50 text-amber-900"
                }`}
              >
                {hi ? done.consult.waitHi : done.consult.waitEn}
                {done.queuePosition ? ` · ${hi ? "कतार में स्थान" : "Queue position"} ${done.queuePosition}` : ""}
                {done.premiumUsed && (hi ? " · इस महीने की तुरंत कॉल इस्तेमाल हो चुकी हैं।" : " · You have used this month's instant calls.")}
                {done.consult.tier === "free" && !done.premiumUsed && (
                  <>
                    {" · "}
                    <Link href="/premium" className="underline">
                      {hi ? "तुरंत कॉल के लिए Premium" : "Get Premium for an instant call"}
                    </Link>
                  </>
                )}
              </div>
            )}
            <p className="text-2xs text-slate-500">
              {hi
                ? "डेमो: अस्पताल अभी असली पार्टनर नहीं हैं, इसलिए असली कॉल नहीं आएगी।"
                : "Demo: these hospitals are not real partners yet, so no real call will come."}
            </p>
            <div className="flex gap-2">
              <Link
                href="/appointments"
                className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
              >
                {hi ? "मेरे अनुरोध देखें" : "See my requests"}
              </Link>
              <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">
                {hi ? "बंद करें" : "Close"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3 px-5 py-4">
            <label className="block text-xs font-semibold text-slate-700">
              {hi ? "नाम" : "Your name"}
              <input
                ref={firstRef}
                required
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 80))}
                autoComplete="name"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              {hi ? "मोबाइल नंबर" : "Mobile number"}
              <input
                required
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value.slice(0, 16))}
                autoComplete="tel"
                placeholder="98XXXXXXXX"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
              />
            </label>
            {kind === "appointment" && (
              <label className="block text-xs font-semibold text-slate-700">
                {hi ? "पसंदीदा तारीख (वैकल्पिक)" : "Preferred date (optional)"}
                <input
                  type="date"
                  min={today}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
                />
              </label>
            )}
            <label className="block text-xs font-semibold text-slate-700">
              {hi ? "किस बारे में? (वैकल्पिक)" : "What is it about? (optional)"}
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value.slice(0, 400))}
                rows={2}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
              />
            </label>

            {premium ? (
              <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-900">
                <Crown className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>
                  {offer && (hi ? `आपकी Premium छूट: ${offerText(offer, true)}। ` : `Your Premium discount: ${offerText(offer, false)}. `)}
                  {hi ? "आपका अनुरोध सूची में ऊपर जाएगा।" : "Your request goes to the top of their list."}
                </span>
              </p>
            ) : offer && !isPremium && (
              <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900">
                {hi ? `Premium सदस्यों को यहाँ ${offerText(offer, true)} मिलती है। ` : `Premium members get ${offerText(offer, false)} here. `}
                <Link href="/premium" className="font-bold underline">{hi ? "Premium देखें" : "See Premium"}</Link>
              </p>
            )}

            <label className="flex items-start gap-2 rounded-xl border border-brand-200 bg-brand-50/60 p-3 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand-700"
              />
              <span>
                <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-brand-700" aria-hidden />
                {hi ? consentTextHi(hospital.name, premium) : consentText(hospital.name, premium)}
              </span>
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
                {/sign in/i.test(error) && (
                  <>
                    {" "}
                    <Link href="/login" className="underline">
                      {hi ? "साइन इन" : "Sign in"}
                    </Link>
                  </>
                )}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !consent}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {kind === "online_consult"
                ? hi
                  ? "डॉक्टर से जुड़ें"
                  : "Connect me to a doctor"
                : hi
                  ? "अनुरोध भेजें"
                  : "Send request"}
            </button>
            <p className="text-center text-2xs text-slate-500">
              {hi ? "बिना सहमति के कुछ भी साझा नहीं होता।" : "Nothing is shared unless you tick the box."}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
