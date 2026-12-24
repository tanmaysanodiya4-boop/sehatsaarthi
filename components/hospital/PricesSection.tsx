"use client";

import React, { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { FollowupCard } from "./FollowupCard";
import { OfferCard } from "./OfferCard";
import type { SectionProps } from "./types";
import { card, inr, input, primaryBtn } from "./ui";

const ROOMS = { general: ["General", "जनरल"], "semi-private": ["Semi-private", "सेमी-प्राइवेट"], private: ["Private", "प्राइवेट"] } as const;

/** The hospital's own prices. Free on every plan: a patient should never see a wrong price because of a fee. */
export function PricesSection(p: SectionProps) {
  const { portal, hi, busy, savePortal } = p;
  const [procedure, setProcedure] = useState(portal.treatments[0]?.id ?? "");
  const [room, setRoom] = useState<keyof typeof ROOMS>("general");
  const [low, setLow] = useState("");
  const [high, setHigh] = useState("");
  const wrong = low !== "" && high !== "" && Number(high) < Number(low);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <form
        className={`${card} space-y-3 text-sm font-semibold text-slate-700`}
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await savePortal(
            { action: "upsert_price_override", procedureId: procedure, roomType: room, priceLow: Number(low), priceHigh: Number(high) },
            hi ? "कीमत सेव हो गई।" : "Price saved."
          );
          if (ok) {
            setLow("");
            setHigh("");
          }
        }}
      >
        <h2 className="text-lg font-bold text-slate-900">{hi ? "अपनी कीमत जोड़ें" : "Add your price"}</h2>
        <label className="block space-y-1">
          <span>{hi ? "इलाज" : "Treatment"}</span>
          <select disabled={busy} value={procedure} onChange={(e) => setProcedure(e.target.value)} className={input}>
            {portal.treatments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span>{hi ? "कमरा" : "Room"}</span>
          <select disabled={busy} value={room} onChange={(e) => setRoom(e.target.value as keyof typeof ROOMS)} className={input}>
            {Object.entries(ROOMS).map(([id, [en, h]]) => <option key={id} value={id}>{hi ? h : en}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span>{hi ? "कम से कम ₹" : "From ₹"}</span>
            <input required type="number" min={1} disabled={busy} value={low} onChange={(e) => setLow(e.target.value)} className={input} />
          </label>
          <label className="space-y-1">
            <span>{hi ? "ज़्यादा से ज़्यादा ₹" : "To ₹"}</span>
            <input required type="number" min={1} disabled={busy} value={high} onChange={(e) => setHigh(e.target.value)} className={input} aria-invalid={wrong} />
          </label>
        </div>
        {wrong && <p role="alert" className="text-red-700">{hi ? "दूसरी रकम पहली से ज़्यादा होनी चाहिए।" : "The second amount must be higher."}</p>}
        <button type="submit" disabled={busy || wrong} className={`${primaryBtn} w-full`}>{hi ? "कीमत सेव करें" : "Save price"}</button>
        <p className="text-xs font-normal text-slate-500">
          {hi ? "मरीज़ को यह “अस्पताल की बताई कीमत” के रूप में दिखेगी।" : "Patients see it marked “Hospital-reported”."}
        </p>
      </form>

      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">{hi ? "मरीज़ों को दिख रही कीमतें" : "Prices patients see from you"}</h2>
        {portal.priceOverrides.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            {hi ? "अभी कोई नहीं। तब तक मरीज़ हमारा अनुमान देखते हैं।" : "None yet. Until then, patients see our estimate."}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {portal.priceOverrides.map((o) => (
              <li key={`${o.procedure_id}-${o.room_type}`} className="py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {o.procedure_name}
                    <span className="font-normal text-slate-600"> · {ROOMS[o.room_type as keyof typeof ROOMS]?.[hi ? 1 : 0] ?? o.room_type}</span>
                  </span>
                  <span className="font-bold tabular-nums text-slate-900">₹{inr(o.price_low)} – ₹{inr(o.price_high)}</span>
                </div>
                {o.deviation_flag && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {hi ? "यह संदर्भ कीमत से 3 गुना ज़्यादा है। जाँच लें।" : "More than 3 times the reference price. Please check it."}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <FollowupCard {...p} />
      <OfferCard {...p} />
    </div>
  );
}
