"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Check,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Info,
  Map as MapIcon,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { PhoneFold } from "@/components/PhoneFold";
import ProvenanceBadge from "@/components/ProvenanceBadge";
import {
  buildCityComparisonCsv,
  generateKeyTakeaways,
  type CityCompletenessRow,
  type CityPriceIndexRow,
  type CityServiceDistanceRow,
  type CitySpecialtyRow,
  type CityStatsRow,
} from "@/lib/insights";

const CityInsightsCharts = dynamic(
  () => import("@/components/CityInsightsCharts"),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white"
          />
        ))}
      </div>
    ),
  }
);

const InsightsMap = dynamic(() => import("@/components/InsightsMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[360px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
  ),
});

interface TierBucket {
  bucket: string;
  cities: number;
  facilities: number;
  avgQualityIndex: number;
  avgModeledMid: number;
  avgHbpRef: number;
}

interface DistrictRow {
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

interface InsightsApiResponse {
  mode: "live" | "snapshot";
  exportedAt: string | null;
  cityStats: CityStatsRow[];
  specialtyCoverage: CitySpecialtyRow[];
  serviceDistances: CityServiceDistanceRow[];
  priceIndex: CityPriceIndexRow[];
  completeness: CityCompletenessRow[];
  tierComparison: TierBucket[];
  districts: DistrictRow[];
}

export default function InsightsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-8">
          <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-96 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      }
    >
      <InsightsContent />
    </Suspense>
  );
}

function InsightsContent() {
  const { lang } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState<InsightsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [baseCitySlug, setBaseCitySlug] = useState("bhopal");
  const [searchTerm, setSearchTerm] = useState("");
  const [normalized, setNormalized] = useState(false);
  const [tierView, setTierView] = useState(false);
  const [rewrittenTakeaways, setRewrittenTakeaways] = useState<
    Record<string, string>
  >({});
  const [rewriting, setRewriting] = useState(false);
  const [rewriteSource, setRewriteSource] = useState<"rules" | "gemini">("rules");
  const [showDistrictMatrix, setShowDistrictMatrix] = useState(false);

  const facilitiesChartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/insights")
      .then((r) => r.json())
      .then((d: InsightsApiResponse) => {
        if (!active) return;
        setData(d);

        const paramCities = searchParams.get("cities");
        if (paramCities) {
          const requested = paramCities
            .split(",")
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 6);
          const valid = requested.filter((slug) =>
            d.cityStats.some((c) => c.slug === slug)
          );
          if (valid.length > 0) {
            setBaseCitySlug(valid[0]);
            setSelectedSlugs(valid);
            setLoading(false);
            return;
          }
        }

        // Sensible default: Bhopal + Indore + Jabalpur + 1 Tier Z district town
        const bhopal = d.cityStats.find((c) => c.slug === "bhopal")?.slug;
        const indore = d.cityStats.find((c) => c.slug === "indore")?.slug;
        const jabalpur = d.cityStats.find((c) => c.slug === "jabalpur")?.slug;
        const tierZ = d.cityStats.find((c) => c.tier_label === "Z")?.slug;
        const init = [bhopal, indore, jabalpur, tierZ].filter(
          (v): v is string => Boolean(v)
        );
        if (bhopal) setBaseCitySlug(bhopal);
        setSelectedSlugs(init.length > 0 ? init : d.cityStats.slice(0, 3).map((c) => c.slug));
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [searchParams]);

  const updateUrlSlugs = (nextSlugs: string[]) => {
    const capped = Array.from(new Set(nextSlugs)).slice(0, 6);
    setSelectedSlugs(capped);
    const params = new URLSearchParams(searchParams.toString());
    if (capped.length > 0) params.set("cities", capped.join(","));
    else params.delete("cities");
    router.replace(`/insights?${params.toString()}`, { scroll: false });
  };

  const cityBySlug = useMemo(() => {
    const m = new Map<string, CityStatsRow>();
    for (const c of data?.cityStats ?? []) m.set(c.slug, c);
    return m;
  }, [data]);

  const distancesByCityId = useMemo(() => {
    const m = new Map<string, CityServiceDistanceRow>();
    for (const d of data?.serviceDistances ?? []) m.set(d.city_id, d);
    return m;
  }, [data]);

  const completenessByCityId = useMemo(() => {
    const m = new Map<string, CityCompletenessRow>();
    for (const c of data?.completeness ?? []) m.set(c.city_id, c);
    return m;
  }, [data]);

  const specialtyCountsByCity = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of data?.specialtyCoverage ?? []) {
      m.set(s.city_id, (m.get(s.city_id) ?? 0) + 1);
    }
    return m;
  }, [data]);

  const selectedCities = useMemo(() => {
    return selectedSlugs
      .map((s) => cityBySlug.get(s))
      .filter((c): c is CityStatsRow => Boolean(c));
  }, [selectedSlugs, cityBySlug]);

  const selectedCityIds = useMemo(
    () => new Set(selectedCities.map((c) => c.city_id)),
    [selectedCities]
  );

  // Typeahead search matches
  const searchMatches = useMemo(() => {
    const list = data?.cityStats ?? [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list.slice(0, 10);
    return list
      .filter(
        (c) =>
          c.city_name.toLowerCase().includes(q) ||
          c.district_name.toLowerCase().includes(q) ||
          c.tier_label.toLowerCase() === q
      )
      .slice(0, 15);
  }, [data, searchTerm]);

  // Quick-add presets
  const applyPresetTierY = () => {
    const base = cityBySlug.get(baseCitySlug) ?? data?.cityStats[0];
    const topY = (data?.cityStats ?? [])
      .filter((c) => c.tier_label === "Y" && c.slug !== base?.slug)
      .sort((a, b) => b.total_facilities - a.total_facilities)
      .slice(0, 4);
    const next = [base?.slug, ...topY.map((c) => c.slug)].filter(
      (v): v is string => Boolean(v)
    );
    updateUrlSlugs(next);
  };

  const applyPresetTierZ = () => {
    const base = cityBySlug.get(baseCitySlug) ?? data?.cityStats[0];
    const topZ = (data?.cityStats ?? [])
      .filter((c) => c.tier_label === "Z" && c.slug !== base?.slug)
      .sort((a, b) => b.total_facilities - a.total_facilities)
      .slice(0, 4);
    const next = [base?.slug, ...topZ.map((c) => c.slug)].filter(
      (v): v is string => Boolean(v)
    );
    updateUrlSlugs(next);
  };

  const handleBaseCityChange = (slug: string) => {
    setBaseCitySlug(slug);
    const rest = selectedSlugs.filter((s) => s !== slug);
    updateUrlSlugs([slug, ...rest]);
  };

  const addCityToComparison = (slug: string) => {
    if (selectedSlugs.includes(slug)) return;
    if (selectedSlugs.length >= 6) return;
    updateUrlSlugs([...selectedSlugs, slug]);
  };

  const removeCityFromComparison = (slug: string) => {
    if (selectedSlugs.length <= 1) return;
    updateUrlSlugs(selectedSlugs.filter((s) => s !== slug));
  };

  // Code-generated Key Takeaways (focused strictly on city care coverage & distances)
  const deterministicTakeaways = useMemo(() => {
    if (!data) return [];
    return generateKeyTakeaways({
      selectedCities,
      distancesByCityId,
      completenessByCityId,
    });
  }, [data, selectedCities, distancesByCityId, completenessByCityId]);

  const handleGeminiRewrite = async () => {
    if (deterministicTakeaways.length === 0) return;
    setRewriting(true);
    try {
      const payload = deterministicTakeaways.map((t) => ({
        id: t.id,
        text: lang === "hi" ? t.textHi : t.textEn,
      }));
      const res = await fetch("/api/insights/takeaways", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang, takeaways: payload }),
      });
      const out = (await res.json()) as {
        rewritten: Array<{ id: string; text: string }>;
        source: "rules" | "gemini";
      };
      const map: Record<string, string> = {};
      for (const r of out.rewritten ?? []) map[r.id] = r.text;
      setRewrittenTakeaways(map);
      setRewriteSource(out.source);
    } finally {
      setRewriting(false);
    }
  };

  // Specialty x City Heatmap rows
  const heatmapSpecialties = useMemo(() => {
    const specMap = new Map<string, number>();
    for (const s of data?.specialtyCoverage ?? []) {
      if (selectedCityIds.has(s.city_id)) {
        specMap.set(s.specialty, (specMap.get(s.specialty) ?? 0) + s.facility_count);
      }
    }
    return Array.from(specMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([spec]) => spec);
  }, [data, selectedCityIds]);

  const specCountLookup = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of data?.specialtyCoverage ?? []) {
      m.set(`${s.city_id}::${s.specialty}`, s.facility_count);
    }
    return m;
  }, [data]);

  const exportCsv = () => {
    const csv = buildCityComparisonCsv(
      selectedCities,
      completenessByCityId,
      distancesByCityId
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sehatsaarthi-city-insights-${selectedSlugs.join("-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPng = (retried = false) => {
    const svg = facilitiesChartRef.current?.querySelector("svg.recharts-surface");
    if (!svg) {
      // The chart is only drawn when it is near the screen: go there first, then export.
      if (!facilitiesChartRef.current || retried) return;
      facilitiesChartRef.current.scrollIntoView({ block: "center" });
      window.setTimeout(() => exportPng(true), 1200);
      return;
    }
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const rect = svg.getBoundingClientRect();
    canvas.width = Math.max(600, Math.round(rect.width * 2));
    canvas.height = Math.max(360, Math.round(rect.height * 2));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new window.Image();
    img.onload = () => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const a = document.createElement("a");
      a.download = `sehatsaarthi-chart-${selectedSlugs.join("-")}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    };
    img.src =
      "data:image/svg+xml;base64," +
      window.btoa(unescape(encodeURIComponent(svgData)));
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-900 via-brand-800 to-slate-900 p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="hidden items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold sm:inline-flex">
              <BarChart3 className="h-3.5 w-3.5" />
              {lang === "hi"
                ? "शहर स्वास्थ्य तुलना और गहराई रिपोर्ट"
                : "Madhya Pradesh City Health Insights"}
            </div>
            <h1 className="text-2xl font-extrabold sm:mt-2.5 sm:text-3xl">
              {lang === "hi"
                ? "शहर-दर-शहर स्वास्थ्य सेवा तुलना"
                : "Compare cities"}
            </h1>
            <p className="mt-1.5 text-sm text-brand-100">
              {lang === "hi"
                ? "भोपाल, प्रमुख शहर (Y) और जिला कस्बों (Z) में अस्पताल, आपातकालीन तैयारी व डेटा गुणवत्ता की पारदर्शी तुलना।"
                : "Hospitals, emergency care and doctors, side by side. Up to 6 cities."}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:items-end">
            <span className="text-xs text-brand-100">
              {data?.exportedAt
                ? `${lang === "hi" ? "अपडेट" : "Updated"} ${new Date(data.exportedAt).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" })}`
                : lang === "hi" ? "मध्य प्रदेश" : "Madhya Pradesh"}
            </span>
            <div className="hidden gap-2 sm:flex">
              <button
                type="button"
                onClick={exportCsv}
                disabled={selectedCities.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-brand-900 hover:bg-brand-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => exportPng()}
                disabled={selectedCities.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Export PNG
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Honesty notes: one tap away on phones */}
      <PhoneFold
        heading="div"
        title={lang === "hi" ? "इन आंकड़ों को कैसे पढ़ें" : "How to read these numbers"}
        className="rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-1 md:border-0 md:bg-transparent md:p-0 md:[&>div:first-child]:hidden"
        bodyClassName="max-md:pb-4 max-md:pt-1 md:!pt-0"
      >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <strong>{lang === "hi" ? "महत्वपूर्ण व्याख्या नोट:" : "Honest Scope Note:"}</strong>{" "}
            {lang === "hi"
              ? "मैप की गई गिनती अस्पताल बेड क्षमता नहीं है। जनगणना सीमा डेटा के बिना प्रति-व्यक्ति आंकड़े नहीं दिखाए जाते।"
              : "Facility counts reflect mapped OpenStreetMap & derived records, not bed capacity. No per-capita rates are shown without official city-boundary population imports."}
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
          <div>
            <strong>{lang === "hi" ? "HBP टीयर एवं असत्यापित डेटा:" : "Tier Labels & Unknown Status:"}</strong>{" "}
            {lang === "hi"
              ? "HBP X/Y/Z टीयर वर्गीकरण अनुबंधित मानकों पर आधारित है; असत्यापित PM-JAY स्थिति को 'अज्ञात' रखा गया है।"
              : "HBP Tier (Y/Z) labels follow documented MP benchmarks (confidence < 1 where unverified). Unverified PM-JAY empanelment stays 'Unknown', never marked 'No'."}
          </div>
        </div>
      </div>
      </PhoneFold>

      {/* Compare Builder Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <PhoneFold
          title={lang === "hi" ? "शहर चुनें" : "Choose cities"}
          hint={selectedCities.map((c) => c.city_name).join(", ")}
          bodyClassName="max-md:pb-2"
        >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Base city + quick presets */}
          <div className="space-y-3 lg:col-span-5">
            <div>
              <label className="text-sm font-medium text-slate-700">
                {lang === "hi" ? "आधार शहर (Base City)" : "Main city"}
              </label>
              <select
                value={baseCitySlug}
                onChange={(e) => handleBaseCityChange(e.target.value)}
                aria-label="Base city selector"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-900"
              >
                {(data?.cityStats ?? []).map((c) => (
                  <option key={c.city_id} value={c.slug}>
                    {c.city_name} (Tier {c.tier_label} · {c.total_facilities} fac)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={applyPresetTierY}
                className="min-h-[44px] rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-800 hover:bg-brand-100"
              >
                + {lang === "hi" ? "अन्य प्रमुख शहर (Y)" : "Major cities (Y)"}
              </button>
              <button
                type="button"
                onClick={applyPresetTierZ}
                className="min-h-[44px] rounded-xl bg-sky-50 px-4 text-sm font-semibold text-sky-800 hover:bg-sky-100"
              >
                + {lang === "hi" ? "जिला कस्बे (Z)" : "District towns (Z)"}
              </button>
            </div>
          </div>

          {/* Search box over every MP city/town */}
          <div className="space-y-2 lg:col-span-7">
            <label className="text-sm font-medium text-slate-700">
              {lang === "hi"
                ? "सभी 62 MP शहर और कस्बे खोजें (अधिकतम 6 जोड़ें)"
                : `Add from ${data?.cityStats.length ?? 0} cities and towns`}
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-4 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  lang === "hi"
                    ? "शहर या जिला खोजें (जैसे इंदौर, सागर, मंडला)..."
                    : "Indore, Sagar, Mandla"
                }
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-base text-slate-900 focus:border-brand-600 focus:outline-none"
              />
            </div>

            {/* Typeahead list with Add + View Deep Report */}
            <div className="max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-slate-50/50 divide-y divide-slate-100">
              {searchMatches.map((c) => {
                const isAdded = selectedSlugs.includes(c.slug);
                return (
                  <div
                    key={c.city_id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-white"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{c.city_name}</span>{" "}
                      <span className="text-slate-500">
                        ({c.district_name} · Tier {c.tier_label} · {c.total_facilities} mapped)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isAdded || selectedSlugs.length >= 6}
                        onClick={() => addCityToComparison(c.slug)}
                        className={`inline-flex items-center min-h-[36px] gap-1 rounded-lg px-3 font-semibold ${
                          isAdded
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-40"
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <Check className="h-3 w-3" /> Added
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" /> Add
                          </>
                        )}
                      </button>
                      <Link
                        href={`/insights/city/${encodeURIComponent(c.slug)}`}
                        className="inline-flex items-center min-h-[36px] gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Full report
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        </PhoneFold>
        {/* Active comparison pills + View Toggles */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-medium text-slate-600">
              Comparing ({selectedCities.length}/6):
            </span>
            {selectedCities.map((c) => {
              const comp = completenessByCityId.get(c.city_id);
              return (
                <div
                  key={c.city_id}
                  className="inline-flex items-center min-h-[40px] gap-2 rounded-full bg-brand-50 pl-4 pr-2.5 text-sm font-semibold text-brand-900"
                >
                  <Link
                    href={`/insights/city/${encodeURIComponent(c.slug)}`}
                    className="hover:underline"
                  >
                    {c.city_name}
                  </Link>
                  <span className="text-2xs text-brand-700 max-sm:hidden">
                    Tier {c.tier_label}
                  </span>
                  {comp?.limited_map_data && (
                    <span
                      className="rounded bg-amber-100 px-1 text-2xs font-bold text-amber-800"
                      title="Limited OpenStreetMap data for this city"
                    >
                      Limited map data
                    </span>
                  )}
                  {selectedCities.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCityFromComparison(c.slug)}
                      aria-label={`Remove ${c.city_name}`}
                      className="rounded-full p-1.5 text-brand-700 hover:bg-brand-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNormalized((v) => !v)}
              className={`min-h-[44px] rounded-xl border px-4 text-sm font-semibold transition ${
                normalized
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {normalized
                ? lang === "hi"
                  ? "दृश्य: % सामान्यीकृत"
                  : "Showing: %"
                : lang === "hi"
                ? "दृश्य: वास्तविक संख्या"
                : "Showing: counts"}
            </button>
            <button
              type="button"
              onClick={() => setTierView((v) => !v)}
              className={`min-h-[44px] rounded-xl border px-4 text-sm font-semibold transition ${
                tierView
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {lang === "hi" ? "टीयर तुलना दृश्य" : "Big cities vs towns"}
            </button>
          </div>
        </div>
      </div>

      {/* Optional Tier Summary Panel */}
      {tierView && data && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {lang === "hi"
                ? "भोपाल बनाम प्रमुख शहर बनाम जिला कस्बे"
                : "Capital vs Major Cities vs District Towns"}
            </h2>
            <ProvenanceBadge provenance="derived" compact />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {data.tierComparison.map((t) => (
              <div
                key={t.bucket}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
              >
                <div className="font-bold text-slate-900">{t.bucket}</div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-slate-700">
                  <div>Cities: <strong>{t.cities}</strong></div>
                  <div>Mapped Fac: <strong>{t.facilities}</strong></div>
                  <div>Avg Quality: <strong>{t.avgQualityIndex}/100</strong></div>
                  <div>
                    Modeled vs HBP:{" "}
                    <strong>
                      ₹{t.avgModeledMid.toLocaleString("en-IN")} / ₹
                      {t.avgHbpRef.toLocaleString("en-IN")}
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Key Takeaways (Code-generated + optional Gemini plain-language rewrite) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 shrink-0 text-brand-700" />
            <h2 className="text-lg font-bold text-slate-900">
              {lang === "hi"
                ? "मुख्य निष्कर्ष (तथ्य-आधारित)"
                : "What the numbers say"}
            </h2>
            <ProvenanceBadge
              provenance={rewriteSource === "gemini" ? "derived" : "derived"}
              compact
            />
          </div>
          <button
            type="button"
            onClick={handleGeminiRewrite}
            disabled={rewriting || deterministicTakeaways.length === 0}
            className="min-h-[44px] rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-800 hover:bg-brand-100 disabled:opacity-50"
          >
            {rewriting
              ? "Simplifying..."
              : lang === "hi"
              ? "सरल भाषा में लिखें (AI)"
              : "Simplify wording (AI)"}
          </button>
        </div>
        <ul className="mt-4 divide-y divide-slate-100 text-sm text-slate-700">
          {deterministicTakeaways.map((t) => (
            <li
              key={t.id}
              className="flex flex-wrap items-start justify-between gap-2.5 py-4"
            >
              <span className="max-w-4xl">
                {rewrittenTakeaways[t.id] ??
                  (lang === "hi" ? t.textHi : t.textEn)}
              </span>
              <ProvenanceBadge provenance={t.provenance} compact />
            </li>
          ))}
        </ul>
      </div>

      {/* Pricing Redirect Note (Price trends consolidated in /cost?view=cities) */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-50/70 p-5 text-sm">
        <span className="font-semibold text-brand-950">
          {lang === "hi"
            ? "इलाज व शहर-वार मूल्य तुलना अब एकीकृत 'खर्च और असली लागत' टूल में उपलब्ध है।"
            : "Want treatment prices city by city?"}
        </span>
        <Link
          href="/cost?view=cities"
          className="inline-flex items-center min-h-[44px] gap-1 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white hover:bg-brand-800"
        >
          {lang === "hi"
            ? "शहरवार खर्च तुलना खोलें"
            : "Compare prices"} →
        </Link>
      </div>

      {/* Lazy-loaded 4 Care Coverage Recharts Charts */}
      {!loading && selectedCities.length > 0 && (
        <CityInsightsCharts
          cities={selectedCities}
          distancesByCityId={distancesByCityId}
          specialtyCountsByCity={specialtyCountsByCity}
          normalized={normalized}
          lang={lang}
          chartRefs={{ facilitiesRef: facilitiesChartRef }}
        />
      )}

      {/* Specialty x City Coverage Heatmap Table */}
      <PhoneFold
        title={lang === "hi" ? "किस शहर में कौन सा विभाग" : "Departments in each city"}
        className="rounded-2xl border border-slate-200 bg-white px-5 py-3 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm text-slate-600">
              {lang === "hi"
                ? "प्रत्येक शहर में विभागों वाली सुविधाओं की संख्या"
                : "Count of mapped facilities offering each department across compared cities"}
            </p>
          </div>
          <ProvenanceBadge provenance="modeled" compact />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 font-semibold">Specialty</th>
                {selectedCities.map((c) => (
                  <th key={c.city_id} className="px-3 py-2 text-center font-semibold">
                    {c.city_name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {heatmapSpecialties.map((spec) => (
                <tr key={spec}>
                  <td className="px-3 py-2 font-semibold text-slate-800">{spec}</td>
                  {selectedCities.map((c) => {
                    const cnt = specCountLookup.get(`${c.city_id}::${spec}`) ?? 0;
                    const cellStyle =
                      cnt === 0
                        ? "bg-red-50 text-red-700"
                        : cnt < 5
                        ? "bg-amber-50 text-amber-800"
                        : cnt < 20
                        ? "bg-brand-50 text-brand-800"
                        : "bg-brand-700 text-white font-bold";
                    return (
                      <td key={c.city_id} className="px-2 py-1.5 text-center">
                        <span
                          className={`inline-block min-w-[36px] rounded-md px-2 py-1 ${cellStyle}`}
                        >
                          {cnt}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PhoneFold>

      {/* Collapsible 55-District MP Map Matrix (preserves D4 explorer) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <button
          type="button"
          onClick={() => setShowDistrictMatrix((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2">
            <MapIcon className="h-4 w-4 text-brand-700" />
            <span className="text-base font-bold text-slate-900">
              {lang === "hi"
                ? `मध्य प्रदेश 55-जिला मानचित्र व दूरी तालिका (${data?.districts.length ?? 0} जिले)`
                : `All ${data?.districts.length ?? 0} districts on the map`}
            </span>
          </div>
          <span className="text-sm font-semibold text-brand-700">
            {showDistrictMatrix ? (lang === "hi" ? "बंद करें" : "Hide") : lang === "hi" ? "देखें" : "Show"}
          </span>
        </button>

        {showDistrictMatrix && data && data.districts.length > 0 && (
          <div className="mt-4 space-y-4">
            <InsightsMap districts={data.districts} />
          </div>
        )}
      </div>

      <div className="flex gap-3 sm:hidden">
        <button type="button" onClick={exportCsv} disabled={selectedCities.length === 0} className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 disabled:opacity-50">
          Export CSV
        </button>
        <button type="button" onClick={() => exportPng()} disabled={selectedCities.length === 0} className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 disabled:opacity-50">
          Export PNG
        </button>
      </div>
    </div>
  );
}
