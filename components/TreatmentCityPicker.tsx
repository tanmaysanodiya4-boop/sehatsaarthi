"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, MapPin, Search, X } from "lucide-react";

export interface TreatmentCityOption {
  name: string;
  hospitalCount: number;
  tierLabel?: string;
}

interface TreatmentCityPickerProps {
  cities: TreatmentCityOption[];
  value: string; // "All" or city name
  onChange: (cityName: string) => void;
  lang: "en" | "hi";
}

/**
 * Searchable treatment city picker covering all MP cities/towns,
 * replacing the fixed 3-city toggle while keeping quick hub chips.
 */
export function TreatmentCityPicker({
  cities,
  value,
  onChange,
  lang,
}: TreatmentCityPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () =>
      value === "All"
        ? null
        : cities.find((c) => c.name.toLowerCase() === value.toLowerCase()) ?? {
            name: value,
            hospitalCount: 0,
          },
    [cities, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter((c) => c.name.toLowerCase().includes(q));
  }, [cities, query]);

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

  const quickHubs = ["All", "Bhopal", "Indore", "Jabalpur"];

  return (
    <div className="space-y-2" ref={containerRef}>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-900 transition hover:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700"
        >
          <span className="flex min-w-0 items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-700" />
            <span className="truncate">
              {value === "All"
                ? lang === "hi"
                  ? "सभी शहर (खोजें)"
                  : "All Cities (search any)"
                : selectedOption?.name ?? value}
            </span>
            {selectedOption && selectedOption.hospitalCount > 0 && (
              <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                {selectedOption.hospitalCount}{" "}
                {lang === "hi" ? "अस्पताल" : "hosp."}
              </span>
            )}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
        </button>

        {open && (
          <div className="absolute z-30 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === "hi"
                    ? "शहर खोजें (उज्जैन, ग्वालियर, सागर...)"
                    : "Search any city (Ujjain, Gwalior, Sagar...)"
                }
                autoFocus
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-7 text-xs text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear city search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onChange("All");
                    setOpen(false);
                    setQuery("");
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                    value === "All"
                      ? "bg-brand-50 font-bold text-brand-700"
                      : "font-semibold text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>
                    {lang === "hi"
                      ? "सभी शहर दिखाएं"
                      : "All Cities (show every hospital)"}
                  </span>
                  {value === "All" && <Check className="h-3.5 w-3.5 text-brand-700" />}
                </button>
              </li>

              {filtered.length === 0 ? (
                <li className="px-3 py-4 text-center text-xs text-slate-500">
                  {lang === "hi" ? "कोई शहर नहीं मिला" : "No matching city found"}
                </li>
              ) : (
                filtered.slice(0, 65).map((city) => {
                  const active =
                    value !== "All" &&
                    city.name.toLowerCase() === value.toLowerCase();
                  return (
                    <li key={city.name}>
                      <button
                        type="button"
                        onClick={() => {
                          onChange(city.name);
                          setOpen(false);
                          setQuery("");
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                          active
                            ? "bg-brand-50 font-bold text-brand-700"
                            : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span className="min-w-0 truncate">{city.name}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {city.hospitalCount}
                          </span>
                          {active && (
                            <Check className="h-3.5 w-3.5 text-brand-700" />
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>

      {/* Quick City Chips */}
      <div className="flex flex-wrap gap-1.5">
        {quickHubs.map((hub) => {
          const active = value.toLowerCase() === hub.toLowerCase();
          return (
            <button
              key={hub}
              type="button"
              onClick={() => onChange(hub)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                active
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300"
              }`}
            >
              {hub === "All" ? (lang === "hi" ? "सभी" : "All") : hub}
            </button>
          );
        })}
      </div>
    </div>
  );
}
