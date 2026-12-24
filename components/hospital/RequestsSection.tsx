"use client";

import React, { useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import { activePlan } from "@/lib/business";
import { Register } from "./Register";
import type { SectionProps } from "./types";
import { input, panel } from "./ui";
import { allVisits, isWaiting, sortVisits, type Visit } from "./visits";

const FILTERS = [
  { id: "waiting", en: "To call", hi: "कॉल करना है", keep: isWaiting },
  { id: "booked", en: "Booked", hi: "बुक", keep: (v: Visit) => v.status === "booked" },
  { id: "followups", en: "Follow-ups", hi: "फ़ॉलो-अप", keep: (v: Visit) => Boolean(v.followup_of) && v.status !== "closed" },
  { id: "done", en: "Done", hi: "हो गए", keep: (v: Visit) => v.status === "completed" || v.status === "closed" },
] as const;

export function RequestsSection(p: SectionProps) {
  const { portal, biz, hi, go, mode } = p;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("waiting");
  const [find, setFind] = useState("");
  const visits = allVisits(portal, biz);
  const word = find.trim().toLowerCase();
  // A search looks through everyone, so a patient at the desk is found whatever their status.
  const shown = word
    ? visits.filter((v) => `${v.patient_name} ${v.patient_phone} ${v.department ?? ""}`.toLowerCase().includes(word))
    : visits.filter(FILTERS.find((f) => f.id === filter)!.keep);

  return (
    <div className="space-y-5">
      {!activePlan(biz.partner) && mode === "hospital" && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-night p-6 text-white">
          <div className="max-w-lg">
            <p className="text-lg font-bold">{hi ? "ऐप से अनुरोध अभी बंद हैं" : "Requests from the app are off"}</p>
            <p className="mt-1 text-sm text-white/80">
              {hi
                ? "मरीज़ आपका फ़ोन नंबर देख सकते हैं, पर ऐप से अपॉइंटमेंट नहीं माँग सकते। पार्टनर प्लान से यह चालू होता है।"
                : "Patients can see your phone number, but cannot ask for a visit in the app. A Partner plan turns this on."}
            </p>
          </div>
          <button type="button" onClick={() => go("plan")} className="min-h-[44px] rounded-lg bg-white px-5 text-sm font-extrabold text-brand-900">
            {hi ? "प्लान देखें" : "See plans"}
          </button>
        </section>
      )}
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 sm:px-5">
          <div role="group" aria-label={hi ? "सूची चुनें" : "Choose list"} className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1">
            {FILTERS.map((f) => {
              const on = !word && filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setFilter(f.id);
                    setFind("");
                  }}
                  className={`min-h-[44px] shrink-0 rounded-lg px-3 text-sm font-bold ${on ? "bg-brand-700 text-white" : "text-slate-700 hover:bg-slate-100"}`}
                >
                  {hi ? f.hi : f.en} <span className="tabular-nums opacity-80">{visits.filter(f.keep).length}</span>
                </button>
              );
            })}
          </div>
          <label className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
            <input type="search" value={find} onChange={(e) => setFind(e.target.value)} aria-label={hi ? "मरीज़ खोजें" : "Find a patient"} placeholder={hi ? "नाम या फ़ोन से खोजें" : "Find by name or phone"} className={`${input} pl-9`} />
          </label>
        </div>
        <Register
          key={word ? "find" : filter}
          p={p}
          visits={word ? shown : sortVisits(shown, filter === "followups" ? "booked" : filter)}
          empty={word ? (hi ? "इस नाम या नंबर का कोई मरीज़ नहीं।" : "No patient with this name or number.") : filter === "waiting" ? (hi ? "कोई इंतज़ार नहीं कर रहा।" : "No one is waiting for a call.") : hi ? "अभी खाली है।" : "Nothing here yet."}
        />
        <p className="flex items-start gap-1.5 border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
          <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-brand-700" aria-hidden />
          {mode === "admin"
            ? hi ? "मरीज़ ने नंबर सिर्फ़ अस्पताल को दिया है, इसलिए एडमिन को पूरा नहीं दिखता।" : "Patients shared their number with the hospital only, so admins see it hidden."
            : hi ? "मरीज़ की जानकारी सिर्फ़ उसी अनुरोध के लिए इस्तेमाल करें।" : "Use a patient's details only for the visit they asked for."}
        </p>
      </section>
    </div>
  );
}
