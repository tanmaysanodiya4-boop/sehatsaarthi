"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  MapPin,
  Search,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLang } from "@/lib/i18n";
import { formatInr } from "@/components/CostCharts";

const InsightsMap = dynamic(() => import("@/components/InsightsMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[360px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
  ),
});

interface DistrictCoverageRow {
  district_id: string;
  district_name: string;
  hq_city_name: string;
  lat: number;
  lng: number;
  facility_count: number;
  medical_college_count: number;
  district_hospital_count: number;
  emergency_24x7_count: number;
  icu_count: number;
  blood_bank_count: number;
  mri_or_ct_count: number;
  avg_quality_index: number;
  specialties_count: number;
  missing_specialties: string[];
  nearest_medical_college_km: number | null;
  nearest_mri_km: number | null;
  nearest_cath_lab_km: number | null;
}

interface TierComparisonRow {
  bucket: string;
  cities: number;
  facilities: number;
  avgQualityIndex: number;
  avgModeledMid: number;
  avgHbpRef: number;
}

export default function InsightsPage() {
  const { lang } = useLang();
  const [mode, setMode] = useState<"live" | "offline">("offline");
  const [districts, setDistricts] = useState<DistrictCoverageRow[]>([]);
  const [tierComparison, setTierComparison] = useState<TierComparisonRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [onlyGaps, setOnlyGaps] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/insights")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setMode(data.mode === "live" ? "live" : "offline");
        setDistricts(data.districts ?? []);
        setTierComparison(data.tierComparison ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredDistricts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return districts.filter((d) => {
      if (onlyGaps && d.medical_college_count > 0 && d.missing_specialties.length === 0) {
        return false;
      }
      if (!q) return true;
      return (
        d.district_name.toLowerCase().includes(q) ||
        d.hq_city_name.toLowerCase().includes(q) ||
        d.missing_specialties.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [districts, query, onlyGaps]);

  const gapDistrictCount = useMemo(
    () => districts.filter((d) => d.medical_college_count === 0).length,
    [districts]
  );
  const maxCollegeDist = useMemo(() => {
    return districts.reduce(
      (max, d) =>
        (d.nearest_medical_college_km ?? 0) > max.dist
          ? { name: d.district_name, dist: d.nearest_medical_college_km ?? 0 }
          : max,
      { name: "—", dist: 0 }
    );
  }, [districts]);

  return (
    <div className="space-y-6">
      {/* Disclaimer */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs font-semibold text-amber-900 sm:text-sm"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
        <span>
          {lang === "hi"
            ? "टियर 2/3 कवरेज विश्लेषण: OSM मानचित्र डेटा, व्युत्पन्न जिला अस्पताल और सिंथेटिक/मॉडल्ड सेवा मानकों पर आधारित।"
            : "Tier 2/3 Access Analysis: built from real OpenStreetMap coordinates plus documented modeled capability/pricing layers (indicative only)."}
        </span>
      </div>

      {/* Header */}
      <section className="rounded-2xl border border-teal-200 bg-gradient-to-br from-[#0F766E] to-[#115E59] p-6 text-white shadow-sm sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-teal-50">
          <BarChart3 className="h-3.5 w-3.5" />
          <span>
            {mode === "live"
              ? "Live PostGIS Coverage Across 55 MP Districts"
              : "Offline Fallback Summary"}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          {lang === "hi"
            ? "स्वास्थ्य सुविधा अंतर — कहाँ कौन सी सेवा कम है"
            : "Where Care Is Missing Across Madhya Pradesh"}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-teal-50/95 sm:text-base">
          {lang === "hi"
            ? "भोपाल और टियर-Y शहरों की तुलना में टियर-Z जिलों में मेडिकल कॉलेज, ICU, ब्लड बैंक, MRI और विशेषज्ञ डॉक्टरों की दूरी व लागत अंतर देखें।"
            : "Compare Bhopal vs Tier Y cities vs Tier Z towns & district headquarters across specialty availability, modeled Quality Index, HBP reference vs modeled pricing, and travel distance to tertiary/MRI care."}
        </p>

        {districts.length > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl bg-white/15 p-3">
              <div className="text-teal-100">Districts Analyzed</div>
              <div className="mt-0.5 text-xl font-black">{districts.length}</div>
            </div>
            <div className="rounded-xl bg-white/15 p-3">
              <div className="text-teal-100">Without Medical College</div>
              <div className="mt-0.5 text-xl font-black">
                {gapDistrictCount} / {districts.length}
              </div>
            </div>
            <div className="rounded-xl bg-white/15 p-3">
              <div className="text-teal-100">Farthest Medical College</div>
              <div className="mt-0.5 text-lg font-black">
                {maxCollegeDist.dist} km ({maxCollegeDist.name})
              </div>
            </div>
            <div className="rounded-xl bg-white/15 p-3">
              <div className="text-teal-100">MRI Gap Districts</div>
              <div className="mt-0.5 text-xl font-black">
                {districts.filter((d) => (d.nearest_mri_km ?? 99) > 30).length}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Bhopal vs Tier Y vs Tier Z Comparison Cards + Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[#0F766E]" />
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
            Bhopal Capital vs Tier Y Cities vs Tier Z Towns
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {tierComparison.map((tRow) => (
            <div
              key={tRow.bucket}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 text-xs"
            >
              <p className="font-bold text-slate-900 text-sm">{tRow.bucket}</p>
              <p className="text-slate-600">
                Cities/Towns: <strong>{tRow.cities}</strong> · Mapped Facilities:{" "}
                <strong className="text-[#0F766E]">
                  {tRow.facilities.toLocaleString("en-IN")}
                </strong>
              </p>
              <p className="text-slate-600">
                Avg Modeled Quality Index: <strong>{tRow.avgQualityIndex}/100</strong>
              </p>
              <p className="text-slate-700 font-semibold">
                Avg Modeled Price: {formatInr(tRow.avgModeledMid)} vs HBP Ref:{" "}
                {formatInr(tRow.avgHbpRef)}
              </p>
            </div>
          ))}
        </div>

        {tierComparison.length > 0 && (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tierComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="avgModeledMid"
                  name="Avg Modeled Procedure Price (INR)"
                  fill="#0F766E"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="avgHbpRef"
                  name="HBP Tier Reference (INR)"
                  fill="#0284C7"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* PostGIS District Map */}
      {districts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#0F766E]" />
            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
              District-by-District Care Gap Map
            </h2>
          </div>
          <InsightsMap districts={districts} />
        </section>
      )}

      {/* Searchable 55-District Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              55 District Coverage &amp; Nearest Tertiary Care Matrix
            </h2>
            <p className="text-xs text-slate-600">
              Distances computed with PostGIS geography `ST_Distance` from each district headquarters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search district or gap..."
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:border-[#0F766E] focus:bg-white"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyGaps((g) => !g)}
              className={`min-h-[40px] rounded-xl px-3.5 text-xs font-semibold ${
                onlyGaps
                  ? "bg-amber-600 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {onlyGaps ? "Showing Tertiary/Specialty Gaps" : "Filter: Gaps Only"}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
        ) : districts.length === 0 ? (
          <p className="text-sm text-slate-600">
            Connect PostgreSQL snapshot (`Live data`) to view all 55 Madhya Pradesh district metrics.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-slate-50 font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">District (HQ)</th>
                  <th className="px-2 py-2.5 text-right">Facilities</th>
                  <th className="px-2 py-2.5 text-right">DH</th>
                  <th className="px-2 py-2.5 text-right">Med Col</th>
                  <th className="px-2 py-2.5 text-right">24×7 ER</th>
                  <th className="px-2 py-2.5 text-right">ICU</th>
                  <th className="px-2 py-2.5 text-right">Blood</th>
                  <th className="px-2 py-2.5 text-right">MRI/CT</th>
                  <th className="px-2 py-2.5 text-right">Avg QI</th>
                  <th className="px-2 py-2.5 text-right">Nearest Med Col</th>
                  <th className="px-2 py-2.5 text-right">Nearest MRI</th>
                  <th className="px-3 py-2.5">Missing Key Specialties</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDistricts.map((d) => (
                  <tr key={d.district_id} className="hover:bg-slate-50/80">
                    <td className="px-3 py-2.5 font-bold text-slate-900">
                      {d.district_name}{" "}
                      <span className="font-normal text-slate-500">
                        ({d.hq_city_name})
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold">
                      {d.facility_count}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      {d.district_hospital_count}
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold text-[#0F766E]">
                      {d.medical_college_count}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      {d.emergency_24x7_count}
                    </td>
                    <td className="px-2 py-2.5 text-right">{d.icu_count}</td>
                    <td className="px-2 py-2.5 text-right">
                      {d.blood_bank_count}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      {d.mri_or_ct_count}
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold">
                      {d.avg_quality_index}
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold text-amber-800">
                      {d.nearest_medical_college_km !== null
                        ? `${d.nearest_medical_college_km} km`
                        : "—"}
                    </td>
                    <td className="px-2 py-2.5 text-right text-slate-700">
                      {d.nearest_mri_km !== null ? `${d.nearest_mri_km} km` : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      {d.missing_specialties.length === 0 ? (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          All core covered
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-amber-800">
                          {d.missing_specialties.join(", ")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
