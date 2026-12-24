"use client";

import React, { useState } from "react";
import type { SectionProps } from "./types";
import { agoText, card, inr, input, primaryBtn, quietBtn } from "./ui";

const SERVICES: Record<string, { en: string; hi: string }> = {
  emergency_24x7: { en: "24-hour emergency", hi: "24 घंटे इमरजेंसी" },
  icu: { en: "ICU", hi: "ICU" },
  nicu: { en: "Newborn ICU", hi: "नवजात ICU" },
  ot: { en: "Operation theatre", hi: "ऑपरेशन थिएटर" },
  cath_lab: { en: "Heart cath lab", hi: "हार्ट कैथ लैब" },
  dialysis: { en: "Dialysis", hi: "डायलिसिस" },
  mri: { en: "MRI", hi: "MRI" },
  ct: { en: "CT scan", hi: "CT स्कैन" },
  xray: { en: "X-ray", hi: "एक्स-रे" },
  trauma: { en: "Accident care", hi: "दुर्घटना इलाज" },
  dental: { en: "Dental", hi: "दाँतों का इलाज" },
  eye_ot: { en: "Eye operations", hi: "आँख का ऑपरेशन" },
  lab: { en: "Lab tests", hi: "लैब जाँच" },
  pharmacy: { en: "Medical store", hi: "दवा दुकान" },
  blood_bank: { en: "Blood bank", hi: "ब्लड बैंक" },
  ambulance: { en: "Ambulance", hi: "एम्बुलेंस" },
  maternity: { en: "Delivery", hi: "डिलीवरी" },
};

/** Facts a hospital keeps correct about itself. Free on every plan. */
export function DetailsSection({ portal, hi, busy, mode, savePortal }: SectionProps) {
  const a = portal.availability;
  const locked = busy || mode === "sample";
  const [er, setEr] = useState(a?.er_status ?? "open");
  const [icu, setIcu] = useState(String(a?.icu_beds_free ?? ""));
  const [general, setGeneral] = useState(String(a?.general_beds_free ?? ""));
  const [phone, setPhone] = useState(portal.facility?.phone ?? "");
  const [website, setWebsite] = useState(portal.facility?.website ?? "");
  const [doctor, setDoctor] = useState({ name: "", specialty: "", fee: "" });

  const status = [
    ["open", "Open", "खुला", "bg-emerald-700"],
    ["busy", "Busy", "व्यस्त", "bg-amber-700"],
    ["diverted", "Closed", "बंद", "bg-red-700"],
  ] as const;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <section className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">{hi ? "इमरजेंसी और खाली बेड" : "Emergency and free beds"}</h2>
          <span className="text-xs font-semibold text-slate-500">
            {a ? `${hi ? "अपडेट" : "Updated"} ${agoText(a.updated_at, hi)}` : hi ? "अभी नहीं भरा" : "Not filled yet"}
          </span>
        </div>
        <div role="group" aria-label={hi ? "इमरजेंसी की स्थिति" : "Emergency status"} className="mt-4 grid grid-cols-3 gap-2">
          {status.map(([id, en, h, color]) => (
            <button
              key={id}
              type="button"
              disabled={locked}
              aria-pressed={er === id}
              onClick={() => setEr(id)}
              className={`min-h-[46px] rounded-xl text-sm font-bold ${er === id ? `${color} text-white` : "border border-slate-300 bg-white text-slate-700"}`}
            >
              {hi ? h : en}
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm font-semibold text-slate-700">
          <label className="space-y-1">
            <span>{hi ? "ICU बेड खाली" : "ICU beds free"}</span>
            <input type="number" min={0} disabled={locked} value={icu} onChange={(e) => setIcu(e.target.value)} className={input} />
          </label>
          <label className="space-y-1">
            <span>{hi ? "सामान्य बेड खाली" : "General beds free"}</span>
            <input type="number" min={0} disabled={locked} value={general} onChange={(e) => setGeneral(e.target.value)} className={input} />
          </label>
        </div>
        <button
          type="button"
          disabled={locked || icu === "" || general === ""}
          onClick={() => savePortal({ action: "update_availability", icuBedsFree: Number(icu), generalBedsFree: Number(general), erStatus: er }, hi ? "बेड अपडेट हो गए।" : "Beds updated.")}
          className={`${primaryBtn} mt-4 w-full`}
        >
          {hi ? "बेड सेव करें" : "Save beds"}
        </button>
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">{hi ? "फ़ोन और वेबसाइट" : "Phone and website"}</h2>
        <div className="mt-4 space-y-3 text-sm font-semibold text-slate-700">
          <label className="block space-y-1">
            <span>{hi ? "मरीज़ों के लिए फ़ोन" : "Phone for patients"}</span>
            <input type="tel" disabled={locked} value={phone} onChange={(e) => setPhone(e.target.value)} className={input} />
          </label>
          <label className="block space-y-1">
            <span>{hi ? "वेबसाइट" : "Website"}</span>
            <input type="url" disabled={locked} value={website} onChange={(e) => setWebsite(e.target.value)} className={input} />
          </label>
        </div>
        <button
          type="button"
          disabled={locked}
          onClick={() => savePortal({ action: "update_profile", phone, website }, hi ? "जानकारी सेव हो गई।" : "Details saved.")}
          className={`${primaryBtn} mt-4 w-full`}
        >
          {hi ? "सेव करें" : "Save details"}
        </button>
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">{hi ? "सेवाएँ" : "Services"}</h2>
        <p className="mt-1 text-sm text-slate-600">{hi ? "जो आपके यहाँ है, उसे चालू करें।" : "Turn on what you have."}</p>
        <ul className="mt-3 divide-y divide-slate-100">
          {portal.services.map((s) => {
            const on = s.available === true;
            const label = SERVICES[s.service]?.[hi ? "hi" : "en"] ?? s.service.replace(/_/g, " ");
            return (
              <li key={s.service} className="flex min-h-[52px] items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-800">{label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={label}
                  disabled={locked}
                  onClick={() => savePortal({ action: "update_profile", toggleService: s.service, toggleAvailable: !on }, hi ? "सेवा अपडेट हुई।" : "Service updated.")}
                  className="flex min-h-[44px] items-center gap-2 text-xs font-bold text-slate-600"
                >
                  {on ? (hi ? "है" : "Yes") : s.available === false ? (hi ? "नहीं" : "No") : hi ? "पता नहीं" : "Not set"}
                  <span className={`flex h-7 w-12 items-center rounded-full p-1 transition-colors ${on ? "justify-end bg-brand-700" : "justify-start bg-slate-300"}`}>
                    <span className="h-5 w-5 rounded-full bg-[#ffffff] shadow" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">{hi ? "डॉक्टर" : "Doctors"} ({portal.doctors.length})</h2>
        <p className="mt-1 text-sm text-slate-600">{hi ? "डेमो नाम, असली डॉक्टर नहीं।" : "Demo names, not real doctors."}</p>
        <ul className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto pr-1">
          {portal.doctors.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <span>
                <span className="block font-bold text-slate-900">{d.display_name}</span>
                <span className="text-slate-600">{d.specialty}</span>
              </span>
              <span className="font-bold tabular-nums text-slate-800">₹{inr(d.consultation_fee)}</span>
            </li>
          ))}
        </ul>
        {mode !== "sample" && (
          <form
            className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await savePortal(
                { action: "add_portal_demo_doctor", displayName: doctor.name, specialty: doctor.specialty, fee: Number(doctor.fee) },
                hi ? "डॉक्टर जुड़ गए।" : "Doctor added."
              );
              if (ok) setDoctor({ name: "", specialty: "", fee: "" });
            }}
          >
            <input required aria-label={hi ? "डॉक्टर का नाम" : "Doctor name"} placeholder={hi ? "डॉक्टर का नाम" : "Doctor name"} value={doctor.name} onChange={(e) => setDoctor({ ...doctor, name: e.target.value })} className={`${input} col-span-2`} />
            <input required aria-label={hi ? "विभाग" : "Specialty"} placeholder={hi ? "विभाग" : "Specialty"} value={doctor.specialty} onChange={(e) => setDoctor({ ...doctor, specialty: e.target.value })} className={input} />
            <input required type="number" min={0} aria-label={hi ? "फ़ीस" : "Fee"} placeholder={hi ? "फ़ीस ₹" : "Fee ₹"} value={doctor.fee} onChange={(e) => setDoctor({ ...doctor, fee: e.target.value })} className={input} />
            <button type="submit" disabled={busy} className={`${quietBtn} col-span-2`}>{hi ? "डॉक्टर जोड़ें" : "Add doctor"}</button>
          </form>
        )}
      </section>
    </div>
  );
}
