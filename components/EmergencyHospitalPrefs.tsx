"use client";

import React, { useMemo, useState } from "react";
import { Plus, Search, Star, X } from "lucide-react";
import { useDataTrust } from "@/lib/dataProvider";
import { MAX_EMERGENCY_PREFS, useEmergencyPrefs } from "@/lib/emergencyPrefs";

/**
 * "My emergency hospitals": up to 3 hospitals that always receive the user's emergency alert,
 * on top of the nearest ones. Saved on this device only.
 */
export function EmergencyHospitalPrefs({ lang }: { lang: "en" | "hi" }) {
  const hi = lang === "hi";
  const { facilities } = useDataTrust();
  const { prefs, add, remove } = useEmergencyPrefs();
  const [q, setQ] = useState("");

  const matches = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return facilities
      .filter((h) => !prefs.some((p) => p.id === h.id))
      .filter((h) => `${h.name} ${h.cityName ?? h.city}`.toLowerCase().includes(term))
      .sort((a, b) => Number(b.hasEmergency) - Number(a.hasEmergency))
      .slice(0, 6);
  }, [q, facilities, prefs]);

  const full = prefs.length >= MAX_EMERGENCY_PREFS;

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div>
        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden />
          {hi ? "मेरे आपातकालीन अस्पताल" : "My emergency hospitals"}
          <span className="font-semibold text-slate-500">
            ({prefs.length}/{MAX_EMERGENCY_PREFS})
          </span>
        </p>
        <p className="mt-0.5 text-[11px] text-slate-600">
          {hi
            ? "ये अस्पताल हर अलर्ट में सबसे पहले शामिल होंगे। सिर्फ़ इसी डिवाइस पर सेव होते हैं।"
            : "These always get your alert first, along with the nearest hospitals. Saved on this device only."}
        </p>
      </div>

      {prefs.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {prefs.map((p, i) => (
            <li
              key={p.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white py-1 pl-3 pr-1 text-xs font-semibold text-slate-800 ring-1 ring-amber-200"
            >
              <span className="text-amber-600">{i + 1}.</span>
              <span className="truncate">{p.name}</span>
              <button
                type="button"
                onClick={() => remove(p.id)}
                aria-label={hi ? `${p.name} हटाएँ` : `Remove ${p.name}`}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={hi ? "अस्पताल का नाम खोजें…" : "Search a hospital to add…"}
            aria-label={hi ? "आपातकालीन अस्पताल खोजें" : "Search emergency hospital"}
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-sm"
          />
          {matches.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {matches.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => {
                      add({ id: h.id, name: h.name, city: h.cityName ?? h.city });
                      setQ("");
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-brand-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-slate-900">{h.name}</span>
                      <span className="text-slate-500">
                        {h.cityName ?? h.city}
                        {h.hasEmergency ? " · 24x7 ER" : ""}
                      </span>
                    </span>
                    <Plus className="h-4 w-4 shrink-0 text-brand-700" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
