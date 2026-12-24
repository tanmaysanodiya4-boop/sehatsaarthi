"use client";

import React, { useState } from "react";
import { Crown, PhoneCall, ShieldCheck, Video, Zap } from "lucide-react";
import { activePlan, offerText, readOffer, type LeadStatus } from "@/lib/business";
import type { Lead, SectionProps } from "./types";
import { agoText, canCall, card, dateText, primaryBtn, quietBtn } from "./ui";

type Filter = "open" | "booked" | "done";
const GROUP: Record<LeadStatus, Filter> = { new: "open", contacted: "open", booked: "booked", completed: "done", closed: "done" };
const LABEL: Record<LeadStatus, { en: string; hi: string; style: string }> = {
  new: { en: "New", hi: "नया", style: "bg-amber-50 text-amber-900 ring-amber-200" },
  contacted: { en: "Called", hi: "कॉल हो गई", style: "bg-slate-100 text-slate-700 ring-slate-200" },
  booked: { en: "Booked", hi: "बुक", style: "bg-emerald-50 text-emerald-900 ring-emerald-200" },
  completed: { en: "Visited", hi: "आ गए", style: "bg-emerald-50 text-emerald-900 ring-emerald-200" },
  closed: { en: "Closed", hi: "बंद", style: "bg-slate-100 text-slate-700 ring-slate-200" },
};
/** The next step for a request; the first one is the main button. */
const NEXT: Record<LeadStatus, Array<{ to: LeadStatus; en: string; hi: string }>> = {
  new: [{ to: "booked", en: "Booked", hi: "बुक किया" }, { to: "contacted", en: "Called, not fixed yet", hi: "कॉल की, तय नहीं हुआ" }, { to: "closed", en: "Close", hi: "बंद करें" }],
  contacted: [{ to: "booked", en: "Booked", hi: "बुक किया" }, { to: "closed", en: "Close", hi: "बंद करें" }],
  booked: [{ to: "completed", en: "Patient came", hi: "मरीज़ आ गए" }, { to: "closed", en: "Did not come", hi: "नहीं आए" }],
  completed: [],
  closed: [{ to: "contacted", en: "Open again", hi: "फिर खोलें" }],
};

function LeadCard({ lead, p }: { lead: Lead; p: SectionProps }) {
  const { hi, mode, busy, saveBusiness } = p;
  const label = LABEL[lead.status];
  const offer = readOffer(lead.discount_pct, lead.discount_on);
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-base font-bold text-slate-900">{lead.patient_name}</p>
          <p className="text-sm text-slate-600">
            {[
              lead.kind === "online_consult"
                ? `${hi ? "ऑनलाइन कॉल" : "Online call"}${lead.consult_minutes ? `, ${lead.consult_minutes} min` : ""}`
                : hi ? "अपॉइंटमेंट" : "Appointment",
              lead.department,
              lead.preferred_date && `${hi ? "तारीख" : "for"} ${dateText(lead.preferred_date, hi)}`,
            ].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {lead.consult_tier === "premium" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-200">
              {lead.kind === "online_consult" ? <Zap className="h-3.5 w-3.5" /> : <Crown className="h-3.5 w-3.5" />} {lead.kind === "online_consult" ? (hi ? "तुरंत कॉल करें" : "Call now") : "Premium"}
            </span>
          )}
          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${label.style}`}>{hi ? label.hi : label.en}</span>
        </div>
      </div>
      {lead.reason && <p className="mt-2 text-sm text-slate-800">“{lead.reason}”</p>}
      {offer && (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">
          {hi ? `इस मरीज़ को दें: ${offerText(offer, true)}` : `Give this patient ${offerText(offer, false)}`}
        </p>
      )}
      <p className="mt-1 text-xs text-slate-500">
        {hi ? "माँगा" : "Asked"} {agoText(lead.created_at, hi)} · {hi ? "मरीज़ ने सहमति दी" : "patient gave consent"}
      </p>
      {mode === "hospital" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {GROUP[lead.status] !== "done" && !canCall(lead.patient_phone) && (
            <span className="inline-flex min-h-[44px] items-center gap-2 pr-2 text-sm font-bold tabular-nums text-slate-700">
              <PhoneCall className="h-4 w-4 text-brand-700" /> {lead.patient_phone}
            </span>
          )}
          {GROUP[lead.status] !== "done" && canCall(lead.patient_phone) && (
            <a href={`tel:${lead.patient_phone}`} className={primaryBtn}>
              {lead.kind === "online_consult" ? <Video className="h-4 w-4" /> : <PhoneCall className="h-4 w-4" />} {lead.patient_phone}
            </a>
          )}
          {NEXT[lead.status].map((n) => (
            <button
              key={n.to}
              type="button"
              disabled={busy}
              className={quietBtn}
              onClick={() => saveBusiness("PATCH", { leadId: lead.id, status: n.to }, hi ? "सेव हो गया।" : "Saved.")}
            >
              {hi ? n.hi : n.en}
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-sm font-semibold tabular-nums text-slate-600">{lead.patient_phone}</p>
      )}
    </li>
  );
}

export function RequestsSection(p: SectionProps) {
  const { portal, biz, hi, go, mode, busy, savePortal } = p;
  const [filter, setFilter] = useState<Filter>("open");
  const plan = activePlan(biz.partner);
  const count = (f: Filter) => biz.leads.filter((l) => GROUP[l.status] === f).length;
  const shown = biz.leads.filter((l) => GROUP[l.status] === filter);

  return (
    <div className="space-y-5">
      {!plan && mode === "hospital" && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-night p-6 text-white">
          <div className="max-w-lg">
            <p className="text-lg font-bold">{hi ? "ऐप से अनुरोध अभी बंद हैं" : "Requests from the app are off"}</p>
            <p className="mt-1 text-sm text-white/80">
              {hi
                ? "मरीज़ आपका फ़ोन नंबर देख सकते हैं, पर ऐप से अपॉइंटमेंट नहीं माँग सकते। पार्टनर प्लान से यह चालू होता है।"
                : "Patients can see your phone number, but cannot ask for a visit in the app. A Partner plan turns this on."}
            </p>
          </div>
          <button type="button" onClick={() => go("plan")} className="min-h-[44px] rounded-xl bg-white px-5 text-sm font-extrabold text-brand-900">
            {hi ? "प्लान देखें" : "See plans"}
          </button>
        </section>
      )}
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{hi ? "मरीज़ों के अनुरोध" : "Patient requests"}</h2>
          <div role="group" aria-label={hi ? "सूची चुनें" : "Choose list"} className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {([["open", "To do", "करना है"], ["booked", "Booked", "बुक"], ["done", "Done", "हो गए"]] as const).map(([id, en, h]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`min-h-[40px] rounded-lg px-3 text-sm font-bold ${filter === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
              >
                {hi ? h : en} ({count(id)})
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-brand-700" />
          {mode === "admin"
            ? hi ? "मरीज़ ने नंबर सिर्फ़ अस्पताल को दिया है, इसलिए एडमिन को पूरा नहीं दिखता।" : "Patients shared their number with the hospital only, so admins see it hidden."
            : hi ? "हर मरीज़ ने यह जानकारी देने की सहमति दी है। इसे सिर्फ़ इसी अनुरोध के लिए इस्तेमाल करें।" : "Every patient agreed to share this with you. Use it only for this request."}
        </p>
        {shown.length === 0 ? (
          <p className="mt-5 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
            {filter === "open" ? (hi ? "कोई नया अनुरोध नहीं।" : "No one is waiting.") : hi ? "अभी खाली है।" : "Nothing here yet."}
          </p>
        ) : (
          <ul className="mt-5 divide-y divide-slate-100">
            {shown.map((l) => <LeadCard key={l.id} lead={l} p={p} />)}
          </ul>
        )}
      </section>

      {portal.appointments.length > 0 && (
        <section className={card}>
          <h2 className="text-lg font-bold text-slate-900">{hi ? "प्लान वाले पेज से आए अनुरोध" : "Requests from saved plans"}</h2>
          <ul className="mt-3 divide-y divide-slate-100">
            {portal.appointments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="text-sm">
                  <p className="font-bold text-slate-900">{a.patient_name}</p>
                  <p className="text-slate-600">{[a.specialty, a.preferred_time, a.phone].filter(Boolean).join(" · ")}</p>
                </div>
                {a.status === "pending" && mode === "hospital" ? (
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} className={primaryBtn} onClick={() => savePortal({ action: "update_appointment", appointmentId: a.id, status: "confirmed" }, hi ? "पक्का हो गया।" : "Confirmed.")}>
                      {hi ? "पक्का करें" : "Confirm"}
                    </button>
                    <button type="button" disabled={busy} className={quietBtn} onClick={() => savePortal({ action: "update_appointment", appointmentId: a.id, status: "declined" }, hi ? "मना कर दिया।" : "Declined.")}>
                      {hi ? "मना करें" : "Decline"}
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold capitalize text-slate-700">{a.status}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
