"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BookmarkPlus,
  Building2,
  Check,
  ChevronDown,
  Cpu,
  Info,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { getAllTreatments } from "@/lib/data";
import { useDataTrust } from "@/lib/dataProvider";
import { useLang } from "@/lib/i18n";
import { estimate, type CostEstimationOutput } from "@/lib/costEstimator";
import type { AgeBand } from "@/lib/costModel";
import type { City, HospitalType, RoomType, Treatment } from "@/lib/types";
import {
  CityComparisonChart,
  CostBreakdownDonut,
  formatInr,
} from "@/components/CostCharts";
import { AsliKharchaCompactCard } from "@/components/AsliKharchaCompactCard";
import { SensitiveCareBanner } from "@/components/SensitiveCareBanner";

const CITIES: City[] = ["Bhopal", "Indore", "Jabalpur"];
const HOSPITAL_TYPES: HospitalType[] = ["government", "trust", "private"];
const ROOM_TYPES: RoomType[] = ["general", "semi-private", "private"];
const AGE_BANDS: AgeBand[] = ["0-17", "18-35", "36-55", "56+"];

function CostEstimatorContent() {
  const { lang, t } = useLang();
  const cp = t.costPage;
  const { facilities: liveFacilities, treatments: liveTreatments } =
    useDataTrust();
  const searchParams = useSearchParams();
  const treatments = useMemo(
    () => (liveTreatments.length > 0 ? liveTreatments : getAllTreatments()),
    [liveTreatments]
  );

  const urlTreatmentId = searchParams.get("treatment");
  const urlCity = searchParams.get("city") as City | null;
  const urlHospitalType = searchParams.get("hospitalType") as HospitalType | null;
  const urlRoomType = searchParams.get("roomType") as RoomType | null;

  // Form State
  const [treatmentId, setTreatmentId] = useState<string>(
    urlTreatmentId && treatments.some((tr) => tr.id === urlTreatmentId)
      ? urlTreatmentId
      : treatments[3]?.id ?? "trt-04"
  ); // Default: Laparoscopic Appendectomy

  const [city, setCity] = useState<City>(
    urlCity && CITIES.includes(urlCity) ? urlCity : "Bhopal"
  );
  const [hospitalType, setHospitalType] = useState<HospitalType>(
    urlHospitalType && HOSPITAL_TYPES.includes(urlHospitalType)
      ? urlHospitalType
      : "private"
  );
  const [roomType, setRoomType] = useState<RoomType>(
    urlRoomType && ROOM_TYPES.includes(urlRoomType)
      ? urlRoomType
      : "semi-private"
  );
  const [ageBand, setAgeBand] = useState<AgeBand>("18-35");

  useEffect(() => {
    if (urlTreatmentId && treatments.some((tr) => tr.id === urlTreatmentId)) {
      setTreatmentId(urlTreatmentId);
    }
    if (urlCity && CITIES.includes(urlCity)) {
      setCity(urlCity);
    }
    if (urlHospitalType && HOSPITAL_TYPES.includes(urlHospitalType)) {
      setHospitalType(urlHospitalType);
    }
    if (urlRoomType && ROOM_TYPES.includes(urlRoomType)) {
      setRoomType(urlRoomType);
    }
  }, [urlTreatmentId, urlCity, urlHospitalType, urlRoomType, treatments]);

  // Searchable treatment dropdown state
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Estimation Result State
  const [result, setResult] = useState<CostEstimationOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedStub, setSavedStub] = useState(false);

  const selectedTreatment: Treatment | undefined = useMemo(
    () => treatments.find((tr) => tr.id === treatmentId),
    [treatments, treatmentId]
  );

  const filteredTreatments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return treatments;
    return treatments.filter(
      (tr) =>
        tr.name.toLowerCase().includes(q) ||
        tr.specialty.toLowerCase().includes(q)
    );
  }, [treatments, searchTerm]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const runEstimate = useCallback(
    async (params: {
      treatmentId: string;
      city: City;
      hospitalType: HospitalType;
      roomType: RoomType;
      ageBand: AgeBand;
    }) => {
      setLoading(true);
      setError(null);
      setSavedStub(false);
      try {
        const res = await fetch("/api/estimate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        if (!res.ok) {
          throw new Error("Failed to compute estimate");
        }
        const data = (await res.json()) as CostEstimationOutput;
        setResult(data);
      } catch {
        // Offline / slow-network fallback: run pure TypeScript ML inference directly in the browser
        try {
          const localData = estimate({
            ...params,
            treatmentOverride: treatments.find(
              (tr) => tr.id === params.treatmentId
            ),
          });
          setResult(localData);
        } catch {
          setError("Could not calculate estimate. Please try again.");
        }
      } finally {
        setLoading(false);
      }
    },
    [treatments]
  );

  // Run initial estimate and re-run cleanly whenever inputs change
  useEffect(() => {
    runEstimate({ treatmentId, city, hospitalType, roomType, ageBand });
  }, [runEstimate, treatmentId, city, hospitalType, roomType, ageBand]);

  const breakdownRows = useMemo(() => {
    if (!result) return [];
    const b = result.treatment.breakdown;
    const it = result.itemized;
    return [
      {
        key: "consultation" as const,
        name: cp.breakdownLabels.consultation,
        pct: b.consultation,
        value: it.consultation,
      },
      {
        key: "diagnostics" as const,
        name: cp.breakdownLabels.diagnostics,
        pct: b.diagnostics,
        value: it.diagnostics,
      },
      {
        key: "procedure" as const,
        name: cp.breakdownLabels.procedure,
        pct: b.procedure,
        value: it.procedure,
      },
      {
        key: "medicines" as const,
        name: cp.breakdownLabels.medicines,
        pct: b.medicines,
        value: it.medicines,
      },
      {
        key: "followUp" as const,
        name: cp.breakdownLabels.followUp,
        pct: b.followUp,
        value: it.followUp,
      },
    ];
  }, [result, cp]);

  const cityChartData = useMemo(() => {
    if (!result) return [];
    return result.cityComparison.map((item) => ({
      city: item.city,
      label: cp.cities[item.city],
      mlEstimate: item.mlEstimate,
      isSelected: item.city === result.input.city,
    }));
  }, [result, cp]);

  return (
    <div className="space-y-6">
      {/* Visible Medical Disclaimer */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <span>{t.disclaimer}</span>
      </div>

      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1 text-xs font-semibold text-[#0F766E] ring-1 ring-teal-200">
          <Cpu className="h-3.5 w-3.5" />
          <span>{cp.badge}</span>
          {result && (
            <span className="text-slate-500">
              · R² {result.modelMetrics.r2Inr.toFixed(2)}
            </span>
          )}
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {cp.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
          {cp.subtitle}
        </p>
      </div>

      {/* Main Grid: Configuration Form + Results */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Input Form */}
        <section className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-5 h-fit">
          <h2 className="text-lg font-bold text-slate-900">{cp.formTitle}</h2>

          {/* Searchable Treatment Dropdown */}
          <div className="space-y-1.5" ref={dropdownRef}>
            <label className="block text-sm font-semibold text-slate-700">
              {cp.treatmentLabel}
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-slate-900 transition-colors hover:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              >
                <div className="min-w-0">
                  <span className="block truncate font-semibold">
                    {selectedTreatment?.name}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {selectedTreatment?.specialty}
                  </span>
                </div>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
              </button>

              {dropdownOpen && (
                <div className="absolute z-30 mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder={cp.treatmentSearchPlaceholder}
                      autoFocus
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {filteredTreatments.length === 0 ? (
                      <li className="px-3 py-4 text-center text-xs text-slate-500">
                        {cp.noTreatmentMatch}
                      </li>
                    ) : (
                      filteredTreatments.map((tr) => {
                        const active = tr.id === treatmentId;
                        return (
                          <li key={tr.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setTreatmentId(tr.id);
                                setDropdownOpen(false);
                                setSearchTerm("");
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                                active
                                  ? "bg-teal-50 text-[#0F766E] font-semibold"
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
                                <Check className="h-4 w-4 shrink-0 text-[#0F766E]" />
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
            {selectedTreatment && (
              <p className="text-xs text-slate-500">
                {cp.stayDaysLabel}:{" "}
                <span className="font-semibold text-slate-700">
                  {selectedTreatment.typicalStayDays === 0
                    ? cp.outpatientLabel
                    : `${selectedTreatment.typicalStayDays} ${cp.daysUnit}`}
                </span>
              </p>
            )}
          </div>

          {/* City Selector */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">
              {cp.cityLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {CITIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCity(c)}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                    city === c
                      ? "border-[#0F766E] bg-[#0F766E] text-white shadow-sm"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50/50"
                  }`}
                >
                  {cp.cities[c]}
                </button>
              ))}
            </div>
          </div>

          {/* Hospital Category Selector */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">
              {cp.hospitalTypeLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {HOSPITAL_TYPES.map((ht) => (
                <button
                  key={ht}
                  type="button"
                  onClick={() => setHospitalType(ht)}
                  className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-semibold sm:text-sm transition-colors ${
                    hospitalType === ht
                      ? "border-[#0F766E] bg-[#0F766E] text-white shadow-sm"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50/50"
                  }`}
                >
                  {cp.hospitalTypes[ht]}
                </button>
              ))}
            </div>
          </div>

          {/* Room Category Selector */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">
              {cp.roomTypeLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ROOM_TYPES.map((rt) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => setRoomType(rt)}
                  className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-semibold sm:text-sm transition-colors ${
                    roomType === rt
                      ? "border-[#0F766E] bg-[#0F766E] text-white shadow-sm"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50/50"
                  }`}
                >
                  {cp.roomTypes[rt]}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Patient Age Band */}
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">
              {cp.ageBandLabel}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {AGE_BANDS.map((ab) => (
                <button
                  key={ab}
                  type="button"
                  onClick={() => setAgeBand(ab)}
                  className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-semibold sm:text-sm transition-colors ${
                    ageBand === ab
                      ? "border-[#0F766E] bg-teal-50 text-[#0F766E] ring-1 ring-[#0F766E]"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {ab}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() =>
              runEstimate({ treatmentId, city, hospitalType, roomType, ageBand })
            }
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#115E59] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            <span>{loading ? cp.calculating : cp.estimateBtn}</span>
          </button>
        </section>

        {/* Right: Results Column */}
        <div className="space-y-6 lg:col-span-7">
          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
              {error}
            </div>
          )}

          {result && (
            <>
              {result.treatment.sensitive && <SensitiveCareBanner />}

              {/* Hero Total Range & Confidence Meter */}
              <section className="rounded-2xl border border-teal-200/80 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                      {cp.estimatedRangeTitle} (±{result.range.bandPercent}%)
                    </p>
                    <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                      {formatInr(result.range.low)} –{" "}
                      {formatInr(result.range.high)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                      <span className="rounded-xl bg-teal-50 px-3 py-1.5 font-semibold text-[#0F766E]">
                        {cp.mlEstimateLabel}: {formatInr(result.mlEstimate)}
                      </span>
                      <span className="rounded-xl bg-slate-100 px-3 py-1.5 font-medium text-slate-700">
                        {cp.formulaBaselineLabel}:{" "}
                        {formatInr(result.formulaBaseline)}
                      </span>
                    </div>
                    {liveFacilities
                      .filter((h) =>
                        h.hospitalReportedOverrides?.some(
                          (o) =>
                            o.procedureId === treatmentId &&
                            o.roomType === roomType
                        )
                      )
                      .slice(0, 2)
                      .map((h) => {
                        const ov = h.hospitalReportedOverrides!.find(
                          (o) =>
                            o.procedureId === treatmentId &&
                            o.roomType === roomType
                        )!;
                        return (
                          <div
                            key={h.id}
                            className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-slate-800"
                          >
                            <span className="rounded-full bg-[#0F766E] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                              Hospital-reported
                            </span>
                            <span className="font-semibold">{h.name}:</span>
                            <span className="font-extrabold text-[#0F766E]">
                              {formatInr(ov.priceLow)} – {formatInr(ov.priceHigh)}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Confidence Meter */}
                <div className="mt-6 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-800">
                      {cp.confidenceTitle}:{" "}
                      <span className="text-[#0F766E]">
                        {result.confidencePercent}%
                      </span>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        result.confidenceLabel === "High"
                          ? "bg-emerald-100 text-emerald-800"
                          : result.confidenceLabel === "Moderate"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {cp.confidenceLevels[result.confidenceLabel]}
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        result.confidenceLabel === "High"
                          ? "bg-[#0F766E]"
                          : result.confidenceLabel === "Moderate"
                          ? "bg-amber-500"
                          : "bg-rose-500"
                      }`}
                      style={{ width: `${result.confidencePercent}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    {cp.supportPrefix} {result.comboSupportCount}{" "}
                    {cp.supportSuffix}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        window.localStorage.setItem(
                          "sehat_pending_plan",
                          JSON.stringify({
                            treatmentId: result.treatment.id,
                            city,
                            roomType,
                            estimatedCost: result.range.high,
                            savedAt: new Date().toISOString(),
                          })
                        );
                      } catch {
                        // Ignore storage errors
                      }
                      setSavedStub(true);
                    }}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-[#0F766E]/40 hover:bg-teal-50/40"
                  >
                    <BookmarkPlus className="h-4 w-4 text-[#0F766E]" />
                    <span>{cp.savePlanBtn}</span>
                  </button>

                  <Link
                    href={`/hospitals?treatment=${encodeURIComponent(
                      result.treatment.id
                    )}`}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#115E59]"
                  >
                    <Building2 className="h-4 w-4" />
                    <span>{cp.findHospitalsBtn}</span>
                  </Link>
                </div>

                {savedStub && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-[#0F766E] ring-1 ring-teal-200">
                    <span>{cp.savedStubNotice}</span>
                    <Link
                      href="/plan"
                      className="font-bold underline hover:text-[#115E59]"
                    >
                      {t.upcomingBanner.openPlan} →
                    </Link>
                  </div>
                )}

                <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <span>{cp.sourceNote}</span>
                </p>
              </section>

              {/* Embedded Asli Kharcha Compact Card */}
              <AsliKharchaCompactCard treatmentId={result.treatment.id} />

              {/* Itemized Breakdown Table + Recharts Donut */}
              <section className="grid gap-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm md:grid-cols-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {cp.itemizedTitle}
                  </h2>
                  <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2.5">{cp.componentCol}</th>
                          <th className="px-2 py-2.5 text-right">
                            {cp.shareCol}
                          </th>
                          <th className="px-3.5 py-2.5 text-right">
                            {cp.amountCol}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {breakdownRows.map((row) => (
                          <tr key={row.key}>
                            <td className="px-3.5 py-2.5 font-medium text-slate-700">
                              {row.name}
                            </td>
                            <td className="px-2 py-2.5 text-right text-xs text-slate-500">
                              {row.pct}%
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-semibold text-slate-900">
                              {formatInr(row.value)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h2 className="mb-4 text-base font-bold text-slate-900">
                    {cp.breakdownChartTitle}
                  </h2>
                  <CostBreakdownDonut data={breakdownRows} />
                </div>
              </section>

              {/* Possible Extra Costs Card */}
              <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  {cp.hiddenCostsTitle}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {cp.hiddenCostsSub}
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {result.hiddenCosts.map((hc) => (
                    <div
                      key={hc.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-800">
                          {lang === "hi" ? hc.labelHi : hc.labelEn}
                        </span>
                        <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          {hc.probabilityPct}% {cp.probabilityLabel}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-bold text-[#0F766E]">
                        + {formatInr(hc.estimatedAmount)}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Explainable AI + Cross-City Bar Chart */}
              <div className="grid gap-6 md:grid-cols-2">
                {/* Why This Estimate? (Feature Importances) */}
                <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-[#0F766E]" />
                    <h2 className="text-base font-bold text-slate-900">
                      {cp.xaiTitle}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{cp.xaiSub}</p>

                  <div className="mt-4 space-y-3">
                    {result.featureImportances.slice(0, 5).map((fi) => {
                      const label =
                        cp.featureLabels[
                          fi.key as keyof typeof cp.featureLabels
                        ] ?? fi.key;
                      return (
                        <div key={fi.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">
                              {label}
                            </span>
                            <span className="font-bold text-slate-900">
                              {fi.importancePct.toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#0F766E]"
                              style={{
                                width: `${Math.min(100, fi.importancePct)}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Cross-City Comparison Mini Bar Chart */}
                <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                  <h2 className="text-base font-bold text-slate-900">
                    {cp.cityCompareTitle}
                  </h2>
                  <p className="mt-1 mb-3 text-xs text-slate-600">
                    {cp.cityCompareSub}
                  </p>
                  <CityComparisonChart data={cityChartData} />
                </section>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CostEstimatorPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      }
    >
      <CostEstimatorContent />
    </Suspense>
  );
}
