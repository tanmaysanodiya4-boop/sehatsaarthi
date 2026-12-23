"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, LocateFixed, MapPin, Search } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { getHomeTowns } from "@/lib/data";
import { useLocation } from "@/lib/locationProvider";

export interface TownOrCityOption {
  id: string;
  name: string;
  district?: string;
  tierLabel?: string;
  lat: number;
  lng: number;
}

interface CityTownPickerProps {
  value: string;
  onChange: (town: TownOrCityOption) => void;
  showGpsButton?: boolean;
  label?: string;
}

/**
 * Shared searchable picker over all MP cities & towns (used by SituationBar, Cost, Compare, Find Care).
 */
export function CityTownPicker({
  value,
  onChange,
  showGpsButton = true,
  label,
}: CityTownPickerProps) {
  const { lang } = useLang();
  const { towns: liveTowns, cities: liveCities } = useDataTrust();
  const sharedLoc = useLocation();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const options = useMemo<TownOrCityOption[]>(() => {
    const baseTowns = liveTowns.length > 0 ? liveTowns : getHomeTowns();
    const map = new Map<string, TownOrCityOption>();

    for (const c of liveCities) {
      map.set(c.id, {
        id: c.id,
        name: c.name,
        tierLabel: c.tier_label,
        lat: c.lat,
        lng: c.lng,
      });
    }
    for (const t of baseTowns) {
      const existing = Array.from(map.values()).find(
        (m) => m.name.toLowerCase() === t.name.toLowerCase()
      );
      if (existing) {
        map.set(t.id, {
          ...existing,
          id: t.id,
          district: t.district,
        });
      } else {
        map.set(t.id, {
          id: t.id,
          name: t.name,
          district: t.district,
          tierLabel: t.district === "Bhopal" || t.district === "Indore" || t.district === "Jabalpur" ? "Y" : "Z",
          lat: t.lat,
          lng: t.lng,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [liveTowns, liveCities]);

  const selected = useMemo(
    () =>
      options.find(
        (o) =>
          o.id === value ||
          o.name.toLowerCase() === value.toLowerCase()
      ) ?? options[0],
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        (o.district && o.district.toLowerCase().includes(q)) ||
        (o.tierLabel && o.tierLabel.toLowerCase() === q)
    );
  }, [options, query]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  return (
    <div className="space-y-1.5" ref={containerRef}>
      {label && (
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
          {label}
        </label>
      )}
      <div className="relative flex gap-2">
        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="flex min-h-[46px] min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-left text-sm font-medium text-slate-900 hover:border-brand-700"
        >
          <div className="flex min-w-0 items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-brand-700" />
            <span className="truncate font-semibold">
              {selected?.name ?? value}
            </span>
            {selected?.tierLabel && (
              <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                Tier {selected.tierLabel}
              </span>
            )}
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
        </button>

        {showGpsButton && (
          <button
            type="button"
            onClick={() => sharedLoc.openSheet()}
            title={
              lang === "hi"
                ? "मेरा स्थान / शहर बदलें"
                : "Use GPS / Location picker"
            }
            className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 text-xs font-bold text-brand-700 hover:bg-brand-100"
          >
            <LocateFixed className="h-4 w-4" />
            <span className="hidden sm:inline">
              {lang === "hi" ? "लोकेशन" : "GPS"}
            </span>
          </button>
        )}

        {open && (
          <div className="absolute left-0 top-full z-40 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === "hi"
                    ? "शहर या कस्बा खोजें..."
                    : "Search MP city or town..."
                }
                autoFocus
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
              />
            </div>
            <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
              {filtered.length === 0 ? (
                <li className="px-3 py-3 text-center text-xs text-slate-500">
                  {lang === "hi" ? "कोई शहर नहीं मिला" : "No matching town"}
                </li>
              ) : (
                filtered.map((item) => {
                  const isActive = item.id === selected?.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onChange(item);
                          sharedLoc.selectTown({
                            id: item.id,
                            name: item.name,
                            lat: item.lat,
                            lng: item.lng,
                            tierLabel: item.tierLabel,
                            district: item.district,
                          });
                          setOpen(false);
                          setQuery("");
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs ${
                          isActive
                            ? "bg-brand-50 font-bold text-brand-700"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block truncate font-semibold">
                            {item.name}
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {item.district ? `${item.district} · ` : ""}
                            {item.tierLabel ? `Tier ${item.tierLabel}` : "MP"}
                          </span>
                        </div>
                        {isActive && (
                          <Check className="h-4 w-4 shrink-0 text-brand-700" />
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
