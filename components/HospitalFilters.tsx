"use client";

import React from "react";
import { RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import type { HospitalType } from "@/lib/types";
import type { Dictionary } from "@/lib/i18n";

export interface HospitalFilterState {
  search: string;
  specialties: string[];
  type: HospitalType | "All";
  districtId: string;
  careLevel: number | 0; // 0 = All levels
  maxDistanceKm: number; // 25 = within 25km; 500 = Any
  maxEstimatedCost: number; // 200000 = Any
  emergencyOnly: boolean;
  minRating: number;
  facilities: string[];
}

export const DEFAULT_FILTERS: HospitalFilterState = {
  search: "",
  specialties: [],
  type: "All",
  districtId: "All",
  careLevel: 0,
  maxDistanceKm: 25,
  maxEstimatedCost: 200000,
  emergencyOnly: false,
  minRating: 0,
  facilities: [],
};

const FACILITY_OPTIONS = [
  "ICU",
  "Ambulance",
  "Pharmacy",
  "Blood Bank",
  "MRI / CT Scan",
  "PM-JAY Desk",
  "Jan Aushadhi Store",
  "NICU",
  "Cath Lab",
];

interface HospitalFiltersProps {
  filters: HospitalFilterState;
  onChange: (next: HospitalFilterState) => void;
  onReset: () => void;
  allSpecialties: string[];
  districts?: Array<{ id: string; name: string }>;
  hasActiveTreatment: boolean;
  maxCostCeiling: number;
  t: Dictionary;
}

export function HospitalFilters({
  filters,
  onChange,
  onReset,
  allSpecialties,
  districts = [],
  hasActiveTreatment,
  maxCostCeiling,
  t,
}: HospitalFiltersProps) {
  const hp = t.hospitalsPage;

  const toggleSpecialty = (spec: string) => {
    const exists = filters.specialties.includes(spec);
    onChange({
      ...filters,
      specialties: exists
        ? filters.specialties.filter((s) => s !== spec)
        : [...filters.specialties, spec],
    });
  };

  const toggleFacility = (fac: string) => {
    const exists = filters.facilities.includes(fac);
    onChange({
      ...filters,
      facilities: exists
        ? filters.facilities.filter((f) => f !== fac)
        : [...filters.facilities, fac],
    });
  };

  const isAnyDistance = filters.maxDistanceKm >= 50;
  const isAnyCost = filters.maxEstimatedCost >= maxCostCeiling;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <SlidersHorizontal className="h-4 w-4 text-brand-700" />
          <span>{hp.filtersTitle}</span>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{hp.resetFilters}</span>
        </button>
      </div>

      {/* Text search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={filters.search}
          onChange={(e) => onChange({ ...filters, search: e.target.value })}
          placeholder={hp.searchPlaceholder}
          className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
        />
        {filters.search && (
          <button
            type="button"
            onClick={() => onChange({ ...filters, search: "" })}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* District & Care Level Filters (Live MP Scope) */}
      {districts.length > 0 && (
        <div className="space-y-2">
          <label
            htmlFor="district-filter-select"
            className="block text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            MP District
          </label>
          <select
            id="district-filter-select"
            value={filters.districtId}
            onChange={(e) => onChange({ ...filters, districtId: e.target.value })}
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 focus:border-brand-700 focus:bg-white"
          >
            <option value="All">All Districts (55)</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
          Care Level (1 Primary – 4 Tertiary)
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[0, 1, 2, 3, 4].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => onChange({ ...filters, careLevel: lvl })}
              className={`min-h-[34px] rounded-xl px-2.5 py-1 text-xs font-semibold transition-colors ${
                filters.careLevel === lvl
                  ? "bg-brand-700 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-brand-50"
              }`}
            >
              {lvl === 0 ? "All" : `L${lvl}`}
            </button>
          ))}
        </div>
      </div>

      {/* Hospital Type */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
          {hp.hospitalTypeLabel}
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(["All", "government", "trust", "private"] as const).map((ht) => (
            <button
              key={ht}
              type="button"
              onClick={() => onChange({ ...filters, type: ht })}
              className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                filters.type === ht
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {ht === "All" ? hp.allTypes : hp.types[ht]}
            </button>
          ))}
        </div>
      </div>

      {/* Emergency Toggle */}
      <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
        <span className="text-xs font-semibold text-slate-800">
          {hp.emergencyOnlyLabel}
        </span>
        <input
          type="checkbox"
          checked={filters.emergencyOnly}
          onChange={(e) =>
            onChange({ ...filters, emergencyOnly: e.target.checked })
          }
          className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-700"
        />
      </label>

      {/* Max Distance Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold uppercase tracking-wider text-slate-500">
            {hp.maxDistanceLabel}
          </span>
          <span className="font-semibold text-brand-700">
            {isAnyDistance ? hp.anyDistance : `≤ ${filters.maxDistanceKm} km`}
          </span>
        </div>
        <input
          type="range"
          min={2}
          max={50}
          step={2}
          value={Math.min(50, filters.maxDistanceKm)}
          onChange={(e) => {
            const val = Number(e.target.value);
            onChange({ ...filters, maxDistanceKm: val >= 50 ? 500 : val });
          }}
          className="w-full accent-brand-700"
        />
      </div>

      {/* Max Estimated Cost Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold uppercase tracking-wider text-slate-500">
            {hp.maxCostLabel}
          </span>
          <span className="font-semibold text-brand-700">
            {isAnyCost
              ? hp.anyCost
              : `≤ ₹${filters.maxEstimatedCost.toLocaleString("en-IN")}`}
          </span>
        </div>
        <input
          type="range"
          min={hasActiveTreatment ? 1000 : 300}
          max={maxCostCeiling}
          step={hasActiveTreatment ? 1000 : 100}
          value={Math.min(maxCostCeiling, filters.maxEstimatedCost)}
          onChange={(e) =>
            onChange({ ...filters, maxEstimatedCost: Number(e.target.value) })
          }
          className="w-full accent-brand-700"
        />
      </div>

      {/* Minimum Rating */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
          {hp.minRatingLabel}
        </label>
        <div className="grid grid-cols-4 gap-1.5">
          {[0, 3.5, 4.0, 4.5].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onChange({ ...filters, minRating: r })}
              className={`min-h-[38px] rounded-xl border px-2 py-1 text-xs font-semibold transition-colors ${
                filters.minRating === r
                  ? "border-brand-700 bg-brand-50 text-brand-700 ring-1 ring-brand-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {r === 0 ? hp.allTypes : `${r}+ ★`}
            </button>
          ))}
        </div>
      </div>

      {/* Specialties (Multi-select) */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
          {hp.specialtyLabel}
        </label>
        <div className="flex flex-wrap gap-1.5">
          {allSpecialties.map((spec) => {
            const active = filters.specialties.includes(spec);
            return (
              <button
                key={spec}
                type="button"
                onClick={() => toggleSpecialty(spec)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-brand-700 bg-brand-700 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-brand-50/50"
                }`}
              >
                {spec}
              </button>
            );
          })}
        </div>
      </div>

      {/* Facilities (Multi-select) */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
          {hp.facilitiesLabel}
        </label>
        <div className="flex flex-wrap gap-1.5">
          {FACILITY_OPTIONS.map((fac) => {
            const active = filters.facilities.includes(fac);
            return (
              <button
                key={fac}
                type="button"
                onClick={() => toggleFacility(fac)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-brand-700 bg-brand-50 text-brand-700 ring-1 ring-brand-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {fac}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
