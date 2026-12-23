"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  usePlotArea,
  useYAxisScale,
} from "recharts";
import {
  BarChart2,
  Check,
  Info,
  Plus,
  Search,
  Table,
  TrendingUp,
  X,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { estimateForCityCatalog } from "@/lib/costEstimator";
import {
  buildCityMonthlyTrend,
  type TrendWindow,
} from "@/lib/cityTrendSeries";
import { getHomeTowns } from "@/lib/data";
import { haversineDistanceKm } from "@/lib/geo";
import { useLocation } from "@/lib/locationProvider";
import type { AgeBand } from "@/lib/costModel";
import type { HospitalType, RoomType, Treatment } from "@/lib/types";
import { formatInr, formatInrAxis } from "@/components/CostCharts";

const SERIES_PALETTE = [
  "#275636", // Base city - Deep Teal
  "#2563EB", // Blue
  "#D97706", // Amber
  "#7C3AED", // Violet
  "#0284C7", // Sky
  "#EA580C", // Orange
  "#059669", // Emerald
  "#DC2626", // Red
];

interface CityOption {
  slug: string;
  name: string;
  tierLabel: string;
  lat: number;
  lng: number;
}

interface StockCityCostChartsProps {
  baseCityName: string;
  treatment: Treatment;
  hospitalType: HospitalType;
  roomType: RoomType;
  ageBand: AgeBand;
}

function slugifyCity(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Custom Recharts Bar shape that renders a true stock-style candlestick for
 * today's Low..High range + centered Expected ±25% body + Expected tick mark.
 */
function CandlestickBarShape(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: {
    low: number;
    expected: number;
    high: number;
    baseExpected: number;
  };
}) {
  const { x = 0, y = 0, width = 20, height = 0, payload } = props;
  if (!payload || height <= 0) return null;

  const { low, expected, high, baseExpected } = payload;
  const span = Math.max(1, high - low);
  const halfBody = span * 0.25;
  const bodyHigh = Math.min(high, expected + halfBody);
  const bodyLow = Math.max(low, expected - halfBody);

  // `dataKey="rangeBar"` provides [low, high], so y is pixel(high) and y+height is pixel(low)
  const valToY = (val: number) => y + ((high - val) / span) * height;
  const yHigh = y;
  const yLow = y + height;
  const yBodyTop = valToY(bodyHigh);
  const yBodyBottom = valToY(bodyLow);
  const yExpected = valToY(expected);

  const cx = x + width / 2;
  const candleW = Math.min(26, Math.max(12, width * 0.55));
  const bodyH = Math.max(4, yBodyBottom - yBodyTop);

  // Color rule: green when strictly below base city, red when strictly above, teal when equal
  const fillColor =
    expected < baseExpected
      ? "#059669"
      : expected > baseExpected
      ? "#DC2626"
      : "#275636";

  return (
    <g>
      {/* Wick: Low to High */}
      <line
        x1={cx}
        y1={yHigh}
        x2={cx}
        y2={yLow}
        stroke={fillColor}
        strokeWidth={2}
      />
      {/* Wick caps */}
      <line
        x1={cx - 5}
        y1={yHigh}
        x2={cx + 5}
        y2={yHigh}
        stroke={fillColor}
        strokeWidth={1.5}
      />
      <line
        x1={cx - 5}
        y1={yLow}
        x2={cx + 5}
        y2={yLow}
        stroke={fillColor}
        strokeWidth={1.5}
      />
      {/* Body: ±25% of range around expected */}
      <rect
        x={cx - candleW / 2}
        y={yBodyTop}
        width={candleW}
        height={bodyH}
        rx={3}
        fill={fillColor}
        fillOpacity={0.9}
      />
      {/* Marker line at expected cost */}
      <line
        x1={cx - candleW / 2 - 2}
        y1={yExpected}
        x2={cx + candleW / 2 + 2}
        y2={yExpected}
        stroke="#0F172A"
        strokeWidth={2.5}
      />
    </g>
  );
}

const LABEL_HEIGHT = 20;
const LABEL_GAP = 3;

/** Price labels at the right end of each line, moved apart so none covers another. */
function EndLabels({ items }: { items: Array<{ slug: string; value: number; text: string; color: string }> }) {
  const plot = usePlotArea();
  const yScale = useYAxisScale();
  if (!plot || !yScale) return null;
  const step = LABEL_HEIGHT + LABEL_GAP;
  const x = plot.x + plot.width;
  const placed = items
    .map((it) => {
      const y = Number(yScale(it.value));
      return { ...it, y, labelY: y };
    })
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < placed.length; i++) {
    placed[i].labelY = Math.max(placed[i].labelY, placed[i - 1].labelY + step);
  }
  // If the stack runs past the bottom, push it back up.
  let limit = plot.y + plot.height;
  for (let i = placed.length - 1; i >= 0; i--) {
    placed[i].labelY = Math.min(placed[i].labelY, limit);
    limit = placed[i].labelY - step;
  }
  return (
    <g>
      {placed.map((p) => (
        <g key={p.slug}>
          <line x1={x} y1={p.y} x2={x + 10} y2={p.labelY} stroke={p.color} strokeWidth={1.5} />
          <circle cx={x} cy={p.y} r={4} fill={p.color} stroke="#FFFFFF" strokeWidth={1.5} />
          <rect x={x + 10} y={p.labelY - LABEL_HEIGHT / 2} width={74} height={LABEL_HEIGHT} rx={6} fill={p.color} />
          <text x={x + 16} y={p.labelY + 4} fontSize={10} fontWeight={700} fill="#FFFFFF">
            {p.text}
          </text>
        </g>
      ))}
    </g>
  );
}

/**
 * Full-width stock-market-style Multi-City Cost Chart card for /cost ("Across cities"):
 * - Multi-select city picker (all MP cities/towns, max 8, presets Tier 2/Tier 3/Nearby, URL synced)
 * - "Trend" tab (3M/6M/1Y/2Y, Absolute INR / % change, area highlight gradient, crosshair, right-end badges, line toggles)
 * - "Range" tab (Custom Candlestick bar shape: green below base, red above base)
 * - Accessible "View as table" toggle & horizontal scroll safe on mobile
 */
export function StockCityCostCharts({
  baseCityName,
  treatment,
  hospitalType,
  roomType,
  ageBand,
}: StockCityCostChartsProps) {
  const { lang } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { cities: liveCities, towns: liveTowns } = useDataTrust();
  const sharedLoc = useLocation();

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Build unified searchable catalog of ALL MP cities & towns
  const allOptions = useMemo<CityOption[]>(() => {
    const m = new Map<string, CityOption>();
    for (const c of liveCities) {
      const slug = slugifyCity(c.name);
      if (!m.has(slug)) {
        m.set(slug, {
          slug,
          name: c.name,
          tierLabel: c.tier_label || "Y",
          lat: c.lat,
          lng: c.lng,
        });
      }
    }
    const towns = liveTowns.length > 0 ? liveTowns : getHomeTowns();
    for (const tw of towns) {
      const slug = slugifyCity(tw.name);
      if (!m.has(slug)) {
        const isHub =
          tw.name === "Bhopal" ||
          tw.name === "Indore" ||
          tw.name === "Jabalpur";
        m.set(slug, {
          slug,
          name: tw.name,
          tierLabel: isHub ? "Y" : "Z",
          lat: tw.lat,
          lng: tw.lng,
        });
      }
    }
    // Always guarantee at least Bhopal/Indore/Jabalpur
    for (const [name, lat, lng] of [
      ["Bhopal", 23.2599, 77.4126],
      ["Indore", 22.7196, 75.8577],
      ["Jabalpur", 23.1815, 79.9864],
    ] as const) {
      const slug = slugifyCity(name);
      if (!m.has(slug)) {
        m.set(slug, { slug, name, tierLabel: "Y", lat, lng });
      }
    }
    return Array.from(m.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [liveCities, liveTowns]);

  const baseSlug = slugifyCity(baseCityName) || "bhopal";

  // Initial URL-synced multi-city selection (default 5 including base city)
  const urlCmpCities = searchParams.get("cmpCities");
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [hiddenSlugs, setHiddenSlugs] = useState<Set<string>>(new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const pickerRef = useRef<HTMLDivElement>(null);

  const [chartTab, setChartTab] = useState<"trend" | "range">("trend");
  const [rangeWindow, setRangeWindow] = useState<TrendWindow>("1Y");
  const [metricMode, setMetricMode] = useState<"abs" | "pct">("abs");
  const [asTable, setAsTable] = useState(false);
  const [liveOverrides, setLiveOverrides] = useState<
    Record<string, Record<string, number>>
  >({});

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  // Hydrate initial 5 cities (URL param > defaults)
  useEffect(() => {
    if (allOptions.length === 0) return;
    if (urlCmpCities) {
      const req = urlCmpCities
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => allOptions.some((o) => o.slug === s))
        .slice(0, 8);
      if (req.length > 0) {
        if (!req.includes(baseSlug) && allOptions.some((o) => o.slug === baseSlug)) {
          req.unshift(baseSlug);
        }
        setSelectedSlugs(req.slice(0, 8));
        return;
      }
    }
    const defaults = [baseSlug, "indore", "jabalpur", "gwalior", "sagar"].filter(
      (s, i, arr) =>
        arr.indexOf(s) === i && allOptions.some((o) => o.slug === s)
    );
    for (const o of allOptions) {
      if (defaults.length >= 5) break;
      // "Bhopal City" is the same place as Bhopal.
      if (!defaults.includes(o.slug) && !o.slug.endsWith("-city")) defaults.push(o.slug);
    }
    setSelectedSlugs(defaults);
  }, [allOptions, urlCmpCities, baseSlug]);

  // Fetch optional DB price_history series cleanly
  useEffect(() => {
    let active = true;
    setLiveOverrides({});
    const qs = new URLSearchParams({ procedureId: treatment.id, hospitalType, roomType });
    fetch(`/api/cost-trends?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.overrides) {
          setLiveOverrides(json.overrides);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [treatment.id, hospitalType, roomType]);

  const updateSelectedCities = (next: string[]) => {
    const deduped = Array.from(new Set(next)).slice(0, 8);
    setSelectedSlugs(deduped);
    const params = new URLSearchParams(searchParams.toString());
    if (deduped.length > 0) params.set("cmpCities", deduped.join(","));
    else params.delete("cmpCities");
    router.replace(`/cost?${params.toString()}`, { scroll: false });
  };

  // Presets
  const applyPresetTierY = () => {
    const picks = allOptions
      .filter((o) => o.tierLabel === "Y")
      .slice(0, 5)
      .map((o) => o.slug);
    updateSelectedCities([baseSlug, ...picks]);
  };

  const applyPresetTierZ = () => {
    const picks = allOptions
      .filter((o) => o.tierLabel === "Z")
      .slice(0, 4)
      .map((o) => o.slug);
    updateSelectedCities([baseSlug, ...picks]);
  };

  const applyPresetNearby = () => {
    const origin = sharedLoc.coords;
    const sorted = [...allOptions]
      .sort(
        (a, b) =>
          haversineDistanceKm(origin.lat, origin.lng, a.lat, a.lng) -
          haversineDistanceKm(origin.lat, origin.lng, b.lat, b.lng)
      )
      .slice(0, 5)
      .map((o) => o.slug);
    updateSelectedCities([baseSlug, ...sorted]);
  };

  const selectedCityEstimates = useMemo(() => {
    return selectedSlugs
      .map((slug, idx) => {
        const opt = allOptions.find((o) => o.slug === slug);
        if (!opt) return null;
        const est = estimateForCityCatalog({
          cityName: opt.name,
          tierLabel: opt.tierLabel,
          treatmentId: treatment.id,
          hospitalType,
          roomType,
          ageBand,
          treatmentOverride: treatment,
        });
        if (!est) return null;
        return {
          ...opt,
          ...est,
          color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
          isBase: slug === baseSlug,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [
    selectedSlugs,
    allOptions,
    treatment,
    hospitalType,
    roomType,
    ageBand,
    baseSlug,
  ]);

  const baseExpectedCost = useMemo(() => {
    const b = selectedCityEstimates.find((c) => c.isBase);
    return b?.expected ?? selectedCityEstimates[0]?.expected ?? 0;
  }, [selectedCityEstimates]);

  // Trend series data
  const trendData = useMemo(() => {
    return buildCityMonthlyTrend({
      cities: selectedCityEstimates.map((c) => ({
        slug: c.slug,
        cityName: c.name,
        expectedInr: c.expected,
      })),
      treatmentId: treatment.id,
      hospitalType,
      roomType,
      window: rangeWindow,
      liveOverrides,
    });
  }, [
    selectedCityEstimates,
    treatment.id,
    hospitalType,
    roomType,
    rangeWindow,
    liveOverrides,
  ]);

  // Candlestick Range data
  const rangeData = useMemo(() => {
    return selectedCityEstimates.map((c) => ({
      city: c.name,
      slug: c.slug,
      tierLabel: c.tierLabel,
      isTierFallback: c.isTierFallback,
      low: c.low,
      expected: c.expected,
      high: c.high,
      baseExpected: baseExpectedCost,
      rangeBar: [c.low, c.high] as [number, number],
    }));
  }, [selectedCityEstimates, baseExpectedCost]);

  const rangeYDomain = useMemo(() => {
    if (rangeData.length === 0) return [0, 10000] as [number, number];
    const minL = Math.min(...rangeData.map((d) => d.low));
    const maxH = Math.max(...rangeData.map((d) => d.high));
    return [Math.max(0, Math.floor(minL * 0.85)), Math.ceil(maxH * 1.1)] as [
      number,
      number,
    ];
  }, [rangeData]);

  const filteredPickerOptions = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = !q
      ? allOptions.slice(0, 20)
      : allOptions.filter(
          (o) =>
            o.name.toLowerCase().includes(q) ||
            o.tierLabel.toLowerCase() === q
        );
    return list.slice(0, 25);
  }, [allOptions, pickerQuery]);

  const activeSeries = selectedCityEstimates.filter(
    (c) => !hiddenSlugs.has(c.slug)
  );
  const highlightedCity =
    activeSeries.find((c) => c.isBase) ?? activeSeries[0] ?? null;

  if (!mounted) {
    return <div className="h-96 w-full animate-pulse rounded-2xl bg-slate-100" />;
  }

  return (
    <section
      aria-label={
        lang === "hi"
          ? "शहरवार लागत रुझान व सीमा चार्ट"
          : "Across-city cost trends and range chart"
      }
      className="w-full space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      {/* Top Bar: Title + Searchable Multi-City Picker + Presets */}
      <div className="space-y-3 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
              {lang === "hi"
                ? "शहरों के बीच लागत रुझान और आज की सीमा"
                : "City Cost Trends & Today's Estimate Range"}
            </h2>
            <p className="text-xs text-slate-500">
              {treatment.name} · {hospitalType} · {roomType}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={applyPresetTierY}
              className="rounded-xl border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-[11px] font-bold text-brand-700 hover:bg-brand-100"
            >
              Major cities (Y)
            </button>
            <button
              type="button"
              onClick={applyPresetTierZ}
              className="rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
            >
              District towns (Z)
            </button>
            <button
              type="button"
              onClick={applyPresetNearby}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
            >
              Nearby
            </button>
          </div>
        </div>

        {/* Multi-select chips + searchable dropdown */}
        <div className="flex flex-wrap items-center gap-2" ref={pickerRef}>
          {selectedCityEstimates.map((c) => {
            const isHidden = hiddenSlugs.has(c.slug);
            return (
              <div
                key={c.slug}
                className={`inline-flex items-center gap-1.5 rounded-full border py-1 pl-2.5 pr-2 text-xs font-semibold transition ${
                  isHidden
                    ? "border-slate-200 bg-slate-100 text-slate-400"
                    : "border-slate-200 bg-white text-slate-900 shadow-2xs"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setHiddenSlugs((prev) => {
                      const next = new Set(prev);
                      if (next.has(c.slug)) next.delete(c.slug);
                      else if (next.size < selectedCityEstimates.length - 1)
                        next.add(c.slug);
                      return next;
                    })
                  }
                  title="Toggle visibility on chart"
                  className="inline-flex items-center gap-1.5"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  <span>{c.name}</span>
                </button>
                {c.isTierFallback && (
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                    tier-level estimate
                  </span>
                )}
                {selectedCityEstimates.length > 1 && !c.isBase && (
                  <button
                    type="button"
                    aria-label={`Remove ${c.name}`}
                    onClick={() =>
                      updateSelectedCities(
                        selectedSlugs.filter((s) => s !== c.slug)
                      )
                    }
                    className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}

          {selectedSlugs.length < 8 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setPickerOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-brand-700 px-3 py-1 text-xs font-bold text-brand-700 hover:bg-brand-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {lang === "hi"
                    ? `शहर जोड़ें (${selectedSlugs.length}/8)`
                    : `Add city (${selectedSlugs.length}/8)`}
                </span>
              </button>

              {pickerOpen && (
                <div className="absolute left-0 top-full z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={pickerQuery}
                      onChange={(e) => setPickerQuery(e.target.value)}
                      placeholder="Search any MP city/town..."
                      autoFocus
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2 text-xs text-slate-900"
                    />
                  </div>
                  <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto text-xs">
                    {filteredPickerOptions.map((opt) => {
                      const chosen = selectedSlugs.includes(opt.slug);
                      return (
                        <li key={opt.slug}>
                          <button
                            type="button"
                            onClick={() => {
                              if (!chosen) {
                                updateSelectedCities([
                                  ...selectedSlugs,
                                  opt.slug,
                                ]);
                              }
                              setPickerOpen(false);
                              setPickerQuery("");
                            }}
                            className={`flex w-full items-center justify-between px-2.5 py-2 text-left hover:bg-slate-50 ${
                              chosen ? "font-bold text-brand-700" : ""
                            }`}
                          >
                            <span>
                              {opt.name}{" "}
                              <span className="text-[10px] text-slate-400">
                                Tier {opt.tierLabel}
                              </span>
                            </span>
                            {chosen && <Check className="h-3.5 w-3.5" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Controls Bar: Tabs (Trend | Range), Window (3M/6M/1Y/2Y), Abs/% toggle, View as table */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="City chart mode"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold"
        >
          <button
            type="button"
            role="tab"
            aria-selected={chartTab === "trend"}
            onClick={() => setChartTab("trend")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
              chartTab === "trend"
                ? "bg-white text-brand-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>{lang === "hi" ? "रुझान (Trend)" : "Trend"}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={chartTab === "range"}
            onClick={() => setChartTab("range")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
              chartTab === "range"
                ? "bg-white text-brand-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BarChart2 className="h-3.5 w-3.5" />
            <span>{lang === "hi" ? "सीमा (Range)" : "Range"}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {chartTab === "trend" && !asTable && (
            <>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 font-bold">
                {(["3M", "6M", "1Y", "2Y"] as TrendWindow[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setRangeWindow(w)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      rangeWindow === w
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 font-bold">
                <button
                  type="button"
                  onClick={() => setMetricMode("abs")}
                  className={`rounded-lg px-2.5 py-1 ${
                    metricMode === "abs"
                      ? "bg-brand-700 text-white"
                      : "text-slate-600"
                  }`}
                >
                  {lang === "hi" ? "₹ राशि" : "Absolute ₹"}
                </button>
                <button
                  type="button"
                  onClick={() => setMetricMode("pct")}
                  className={`rounded-lg px-2.5 py-1 ${
                    metricMode === "pct"
                      ? "bg-brand-700 text-white"
                      : "text-slate-600"
                  }`}
                >
                  {lang === "hi" ? "% बदलाव" : "% change"}
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            aria-pressed={asTable}
            onClick={() => setAsTable((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold ${
              asTable
                ? "border-brand-700 bg-brand-50 text-brand-700"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Table className="h-3.5 w-3.5" />
            <span>
              {asTable
                ? lang === "hi"
                  ? "चार्ट देखें"
                  : "View as chart"
                : lang === "hi"
                ? "तालिका देखें"
                : "View as table"}
            </span>
          </button>
        </div>
      </div>

      {/* VIEW AS TABLE */}
      {asTable ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">City</th>
                <th className="px-3.5 py-2.5 font-semibold">Tier / Estimate Basis</th>
                <th className="px-3.5 py-2.5 text-right font-semibold">Low</th>
                <th className="px-3.5 py-2.5 text-right font-semibold">Expected cost</th>
                <th className="px-3.5 py-2.5 text-right font-semibold">High</th>
                <th className="px-3.5 py-2.5 text-right font-semibold">vs Base City</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {selectedCityEstimates.map((c) => {
                const diff = c.expected - baseExpectedCost;
                return (
                  <tr key={c.slug}>
                    <td className="px-3.5 py-2.5 font-bold text-slate-900">
                      {c.name}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600">
                      Tier {c.tierLabel} ·{" "}
                      {c.isTierFallback ? "tier-level estimate" : "city factor"}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-slate-700">
                      {formatInr(c.low)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-extrabold text-slate-900">
                      {formatInr(c.expected)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-slate-700">
                      {formatInr(c.high)}
                    </td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-bold ${
                        diff < 0
                          ? "text-emerald-700"
                          : diff > 0
                          ? "text-red-600"
                          : "text-slate-600"
                      }`}
                    >
                      {diff === 0
                        ? "Base"
                        : `${diff > 0 ? "+" : "−"}${formatInr(Math.abs(diff))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : chartTab === "trend" ? (
        /* TAB A: STOCK-STYLE MULTI-LINE TREND CHART */
        <div className="space-y-3">
          <div className="w-full overflow-x-auto pb-2">
            <div className="h-80 min-w-[540px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={trendData}
                  margin={{ top: 14, right: 88, left: 6, bottom: 8 }}
                >
                  <defs>
                    {highlightedCity && (
                      <linearGradient
                        id="stockHighlightGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor={highlightedCity.color}
                          stopOpacity={0.22}
                        />
                        <stop
                          offset="95%"
                          stopColor={highlightedCity.color}
                          stopOpacity={0.01}
                        />
                      </linearGradient>
                    )}
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E2E8F0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="monthLabel"
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                    tickFormatter={(v) =>
                      metricMode === "pct"
                        ? `${v > 0 ? "+" : ""}${v}%`
                        : formatInrAxis(v)
                    }
                  />
                  <Tooltip
                    cursor={{
                      stroke: "#0F172A",
                      strokeWidth: 1,
                      strokeDasharray: "4 4",
                    }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-xs">
                          <div className="mb-1.5 font-extrabold text-slate-900">
                            {label} ·{" "}
                            <span className="font-medium text-slate-500">
                              {lang === "hi" ? "अपेक्षित लागत" : "Expected cost"}
                            </span>
                          </div>
                          <div className="space-y-1">
                            {payload.map((entry) => {
                              const rawKey = String(entry.dataKey ?? "").replace(
                                /_pct$/,
                                ""
                              );
                              const cityMeta = selectedCityEstimates.find(
                                (c) => c.slug === rawKey
                              );
                              const formattedVal =
                                metricMode === "pct"
                                  ? `${Number(entry.value) > 0 ? "+" : ""}${entry.value}%`
                                  : formatInr(Number(entry.value ?? 0));
                              return (
                                <div
                                  key={rawKey}
                                  className="flex items-center justify-between gap-4"
                                >
                                  <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: entry.color }}
                                    />
                                    {cityMeta?.name ?? entry.name}
                                  </span>
                                  <span className="font-extrabold text-slate-900">
                                    {formattedVal}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }}
                  />

                  {highlightedCity && (
                    <Area
                      type="monotone"
                      dataKey={
                        metricMode === "pct"
                          ? `${highlightedCity.slug}_pct`
                          : highlightedCity.slug
                      }
                      name={highlightedCity.name}
                      stroke="none"
                      fill="url(#stockHighlightGrad)"
                      legendType="none"
                      tooltipType="none"
                      isAnimationActive={false}
                    />
                  )}

                  {activeSeries.map((c) => {
                    const key = metricMode === "pct" ? `${c.slug}_pct` : c.slug;
                    return (
                      <Line
                        key={c.slug}
                        type="monotone"
                        dataKey={key}
                        name={c.name}
                        stroke={c.color}
                        strokeWidth={c.isBase ? 3 : 2}
                        isAnimationActive={false}
                        dot={false}
                        activeDot={{ r: 5 }}
                      />
                    );
                  })}
                  <EndLabels
                    items={activeSeries.map((c) => {
                      const last = trendData[trendData.length - 1];
                      const value = Number(last?.[metricMode === "pct" ? `${c.slug}_pct` : c.slug] ?? 0);
                      return {
                        slug: c.slug,
                        value,
                        color: c.color,
                        text: metricMode === "pct" ? `${value > 0 ? "+" : ""}${value}%` : formatInr(value),
                      };
                    })}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs font-semibold text-amber-950">
            <span className="inline-flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-amber-700" />
              {lang === "hi"
                ? "मॉडल आधारित रुझान, वास्तविक बाज़ार डेटा नहीं।"
                : "Modeled trend, not real market data."}
            </span>
            <span className="text-[11px] font-normal text-amber-900">
              {lang === "hi"
                ? "ऊपर शहर चिप्स पर क्लिक करके लाइन दिखाएं/छुपाएं।"
                : "Click city chips above to toggle individual lines."}
            </span>
          </div>
        </div>
      ) : (
        /* TAB B: TODAY'S ESTIMATE CANDLESTICK RANGE CHART */
        <div className="space-y-3">
          <div className="w-full overflow-x-auto pb-2">
            <div className="h-80 min-w-[520px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={rangeData}
                  margin={{ top: 18, right: 20, left: 10, bottom: 12 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E2E8F0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="city"
                    tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={rangeYDomain}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                    tickFormatter={(v) =>
                      formatInrAxis(v)
                    }
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as (typeof rangeData)[number];
                      return (
                        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-xl space-y-1">
                          <div className="font-extrabold text-slate-900">
                            {pt.city}{" "}
                            <span className="font-normal text-slate-500">
                              (Tier {pt.tierLabel})
                            </span>
                          </div>
                          {pt.isTierFallback && (
                            <div className="text-[10px] font-semibold text-amber-800">
                              Tier-level estimate
                            </div>
                          )}
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-600">High</span>
                            <span className="font-bold">{formatInr(pt.high)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-600">Expected cost</span>
                            <span className="font-extrabold text-brand-700">
                              {formatInr(pt.expected)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-600">Low</span>
                            <span className="font-bold">{formatInr(pt.low)}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="rangeBar"
                    shape={<CandlestickBarShape />}
                    maxBarSize={42}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Candlestick Color Legend + "Estimates, not quotes" */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="h-3 w-3 rounded-xs bg-emerald-600" />
                {lang === "hi" ? "आधार शहर से कम" : "Below base city"}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="h-3 w-3 rounded-xs bg-brand-700" />
                {lang === "hi" ? "चयनित आधार शहर" : "Base city"}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="h-3 w-3 rounded-xs bg-red-600" />
                {lang === "hi" ? "आधार शहर से अधिक" : "Above base city"}
              </span>
            </div>
            <span className="font-bold text-slate-600">
              {lang === "hi"
                ? "अनुमान मात्र, अंतिम कोटेशन नहीं।"
                : "Estimates, not quotes"}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
