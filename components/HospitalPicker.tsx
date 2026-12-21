"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Building2, Check, ChevronDown, Search, X } from "lucide-react";
import type { Hospital, HospitalType } from "@/lib/types";

interface HospitalPickerProps {
  hospitals: Hospital[]; // already scoped to selected city (or all if selectedCity === "All")
  selectedCity: string; // "All" or city name
  value: string;
  hospitalTypeLabels: Record<HospitalType, string>;
  onChange: (hospital: Hospital) => void;
  onShowAllCities?: () => void;
  lang: "en" | "hi";
}

export function getHospitalCityName(h: Hospital): string {
  return (h.cityName || h.districtName || h.city || "").trim();
}

/**
 * Searchable Hospital Picker (search by hospital name or city) avoiding long
 * native <select> scrolling and strictly reflecting the selected treatment city.
 */
export function HospitalPicker({
  hospitals,
  selectedCity,
  value,
  hospitalTypeLabels,
  onChange,
  onShowAllCities,
  lang,
}: HospitalPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => hospitals.find((h) => h.id === value) ?? hospitals[0],
    [hospitals, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return hospitals;
    return hospitals.filter((h) => {
      const cityLabel = getHospitalCityName(h).toLowerCase();
      return (
        h.name.toLowerCase().includes(q) ||
        cityLabel.includes(q) ||
        h.type.toLowerCase().includes(q)
      );
    });
  }, [hospitals, query]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const visibleSlice = filtered.slice(0, 60);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-900 transition hover:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700"
      >
        <div className="min-w-0">
          {selected ? (
            <>
              <span className="block truncate font-bold text-slate-900">
                {selected.name}
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-500">
                {getHospitalCityName(selected)} · {hospitalTypeLabels[selected.type]}
                {selected.pmjayEmpanelled ? " · PM-JAY" : ""}
              </span>
            </>
          ) : (
            <span className="text-slate-500">
              {lang === "hi"
                ? `${selectedCity} में कोई अस्पताल नहीं मिला`
                : `No hospitals listed in ${selectedCity}`}
            </span>
          )}
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
      </button>

      {open && (
        <div className="absolute z-30 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="relative mb-1.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === "hi"
                  ? "नाम या शहर से अस्पताल खोजें..."
                  : "Search hospital by name or city..."
              }
              autoFocus
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-7 text-xs text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear hospital search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mb-1.5 flex items-center justify-between px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span>
              {selectedCity === "All"
                ? lang === "hi"
                  ? `सभी शहर (${filtered.length})`
                  : `All Cities (${filtered.length})`
                : lang === "hi"
                ? `${selectedCity} के अस्पताल (${filtered.length})`
                : `Hospitals in ${selectedCity} (${filtered.length})`}
            </span>
            {selectedCity !== "All" && onShowAllCities && (
              <button
                type="button"
                onClick={() => {
                  onShowAllCities();
                }}
                className="font-bold text-brand-700 hover:underline normal-case"
              >
                {lang === "hi" ? "सभी शहर देखें" : "Show all cities"}
              </button>
            )}
          </div>

          <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto text-xs">
            {visibleSlice.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-slate-500 space-y-2">
                <div>
                  {lang === "hi"
                    ? "कोई मिलान करने वाला अस्पताल नहीं मिला।"
                    : "No matching hospital found."}
                </div>
                {selectedCity !== "All" && onShowAllCities && (
                  <button
                    type="button"
                    onClick={() => {
                      onShowAllCities();
                    }}
                    className="rounded-lg bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 hover:bg-brand-100"
                  >
                    {lang === "hi"
                      ? "सभी शहरों में खोजें"
                      : "Search across all cities"}
                  </button>
                )}
              </li>
            ) : (
              visibleSlice.map((h) => {
                const active = selected?.id === h.id;
                const hCity = getHospitalCityName(h);
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(h);
                        setOpen(false);
                        setQuery("");
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                        active
                          ? "bg-brand-50 font-semibold text-brand-700"
                          : "text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate font-semibold">{h.name}</span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 pl-4 text-[10px] text-slate-500">
                          <span>{hCity}</span>
                          <span>·</span>
                          <span>{hospitalTypeLabels[h.type]}</span>
                          {h.pmjayEmpanelled && (
                            <span className="rounded bg-emerald-100 px-1 font-bold text-emerald-800">
                              PM-JAY
                            </span>
                          )}
                        </div>
                      </div>
                      {active && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          {filtered.length > 60 && (
            <div className="border-t border-slate-100 px-2 pt-1.5 text-center text-[10px] text-slate-500">
              {lang === "hi"
                ? `शीर्ष 60 दिख रहे हैं (${filtered.length} में से) — नाम लिखकर फ़िल्टर करें`
                : `Showing top 60 of ${filtered.length} — type a name to narrow down`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
