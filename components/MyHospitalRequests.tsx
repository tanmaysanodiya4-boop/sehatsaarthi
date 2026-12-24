"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Handshake, ShieldCheck, Video } from "lucide-react";
import { RateVisit } from "@/components/RateVisit";
import { OfferTag } from "@/components/TrustedPartner";
import { readOffer } from "@/lib/business";
import { useLang } from "@/lib/i18n";

interface MyLead {
  id: string;
  kind: "appointment" | "online_consult";
  status: string;
  preferred_date: string | null;
  consult_tier: string | null;
  consult_minutes: number | null;
  consent_text: string;
  created_at: string;
  hospital_name: string;
  discount_pct: string | null;
  discount_on: string | null;
  can_rate: boolean;
  my_rating: { stars: number; comment: string | null } | null;
}

const STATUS: Record<string, [string, string]> = {
  new: ["Sent", "भेजा गया"],
  contacted: ["Hospital called", "अस्पताल ने कॉल की"],
  booked: ["Booked", "बुक"],
  completed: ["Visited", "मिल लिए"],
  closed: ["Closed", "बंद"],
};

/** Signed-in patient's requests to partner hospitals, with exactly what they agreed to share. */
export function MyHospitalRequests() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [leads, setLeads] = useState<MyLead[]>([]);
  const load = useCallback(() => {
    fetch("/api/business/leads", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { leads?: MyLead[] }) => setLeads(d.leads ?? []))
      .catch(() => {});
  }, []);
  useEffect(load, [load]);
  // Two visits to one hospital share one rating, so ask only on the newest.
  const askOn = new Set<string>();
  const seen = new Set<string>();
  for (const l of leads) {
    if (!l.can_rate || seen.has(l.hospital_name)) continue;
    seen.add(l.hospital_name);
    askOn.add(l.id);
  }

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Handshake className="h-4 w-4 text-brand-700" />
          {hi ? "पार्टनर अस्पतालों को भेजे अनुरोध" : "Requests sent to partner hospitals"}
        </h2>
        <div className="flex gap-3 text-xs font-bold">
          <Link href="/find-care?tab=hospitals&partner=1" className="text-brand-700 underline">
            {hi ? "अपॉइंटमेंट माँगें" : "Request an appointment"}
          </Link>
          <Link href="/premium" className="text-brand-700 underline">
            {hi ? "डॉक्टर से ऑनलाइन बात" : "Talk to a doctor online"}
          </Link>
        </div>
      </div>
      {leads.length === 0 ? (
        <p className="text-xs text-slate-500">
          {hi
            ? "अभी कोई अनुरोध नहीं। अपॉइंटमेंट सिर्फ़ पार्टनर अस्पतालों में ऐप से माँगे जा सकते हैं।"
            : "No requests yet. In-app appointment requests go only to partner hospitals."}
        </p>
      ) : (
        <ul className="space-y-2">
          {leads.map((l) => (
            <li key={l.id} className="rounded-xl border border-slate-200 p-3 text-xs">
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
                {l.hospital_name}
                {l.kind === "online_consult" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                    <Video className="h-3 w-3" />
                    {hi ? "ऑनलाइन" : "Online"} · {l.consult_minutes} min{l.consult_tier === "premium" ? " · Premium" : ""}
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    {hi ? "अपॉइंटमेंट" : "Appointment"}
                    {l.preferred_date ? ` · ${l.preferred_date}` : ""}
                  </span>
                )}
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">{STATUS[l.status]?.[hi ? 1 : 0] ?? l.status}</span>
                {readOffer(l.discount_pct, l.discount_on) && <OfferTag offer={readOffer(l.discount_pct, l.discount_on)!} hi={hi} />}
              </p>
              <p className="mt-1 flex items-start gap-1 text-[11px] text-slate-500">
                <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
                {hi ? "आपकी सहमति: " : "You agreed: "}“{l.consent_text}”
              </p>
              {askOn.has(l.id) && <RateVisit leadId={l.id} hospital={l.hospital_name} mine={l.my_rating} hi={hi} onSaved={load} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
