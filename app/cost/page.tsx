"use client";

import { championSentence } from "@/lib/modelFacts";
import { DataSources } from "@/components/DataSources";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Info,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Users,
  Wallet,
  Calculator,
} from "lucide-react";
import {
  getAllHospitals,
  getAllTreatments,
  getHomeTownById,
  getHomeTowns,
} from "@/lib/data";
import { useDataTrust } from "@/lib/dataProvider";
import { useLang } from "@/lib/i18n";
import { estimate } from "@/lib/costEstimator";
import {
  calculateRealCost,
  type AyushmanCardStatus,
  type CostReductionLever,
  type IncomeBand,
} from "@/lib/realCost";
import { inferHubCityFromTownName, useSituation } from "@/lib/situation";
import type { AgeBand } from "@/lib/costModel";
import type { City, HospitalType, RoomType } from "@/lib/types";
import { CostBreakdownDonut, formatInr } from "@/components/CostCharts";
import { StockCityCostCharts } from "@/components/StockCityCostCharts";
import { RealCostWaterfallChart } from "@/components/RealCostWaterfallChart";
import { SensitiveCareBanner } from "@/components/SensitiveCareBanner";
import { AddToPlanFlow } from "@/components/AddToPlanFlow";
import { TreatmentPicker } from "@/components/TreatmentPicker";
import { CityTownPicker } from "@/components/CityTownPicker";
import {
  TreatmentCityPicker,
  type TreatmentCityOption,
} from "@/components/TreatmentCityPicker";
import {
  getHospitalCityName,
  HospitalPicker,
} from "@/components/HospitalPicker";
import { SituationBar } from "@/components/SituationBar";

type CostViewTab = "sticker" | "real" | "cities";

const CITIES: City[] = ["Bhopal", "Indore", "Jabalpur"];
const HOSPITAL_TYPES: HospitalType[] = ["government", "trust", "private"];
const ROOM_TYPES: RoomType[] = ["general", "semi-private", "private"];
const AGE_BANDS: AgeBand[] = ["0-17", "18-35", "36-55", "56+"];

function MergedCostContent() {
  const { lang, t } = useLang();
  const cp = t.costPage;
  const ak = t.asliKharchaPage;
  const router = useRouter();
  const searchParams = useSearchParams();

  const {
    facilities: liveFacilities,
    treatments: liveTreatments,
    towns: liveTowns,
    cities: liveCities,
    ensureFacilities,
  } = useDataTrust();
  const { situation, updateSituation, hydrated } = useSituation();

  const treatments = useMemo(
    () => (liveTreatments.length > 0 ? liveTreatments : getAllTreatments()),
    [liveTreatments]
  );
  const hospitals = useMemo(
    () => (liveFacilities.length > 0 ? liveFacilities : getAllHospitals()),
    [liveFacilities]
  );
  const towns = useMemo(
    () => (liveTowns.length > 0 ? liveTowns : getHomeTowns()),
    [liveTowns]
  );

  // URL overrides (for shared links, assistant actions, and /asli-kharcha redirect)
  const urlView = searchParams.get("view");
  const urlTreatment = searchParams.get("treatment");
  const urlHospital = searchParams.get("hospital");
  const urlCity = searchParams.get("city");
  const fromCompare = searchParams.get("from") === "compare";
  useEffect(() => {
    if (urlHospital && !hospitals.some((h) => h.id === urlHospital)) ensureFacilities([urlHospital]);
  }, [urlHospital, hospitals, ensureFacilities]);
  // The hospital sent from Compare is calculated once, as soon as it is found in the data.
  const urlHospitalApplied = useRef<string | null>(null);

  const [activeView, setActiveView] = useState<CostViewTab>(
    urlView === "real" || urlView === "cities" ? urlView : "sticker"
  );
  const [step3Open, setStep3Open] = useState<boolean>(urlView === "real");
  const [worstCase, setWorstCase] = useState<boolean>(false);
  const [treatmentCityFilter, setTreatmentCityFilter] = useState<string>(
    urlCity?.trim() || "Bhopal"
  );

  // Sync URL params -> active view & shared situation once on load
  useEffect(() => {
    if (urlView === "real" || urlView === "cities" || urlView === "sticker") {
      setActiveView(urlView);
      if (urlView === "real") setStep3Open(true);
    }
  }, [urlView]);

  useEffect(() => {
    if (!hydrated) return;
    const patch: Partial<typeof situation> = {};
    if (urlTreatment && treatments.some((tr) => tr.id === urlTreatment)) {
      patch.treatmentId = urlTreatment;
    }
    if (urlHospital) {
      const hMatch = hospitals.find((h) => h.id === urlHospital);
      if (hMatch) {
        if (urlHospitalApplied.current !== hMatch.id) {
          urlHospitalApplied.current = hMatch.id;
          calcOnNextChange.current = true;
          window.setTimeout(() => {
            calcOnNextChange.current = false;
          }, 1500);
        }
        patch.preferredHospitalId = hMatch.id;
        patch.hospitalType = hMatch.type;
        const hCity = getHospitalCityName(hMatch);
        if (hCity) setTreatmentCityFilter(hCity);
        if (CITIES.includes(hMatch.city as City)) {
          patch.city = hMatch.city as City;
        }
      }
    }
    if (urlCity) {
      setTreatmentCityFilter(urlCity.trim());
      if (CITIES.includes(urlCity as City)) {
        patch.city = urlCity as City;
      } else {
        patch.city = inferHubCityFromTownName(urlCity);
      }
    }
    if (Object.keys(patch).length > 0) {
      updateSituation(patch);
    }
  }, [hydrated, urlTreatment, urlHospital, urlCity, treatments, hospitals, updateSituation]);

  // All searchable treatment cities across snapshot facilities & MP city catalog
  const allTreatmentCities = useMemo<TreatmentCityOption[]>(() => {
    const counts = new Map<string, TreatmentCityOption>();
    for (const h of hospitals) {
      const name = getHospitalCityName(h);
      if (!name) continue;
      const key = name.toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.hospitalCount += 1;
      } else {
        counts.set(key, { name, hospitalCount: 1 });
      }
    }
    for (const c of liveCities) {
      const key = c.name.trim().toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.tierLabel = c.tier_label;
      } else {
        counts.set(key, {
          name: c.name.trim(),
          hospitalCount: 0,
          tierLabel: c.tier_label,
        });
      }
    }
    const priority = new Map<string, number>([
      ["bhopal", 0],
      ["indore", 1],
      ["jabalpur", 2],
      ["gwalior", 3],
      ["ujjain", 4],
    ]);
    return Array.from(counts.values()).sort((a, b) => {
      const pa = priority.get(a.name.toLowerCase());
      const pb = priority.get(b.name.toLowerCase());
      if (pa !== undefined && pb !== undefined) return pa - pb;
      if (pa !== undefined) return -1;
      if (pb !== undefined) return 1;
      if ((b.hospitalCount > 0 ? 1 : 0) !== (a.hospitalCount > 0 ? 1 : 0)) {
        return b.hospitalCount > 0 ? 1 : -1;
      }
      return b.hospitalCount - a.hospitalCount || a.name.localeCompare(b.name);
    });
  }, [hospitals, liveCities]);

  // Strictly show hospitals belonging ONLY to the chosen city (unless "All")
  const cityFilteredHospitals = useMemo(() => {
    if (treatmentCityFilter === "All") return hospitals;
    const target = treatmentCityFilter.trim().toLowerCase();
    return hospitals.filter(
      (h) => getHospitalCityName(h).toLowerCase() === target
    );
  }, [hospitals, treatmentCityFilter]);

  const setViewAndSyncUrl = (nextView: CostViewTab) => {
    setActiveView(nextView);
    if (nextView === "real") setStep3Open(true);
    const params = new URLSearchParams(searchParams.toString());
    params.set("view", nextView);
    router.replace(`/cost?${params.toString()}`, { scroll: false });
  };

  const selectedTreatment = useMemo(
    () =>
      treatments.find((tr) => tr.id === situation.treatmentId) ?? treatments[0],
    [treatments, situation.treatmentId]
  );

  // Choose hospital strictly inside cityFilteredHospitals first
  const selectedHospital = useMemo(() => {
    const pool = cityFilteredHospitals.length > 0 ? cityFilteredHospitals : hospitals;
    if (situation.preferredHospitalId) {
      const byId = pool.find((h) => h.id === situation.preferredHospitalId);
      if (byId) return byId;
    }
    return (
      pool.find((h) => h.type === situation.hospitalType) ?? pool[0]
    );
  }, [cityFilteredHospitals, hospitals, situation.preferredHospitalId, situation.hospitalType]);

  const handleCityFilterChange = (cityName: string) => {
    setTreatmentCityFilter(cityName);
    if (cityName === "All") {
      return;
    }
    const matching = hospitals.filter(
      (h) => getHospitalCityName(h).toLowerCase() === cityName.toLowerCase()
    );
    const nextHosp =
      matching.find((h) => h.type === situation.hospitalType) ?? matching[0];
    const nextHub: City = CITIES.includes(cityName as City)
      ? (cityName as City)
      : inferHubCityFromTownName(cityName);
    updateSituation({
      city: nextHub,
      preferredHospitalId: nextHosp?.id ?? null,
    });
  };

  const selectedHomeTown = useMemo(
    () =>
      towns.find((tw) => tw.id === situation.homeTownId) ??
      getHomeTownById(situation.homeTownId) ??
      towns[0],
    [towns, situation.homeTownId]
  );

  // ---- Calculate on demand -------------------------------------------------
  // Form edits change the live selection; results only change when the user presses Calculate.
  // The first load (and assistant/shared links) calculates once automatically.
  const liveKey = JSON.stringify([
    selectedTreatment?.id,
    selectedHospital?.id,
    selectedHomeTown?.id,
    situation.city,
    situation.hospitalType,
    situation.roomType,
    situation.ageBand,
    situation.age70Plus,
    situation.attendants,
    situation.dailyWageLost,
    situation.savings,
    situation.hasAyushmanCard,
    situation.incomeBand,
    situation.privateInsuranceCover,
  ]);
  const [calc, setCalc] = useState<{
    key: string;
    treatment: typeof selectedTreatment;
    hospital: typeof selectedHospital;
    homeTown: typeof selectedHomeTown;
    situation: typeof situation;
  } | null>(null);
  const [autoCalcOpen, setAutoCalcOpen] = useState(true);
  // A "saving tip" applied from the results recalculates right away (the user asked for that change).
  const calcOnNextChange = useRef(false);
  const runCalculation = () =>
    setCalc({
      key: liveKey,
      treatment: selectedTreatment,
      hospital: selectedHospital,
      homeTown: selectedHomeTown,
      situation,
    });
  // Auto-calculate while the page (and any URL overrides) settle, then hand control to the button.
  useEffect(() => {
    if (!hydrated || !selectedTreatment) return;
    if (autoCalcOpen || calcOnNextChange.current) {
      calcOnNextChange.current = false;
      runCalculation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, liveKey, autoCalcOpen]);
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => setAutoCalcOpen(false), 1200);
    return () => clearTimeout(t);
  }, [hydrated]);
  const isDirty = Boolean(calc) && calc!.key !== liveKey;
  const calcTreatment = calc?.treatment;
  const calcHospital = calc?.hospital;
  const calcSituation = calc?.situation ?? situation;

  const handleCalculate = () => {
    runCalculation();
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      document.getElementById("cost-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Single engine pipeline: costEstimator.estimate -> realCost.calculateRealCost
  const stickerResult = useMemo(() => {
    const selectedTreatment = calcTreatment;
    const selectedHospital = calcHospital;
    const situation = calcSituation;
    if (!selectedTreatment) return null;
    return estimate({
      treatmentId: selectedTreatment.id,
      city: situation.city,
      hospitalType: selectedHospital?.type ?? situation.hospitalType,
      roomType: situation.roomType,
      ageBand: situation.age70Plus ? "56+" : situation.ageBand,
      treatmentOverride: selectedTreatment,
    });
  }, [calcTreatment, calcHospital, calcSituation]);

  const realResult = useMemo(() => {
    const selectedTreatment = calcTreatment;
    const selectedHospital = calcHospital;
    const selectedHomeTown = calc?.homeTown;
    const situation = calcSituation;
    if (!selectedTreatment || !selectedHospital) return null;
    return calculateRealCost({
      treatmentId: selectedTreatment.id,
      hospitalId: selectedHospital.id,
      roomType: situation.roomType,
      homeTownId: selectedHomeTown?.id ?? situation.homeTownId,
      attendants: situation.attendants,
      dailyWageLost: situation.dailyWageLost,
      savings: situation.savings,
      eligibility: {
        hasAyushmanCard: situation.hasAyushmanCard,
        age70Plus: situation.age70Plus,
        incomeBand: situation.incomeBand,
      },
      privateInsuranceCover: situation.privateInsuranceCover,
      treatmentOverride: selectedTreatment,
      hospitalOverride: selectedHospital,
      homeTownOverride: selectedHomeTown,
      allHospitalsOverride: hospitals,
    });
  }, [calcTreatment, calcHospital, calc?.homeTown, hospitals, calcSituation]);

  const breakdownRows = useMemo(() => {
    if (!stickerResult) return [];
    const b = stickerResult.treatment.breakdown;
    const it = stickerResult.itemized;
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
  }, [stickerResult, cp]);

  const handleApplyLever = (lever: CostReductionLever) => {
    const patch: Partial<typeof situation> = {};
    if (lever.targetHospitalId) {
      const targetH = hospitals.find((h) => h.id === lever.targetHospitalId);
      patch.preferredHospitalId = lever.targetHospitalId;
      if (targetH) {
        patch.hospitalType = targetH.type;
        if (CITIES.includes(targetH.city as City)) {
          patch.city = targetH.city as City;
        }
      }
    }
    if (lever.targetRoomType) {
      patch.roomType = lever.targetRoomType;
    }
    calcOnNextChange.current = true;
    updateSituation(patch);
  };

  const budgetForPlan = realResult
    ? worstCase
      ? realResult.realOutOfPocket.p90
      : realResult.realOutOfPocket.high
    : stickerResult?.range.high ?? 0;

  return (
    <div className="min-w-0 space-y-6">
      {/* Shared Situation Bar */}
      <SituationBar />

      {/* Page Title */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-200">
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {lang === "hi"
              ? "एकीकृत मूल्य व असली खर्च इंजन"
              : "Unified Sticker Price & Real Out-of-Pocket Engine"}
          </span>
          {stickerResult && (
            <span className="text-slate-500">
              · R² {stickerResult.modelMetrics.r2Inr.toFixed(2)}
            </span>
          )}
        </div>
        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {lang === "hi"
            ? "असली खर्च: अनुमान और वास्तविक लागत"
            : "Asli Kharcha: Cost Estimator & Real Cost"}
        </h1>
        <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
          {lang === "hi"
            ? "एक ही फॉर्म से अस्पताल का अनुमानित बिल (Sticker Price), आयुष्मान/जन औषधि कटौती, यात्रा व मज़दूरी नुकसान के बाद असली खर्च देखें।"
            : "One unified calculator for ML hospital sticker estimates, PM-JAY & Jan Aushadhi reductions, and indirect travel, lodging, and wage impact."}
        </p>
      </div>

      {/* Header Summary Card (Always Visible) */}
      {stickerResult && realResult && (
        <section className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-700 to-brand-800 p-5 text-white shadow-md sm:p-6">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-brand-100">
                <span>{calcTreatment?.name}</span>
                <span>·</span>
                <span>{calcHospital?.name}</span>
                <span>·</span>
                <span>{cp.roomTypes[situation.roomType]}</span>
                {realResult.pmjayEmpanelled && (
                  <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100 ring-1 ring-emerald-300/40">
                    PM-JAY Empanelled
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-2.5 text-2xl font-extrabold sm:text-3xl">
                <span className="text-brand-200 line-through decoration-white/60 text-lg sm:text-xl">
                  {lang === "hi" ? "अनुमानित बिल" : "Sticker price"}{" "}
                  {formatInr(realResult.stickerPrice.expected)}
                </span>
                <span aria-hidden="true">→</span>
                <span>
                  {lang === "hi" ? "आपका संभावित असली खर्च" : "Your likely real cost"}{" "}
                  {formatInr(realResult.realOutOfPocket.low)} –{" "}
                  {formatInr(
                    worstCase
                      ? realResult.realOutOfPocket.p90
                      : realResult.realOutOfPocket.high
                  )}
                </span>
              </div>

              <p className="text-xs text-brand-100">
                {lang === "hi"
                  ? `अपेक्षित (P50): ${formatInr(realResult.realOutOfPocket.expected)} · दूरी: ${realResult.distanceKm} किमी (${realResult.homeTownName} से)`
                  : `Expected (P50): ${formatInr(realResult.realOutOfPocket.expected)} · Travel from ${realResult.homeTownName}: ${realResult.distanceKm} km`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <AddToPlanFlow
                treatmentId={calcTreatment!.id}
                treatmentName={calcTreatment!.name}
                hospitalId={calcHospital!.id}
                hospitalName={calcHospital!.name}
                city={calcHospital!.city}
                department={calcTreatment!.specialty}
                estimateLow={realResult.realOutOfPocket.low}
                estimateHigh={stickerResult.range.high}
                realOutOfPocketBudget={budgetForPlan}
                buttonLabel={lang === "hi" ? "प्लान में जोड़ें" : "Add to plan"}
                buttonClassName="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-brand-700 shadow-xs hover:bg-brand-50"
              />
              <Link
                href={`/find-care?treatment=${encodeURIComponent(
                  calcTreatment!.id
                )}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
              >
                <Building2 className="h-4 w-4" />
                <span>{cp.findHospitalsBtn}</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Sensitive Care Banner when applicable */}
      {selectedTreatment?.sensitive && <SensitiveCareBanner />}

      {/* Main Grid: Progressive 3-Step Form + Segmented Output */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Progressive Form */}
        <section className="min-w-0 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4 h-fit lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto xl:col-span-3">
          {/* Step 1: Treatment & Place */}
          <div className="space-y-3 border-b border-slate-100 pb-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-brand-700">
              {lang === "hi" ? "चरण 1 · इलाज और शहर" : "Step 1 · Treatment & Place"}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {cp.treatmentLabel}
              </label>
              <TreatmentPicker
                treatments={treatments}
                value={situation.treatmentId}
                onChange={(treatmentId) => updateSituation({ treatmentId })}
                searchPlaceholder={cp.treatmentSearchPlaceholder}
                emptyLabel={cp.noTreatmentMatch}
              />
            </div>

            <CityTownPicker
              value={situation.homeTownId}
              label={ak.homeTownLabel}
              onChange={(tw) => {
                const hub = inferHubCityFromTownName(tw.name);
                updateSituation({
                  homeTownId: tw.id,
                  city: hub,
                  preferredHospitalId: null,
                });
              }}
            />

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {lang === "hi" ? "इलाज का शहर चुनें / खोजें" : "Treatment City (Search All)"}
              </label>
              <TreatmentCityPicker
                cities={allTreatmentCities}
                value={treatmentCityFilter}
                onChange={handleCityFilterChange}
                lang={lang}
              />
            </div>
          </div>

          {/* Step 2: Hospital & Room */}
          <div className="space-y-3 border-b border-slate-100 pb-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-brand-700">
              {lang === "hi" ? "चरण 2 · अस्पताल और कमरा" : "Step 2 · Hospital & Room"}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {ak.hospitalLabel}
              </label>
              <HospitalPicker
                hospitals={cityFilteredHospitals}
                selectedCity={treatmentCityFilter}
                value={selectedHospital?.id ?? ""}
                hospitalTypeLabels={cp.hospitalTypes}
                onChange={(h) => {
                  const hCity = getHospitalCityName(h);
                  updateSituation({
                    preferredHospitalId: h.id,
                    hospitalType: h.type,
                    city: CITIES.includes(hCity as City)
                      ? (hCity as City)
                      : inferHubCityFromTownName(hCity),
                  });
                }}
                onShowAllCities={() => handleCityFilterChange("All")}
                lang={lang}
              />
              {treatmentCityFilter !== "All" &&
                cityFilteredHospitals.length === 0 && (
                  <p className="mt-1.5 text-[11px] text-amber-700">
                    {lang === "hi"
                      ? `${treatmentCityFilter} के लिए ऑफ़लाइन अस्पताल सूचीबद्ध नहीं हैं। सभी शहरों में खोजें या लाइव डेटा जोड़ें।`
                      : `No hospitals found in ${treatmentCityFilter}. Use "Show all cities" above to search everywhere.`}
                  </p>
                )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {cp.hospitalTypeLabel}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {HOSPITAL_TYPES.map((ht) => (
                  <button
                    key={ht}
                    type="button"
                    onClick={() => {
                      const inCity = cityFilteredHospitals.find(
                        (h) => h.type === ht
                      );
                      updateSituation({
                        hospitalType: ht,
                        preferredHospitalId: inCity?.id ?? null,
                      });
                    }}
                    className={`min-h-[38px] rounded-xl border px-2 py-1 text-xs font-bold ${
                      (selectedHospital?.type ?? situation.hospitalType) === ht
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {cp.hospitalTypes[ht]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {cp.roomTypeLabel}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {ROOM_TYPES.map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => updateSituation({ roomType: rt })}
                    className={`min-h-[38px] rounded-xl border px-2 py-1 text-xs font-bold ${
                      situation.roomType === rt
                        ? "border-brand-700 bg-brand-700 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {cp.roomTypes[rt]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {cp.ageBandLabel}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {AGE_BANDS.map((ab) => (
                  <button
                    key={ab}
                    type="button"
                    onClick={() =>
                      updateSituation({
                        ageBand: ab,
                        age70Plus: ab === "56+" ? situation.age70Plus : false,
                      })
                    }
                    className={`min-h-[36px] rounded-xl border px-1.5 py-1 text-xs font-semibold ${
                      situation.ageBand === ab
                        ? "border-brand-700 bg-brand-50 text-brand-700"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {ab}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step 3: Check my real cost (Expandable, synced to Situation) */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setStep3Open((v) => !v)}
              aria-expanded={step3Open}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-xs font-extrabold uppercase tracking-wider text-brand-700">
                {lang === "hi"
                  ? "चरण 3 · मेरा असली खर्च जांचें (वैकल्पिक)"
                  : "Step 3 · Check My Real Cost"}
              </span>
              {step3Open ? (
                <ChevronUp className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              )}
            </button>

            {step3Open && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Ayushman Card
                    </label>
                    <select
                      value={situation.hasAyushmanCard}
                      onChange={(e) =>
                        updateSituation({
                          hasAyushmanCard: e.target.value as AyushmanCardStatus,
                        })
                      }
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-semibold"
                    >
                      <option value="yes">{ak.cardYes}</option>
                      <option value="no">{ak.cardNo}</option>
                      <option value="not_sure">{ak.cardNotSure}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Income Band
                    </label>
                    <select
                      value={situation.incomeBand}
                      onChange={(e) =>
                        updateSituation({
                          incomeBand: e.target.value as IncomeBand,
                        })
                      }
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-semibold"
                    >
                      <option value="low">{ak.incomeLow}</option>
                      <option value="lower_middle">{ak.incomeLowerMid}</option>
                      <option value="middle">{ak.incomeMid}</option>
                    </select>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-800">
                  <span>{ak.age70Label}</span>
                  <input
                    type="checkbox"
                    checked={situation.age70Plus}
                    onChange={(e) =>
                      updateSituation({ age70Plus: e.target.checked })
                    }
                    className="h-4 w-4 accent-brand-700"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      {ak.savingsLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={situation.savings}
                      onChange={(e) =>
                        updateSituation({
                          savings: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 px-2.5 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      {ak.privateInsLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={situation.privateInsuranceCover}
                      onChange={(e) =>
                        updateSituation({
                          privateInsuranceCover: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        })
                      }
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 px-2.5 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      {ak.attendantsLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={3}
                      value={situation.attendants}
                      onChange={(e) =>
                        updateSituation({
                          attendants: Math.min(
                            3,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        })
                      }
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 px-2.5 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      {ak.dailyWageLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={situation.dailyWageLost}
                      onChange={(e) =>
                        updateSituation({
                          dailyWageLost: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        })
                      }
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 px-2.5 font-semibold"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Calculate (results only change when pressed) */}
          <div className="sticky bottom-20 z-10 -mx-1 rounded-2xl bg-white/95 p-1 backdrop-blur md:bottom-4">
            <button
              type="button"
              onClick={handleCalculate}
              className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold shadow-sm transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 ${
                isDirty || !calc
                  ? "bg-brand-700 text-white hover:bg-brand-800"
                  : "border border-brand-200 bg-brand-50 text-brand-700"
              }`}
            >
              <Calculator className="h-4 w-4" aria-hidden />
              {isDirty || !calc
                ? lang === "hi"
                  ? "खर्च कैलकुलेट करें"
                  : "Calculate cost"
                : lang === "hi"
                  ? "नतीजे अप-टू-डेट हैं"
                  : "Results are up to date"}
            </button>
          </div>
        </section>

        {/* Right: Segmented Control + Active View */}
        <div id="cost-results" className="relative min-w-0 scroll-mt-20 space-y-5 lg:col-span-8 xl:col-span-9">
          {fromCompare && calcHospital && urlHospitalApplied.current === calcHospital.id && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-gradient-to-r from-brand-50 to-white px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white">
                  <Calculator className="h-4 w-4" />
                </span>
                <p className="min-w-0 text-sm text-slate-700">
                  {lang === "hi" ? "तुलना से चुना गया अस्पताल: " : "Asli Kharcha for the hospital you picked in Compare: "}
                  <span className="font-bold text-slate-900">{calcHospital.name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.back()}
                className="inline-flex min-h-[36px] items-center rounded-xl border border-brand-200 bg-white px-3 text-xs font-bold text-brand-700 hover:bg-brand-50"
              >
                {lang === "hi" ? "← तुलना पर वापस" : "← Back to compare"}
              </button>
            </div>
          )}
          {isDirty && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900"
            >
              <span>
                {lang === "hi"
                  ? "आपने विकल्प बदले हैं। नए नतीजे देखने के लिए कैलकुलेट दबाएँ।"
                  : "You changed your choices. Press Calculate to update the results."}
              </span>
              <button
                type="button"
                onClick={handleCalculate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 font-bold text-white hover:bg-brand-800"
              >
                <Calculator className="h-3.5 w-3.5" aria-hidden />
                {lang === "hi" ? "कैलकुलेट" : "Calculate"}
              </button>
            </div>
          )}
          {/* Segmented Control */}
          <div
            role="tablist"
            aria-label="Cost views"
            className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs"
          >
            {[
              {
                id: "sticker" as const,
                en: "Sticker price",
                hi: "अनुमानित बिल",
              },
              {
                id: "real" as const,
                en: "Real cost",
                hi: "असली खर्च",
              },
              {
                id: "cities" as const,
                en: "Across cities",
                hi: "शहरों की तुलना",
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeView === tab.id}
                onClick={() => setViewAndSyncUrl(tab.id)}
                className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                  activeView === tab.id
                    ? "bg-brand-700 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {lang === "hi" ? tab.hi : tab.en}
              </button>
            ))}
          </div>

          {/* TAB 1: STICKER PRICE */}
          {activeView === "sticker" && stickerResult && (
            <div className="space-y-5">
              {/* Estimate Range + Confidence Meter */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {cp.estimatedRangeTitle}
                      </span>
                      <Link
                        href="/trust#model-card"
                        className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-100"
                      >
                        <Info className="h-3 w-3 shrink-0" />
                        <span>
                          {lang === "hi"
                            ? "यह अनुमान कैसे निकलता है?"
                            : "How is this estimated?"}
                        </span>
                      </Link>
                    </div>
                    <div className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                      {formatInr(stickerResult.range.low)} –{" "}
                      {formatInr(stickerResult.range.high)}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {lang === "hi" ? "मॉडल अपेक्षित अनुमान:" : "ML expected estimate:"}{" "}
                      <strong className="text-brand-700">
                        {formatInr(stickerResult.mlEstimate)}
                      </strong>{" "}
                      ({lang === "hi" ? "फॉर्मूला आधार:" : "formula baseline:"}{" "}
                      {formatInr(stickerResult.formulaBaseline)})
                    </p>
                    <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-slate-500">
                      {championSentence(lang === "hi" ? "hi" : "en")}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 px-4 py-3 text-right ring-1 ring-slate-200">
                    <div className="text-xs font-semibold text-slate-700">
                      {cp.confidenceTitle}:{" "}
                      <span className="font-extrabold text-brand-700">
                        {stickerResult.confidencePercent}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-32 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-brand-700"
                        style={{ width: `${stickerResult.confidencePercent}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {cp.confidenceLevels[stickerResult.confidenceLabel]}
                    </div>
                  </div>
                </div>

                <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <DataSources variant="cost" />
                </p>
              </section>

              {/* Itemized Table + Donut */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
                <h2 className="text-base font-bold text-slate-900">
                  {cp.itemizedTitle}
                </h2>
                <CostBreakdownDonut data={breakdownRows} />

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Component</th>
                        <th className="px-4 py-2.5 text-right font-semibold">Share</th>
                        <th className="px-4 py-2.5 text-right font-semibold">Expected</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {breakdownRows.map((row) => (
                        <tr key={row.key}>
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {row.name}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {row.pct}%
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                            {formatInr(row.value)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Possible Hidden Costs */}
              {stickerResult.hiddenCosts.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-base font-bold text-slate-900">
                    {cp.hiddenCostsTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {cp.hiddenCostsSub}
                  </p>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {stickerResult.hiddenCosts.map((hc) => (
                      <div
                        key={hc.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            {lang === "hi" ? hc.labelHi : hc.labelEn}
                          </div>
                          <div className="text-[11px] text-amber-800">
                            ~{hc.probabilityPct}% chance
                          </div>
                        </div>
                        <div className="font-extrabold text-slate-900">
                          {formatInr(hc.estimatedAmount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB 2: REAL COST */}
          {activeView === "real" && realResult && (
            <div className="space-y-5">
              {/* Worst-case toggle & Scheme status */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {realResult.schemeCoverage.active ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                      )}
                      <span className="text-sm font-bold text-slate-900">
                        {lang === "hi"
                          ? realResult.schemeCoverage.statusNoteHi
                          : realResult.schemeCoverage.statusNoteEn}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {lang === "hi"
                        ? realResult.medicinesSaving.noteHi
                        : realResult.medicinesSaving.noteEn}
                    </p>
                  </div>

                  <label className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900">
                    <input
                      type="checkbox"
                      checked={worstCase}
                      onChange={(e) => setWorstCase(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-400 accent-amber-600"
                    />
                    <span>{ak.worstCaseToggle}</span>
                  </label>
                </div>

                {worstCase && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs font-medium text-amber-900">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{ak.worstCaseExplain}</span>
                  </div>
                )}
              </section>

              {/* Waterfall + Indirect Costs + Affordability */}
              <div className="grid gap-5 md:grid-cols-12">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-7">
                  <h2 className="mb-3 text-base font-bold text-slate-900">
                    {ak.waterfallTitle}
                  </h2>
                  <RealCostWaterfallChart
                    result={realResult}
                    worstCase={worstCase}
                    labels={ak.waterfallSteps}
                  />
                </section>

                <div className="space-y-4 md:col-span-5">
                  <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm text-xs">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Users className="h-4 w-4 text-brand-700" />
                      <span>{ak.indirectBreakdownTitle}</span>
                    </div>
                    <div className="mt-3 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-slate-600">
                          Travel ({realResult.distanceKm} km × {realResult.indirectCosts.trips} trips)
                        </span>
                        <span className="font-bold">
                          {formatInr(realResult.indirectCosts.travel)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Food & lodging</span>
                        <span className="font-bold">
                          {formatInr(realResult.indirectCosts.lodgingAndFood)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Lost daily wages</span>
                        <span className="font-bold">
                          {formatInr(realResult.indirectCosts.lostWages)}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <Wallet className="h-4 w-4 text-brand-700" />
                        <span>{ak.affordabilityTitle}</span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          realResult.affordability.status === "Comfortable"
                            ? "bg-emerald-100 text-emerald-800"
                            : realResult.affordability.status === "Tight"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {realResult.affordability.status}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-700">
                      {ak.affordabilityStatuses[realResult.affordability.status]}
                    </p>
                    <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          realResult.affordability.status === "Comfortable"
                            ? "bg-emerald-600"
                            : realResult.affordability.status === "Tight"
                            ? "bg-amber-500"
                            : "bg-red-600"
                        }`}
                        style={{
                          width: `${
                            realResult.realOutOfPocket.p90 > 0
                              ? Math.min(
                                  100,
                                  Math.round(
                                    (realResult.affordability.savings /
                                      realResult.realOutOfPocket.p90) *
                                      100
                                  )
                                )
                              : 100
                          }%`,
                        }}
                      />
                    </div>
                    {realResult.affordability.shortfallP90 > 0 && (
                      <p className="mt-2 text-xs font-bold text-red-700">
                        {ak.shortfallLabel}:{" "}
                        {formatInr(realResult.affordability.shortfallP90)}
                      </p>
                    )}
                  </section>
                </div>
              </div>

              {/* Ranked Levers */}
              {realResult.levers.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="h-5 w-5 text-brand-700" />
                    <h2 className="text-base font-bold text-slate-900">
                      {ak.leversTitle}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{ak.leversSub}</p>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {realResult.levers.map((lever) => (
                      <div
                        key={lever.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-brand-200/80 bg-brand-50/40 p-4"
                      >
                        <p className="text-xs font-semibold text-slate-800 sm:text-sm">
                          {lang === "hi" ? lever.titleHi : lever.titleEn}
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                            <IndianRupee className="h-3 w-3" />−
                            {formatInr(lever.savingsInr)}
                          </span>
                          {(lever.targetHospitalId || lever.targetRoomType) && (
                            <button
                              type="button"
                              onClick={() => handleApplyLever(lever)}
                              className="min-h-[34px] rounded-xl bg-brand-700 px-3 py-1 text-xs font-bold text-white hover:bg-brand-800"
                            >
                              {ak.applyLever}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB 3: ACROSS CITIES */}
          {activeView === "cities" && stickerResult && calcTreatment && (
            <StockCityCostCharts
              baseCityName={
                treatmentCityFilter === "All"
                  ? (calcHospital ? getHospitalCityName(calcHospital) : "") ||
                    calcSituation.city
                  : treatmentCityFilter
              }
              treatment={calcTreatment}
              hospitalType={calcHospital?.type ?? calcSituation.hospitalType}
              roomType={calcSituation.roomType}
              ageBand={calcSituation.age70Plus ? "56+" : calcSituation.ageBand}
            />
          )}
        </div>
      </div>

      {/* Synthetic Data & Eligibility Disclaimer */}
      <div
        role="note"
        className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs font-medium text-amber-900"
      >
        <div className="flex items-center gap-2 font-bold">
          <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" />
          <span>DATA &amp; ELIGIBILITY NOTICE</span>
        </div>
        <ul className="list-disc space-y-1 pl-5">
          {ak.disclaimers.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function CostPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-96 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      }
    >
      <MergedCostContent />
    </Suspense>
  );
}
