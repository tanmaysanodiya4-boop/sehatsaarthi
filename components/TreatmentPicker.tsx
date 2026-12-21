"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import type { Treatment } from "@/lib/types";

interface TreatmentPickerProps {
  treatments: Treatment[];
  value: string;
  onChange: (treatmentId: string) => void;
  searchPlaceholder: string;
  emptyLabel: string;
}

/**
 * Reusable searchable dropdown for the 20 seeded treatments.
 */
export function TreatmentPicker({
  treatments,
  value,
  onChange,
  searchPlaceholder,
  emptyLabel,
}: TreatmentPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => treatments.find((t) => t.id === value),
    [treatments, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return treatments;
    return treatments.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.specialty.toLowerCase().includes(q)
    );
  }, [treatments, query]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-slate-900 transition-colors hover:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700"
      >
        <div className="min-w-0">
          <span className="block truncate font-semibold">{selected?.name}</span>
          <span className="block truncate text-xs text-slate-500">
            {selected?.specialty}
          </span>
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
      </button>

      {open && (
        <div className="absolute z-30 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
            />
          </div>
          <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-slate-500">
                {emptyLabel}
              </li>
            ) : (
              filtered.map((tr) => {
                const active = tr.id === value;
                return (
                  <li key={tr.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(tr.id);
                        setOpen(false);
                        setQuery("");
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                        active
                          ? "bg-brand-50 font-semibold text-brand-700"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block truncate">{tr.name}</span>
                        <span className="block text-xs text-slate-500">
                          {tr.specialty}
                        </span>
                      </div>
                      {active && (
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
  );
}
