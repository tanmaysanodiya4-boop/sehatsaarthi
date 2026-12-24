"use client";

import { hospitalTel } from "@/lib/phone";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Ambulance,
  ArrowRight,
  Award,
  Building2,
  Calculator,
  Check,
  GitCompare,
  LocateFixed,
  MapPin,
  Navigation,
  PhoneCall,
  Sliders,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import {
  getAllTreatments,
  getHomeTowns,
  getHospitalById,
  getTreatmentById,
} from "@/lib/data";
import { useDataTrust } from "@/lib/dataProvider";
import { estimateForHospital } from "@/lib/costEstimator";
import { calculateRealCost } from "@/lib/realCost";
import { DataSources } from "@/components/DataSources";
import {
  CITY_CENTERS,
  computeDistanceMetrics,
  getNearestCity,
  haversineDistanceKm,
  type Coordinates,
} from "@/lib/geo";
import { useLocation } from "@/lib/locationProvider";
import { LocationChip } from "@/components/LocationChip";
import { useSituation } from "@/lib/situation";
import { SituationBar } from "@/components/SituationBar";
import { useCompare } from "@/lib/compareStore";
import { usePartners } from "@/components/PartnerRequestDialog";
import { PatientRating, TrustedTag } from "@/components/TrustedPartner";
import { useLang } from "@/lib/i18n";
import { countFacilityEvent } from "@/lib/facilityEvents";
import {
  DEFAULT_PREFERENCES,
  pickExplanation,
  rankHospitals,
  type CompareCandidate,
  type PreferenceSliders,
  type RankedHospital,
} from "@/lib/recommend";
import type { City, Hospital, HospitalType } from "@/lib/types";
import {
  CompareBreakdownChart,
  CompareCostDistanceChart,
  CompareCriteriaRadarChart,
  CompareScoreChart,
} from "@/components/CompareCharts";
import { formatInr } from "@/components/CostCharts";
import { SensitiveCareBanner } from "@/components/SensitiveCareBanner";
import { AddToPlanFlow } from "@/components/AddToPlanFlow";

const CITIES: City[] = ["Bhopal", "Indore", "Jabalpur"];

const TYPE_BADGE_CLASSES: Record<HospitalType, string> = {
  private: "bg-brand-50 text-brand-700 ring-brand-200",
  government: "bg-blue-50 text-blue-700 ring-blue-200",
  trust: "bg-orange-50 text-orange-700 ring-orange-200",
};

function CompareContent() {
  const { lang, t } = useLang();
  const cmp = t.comparePage;
  const cp = t.costPage;
  const hp = t.hospitalsPage;
  const searchParams = useSearchParams();

  const { selectedIds, removeCompare } = useCompare();
  const {
    facilities: liveFacilities,
    treatments: liveTreatments,
    towns: liveTowns,
    showDemoRatings,
    loading: dataLoading,
    ensureFacilities,
  } = useDataTrust();

  const treatments = liveTreatments.length > 0 ? liveTreatments : getAllTreatments();
  const towns = liveTowns.length > 0 ? liveTowns : getHomeTowns();
  const { situation, updateSituation, hydrated } = useSituation();

  // Live compare RPC details hydrated per activeIds + treatmentId + roomType
  const [liveCompareMap, setLiveCompareMap] = useState<
    Record<
      string,
      {
        approx_road_km: number | null;
        pmjay_empanelled: boolean | null;
        nabh_status: string | null;
        quality_index: number | null;
        quality_confidence: number | null;
        demo_rating: number | null;
        demo_rating_count: number | null;
        price_low: number | null;
        price_mid: number | null;
        price_high: number | null;
        hbp_reference: number | null;
        hbp_provenance: string;
        available_services: string[];
        unknown_services: string[];
        doctor_count: number;
        specialty_doctor_count: number;
        specialty_fee_min: number | null;
        specialty_fee_max: number | null;
        provenance: string;
        confidence: number;
      }
    >
  >({});

  const [useRealCostRanking, setUseRealCostRanking] = useState<boolean>(true);

  // Support URL overrides ?ids=h1,h2,h3,h4&treatment=<id>
  const urlIds = useMemo(() => {
    const raw = searchParams.get("ids");
    if (!raw) return null;
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
  }, [searchParams]);

  const urlTreatmentId = searchParams.get("treatment");

  useEffect(() => {
    if (hydrated && urlTreatmentId && getTreatmentById(urlTreatmentId)) {
      updateSituation({ treatmentId: urlTreatmentId });
    }
  }, [hydrated, urlTreatmentId, updateSituation]);

  const treatmentId =
    urlTreatmentId && getTreatmentById(urlTreatmentId)
      ? urlTreatmentId
      : situation.treatmentId;
  const roomType = situation.roomType;
  const homeTownId = situation.homeTownId;

  const [selectedCity, setSelectedCity] = useState<City>(situation.city);
  const [userGps, setUserGps] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoWarning, setGeoWarning] = useState<string | null>(null);
  const sharedLoc = useLocation();
  const [preferences, setPreferences] =
    useState<PreferenceSliders>(DEFAULT_PREFERENCES);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setBooting(false), 150);
    return () => clearTimeout(timer);
  }, []);

  const activeIds = urlIds && urlIds.length > 0 ? urlIds : selectedIds;

  useEffect(() => {
    const missing = activeIds.filter((id) => !liveFacilities.some((f) => f.id === id));
    if (missing.length > 0) ensureFacilities(missing);
  }, [activeIds, liveFacilities, ensureFacilities]);

  const comparedHospitals = useMemo<Hospital[]>(() => {
    return activeIds
      .map(
        (id) =>
          liveFacilities.find((f) => f.id === id) ?? getHospitalById(id)
      )
      .filter((h): h is Hospital => Boolean(h));
  }, [activeIds, liveFacilities]);

  const referenceCoords: Coordinates =
    userGps ??
    (sharedLoc.hasExplicitLocation
      ? sharedLoc.coords
      : CITY_CENTERS[selectedCity]);

  // Fetch server-side PostGIS / HBP / Demo Doctors comparison details when activeIds/treatment change
  useEffect(() => {
    if (activeIds.length < 2) return;
    let active = true;
    countFacilityEvent("compare_select", activeIds);
    fetch("/api/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ids: activeIds,
        procedureId: treatmentId,
        roomType,
        originLat: referenceCoords.lat,
        originLng: referenceCoords.lng,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.rows) return;
        const map: typeof liveCompareMap = {};
        for (const row of json.rows) {
          map[row.facility_id] = row;
        }
        setLiveCompareMap(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeIds, treatmentId, roomType, referenceCoords.lat, referenceCoords.lng]);

  // Default city center to first hospital's city if user hasn't picked GPS
  useEffect(() => {
    if (!userGps && comparedHospitals.length > 0) {
      setSelectedCity(comparedHospitals[0].city);
    }
  }, [comparedHospitals, userGps]);

  const selectedTreatment = useMemo(
    () =>
      treatments.find((t) => t.id === treatmentId) ??
      getTreatmentById(treatmentId) ??
      treatments[0],
    [treatmentId, treatments]
  );

  const handleUseMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoWarning(`${hp.gpsDeniedFallback} ${selectedCity}`);
      return;
    }
    setLocating(true);
    setGeoWarning(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserGps(coords);
        setSelectedCity(getNearestCity(coords));
        setLocating(false);
      },
      () => {
        setGeoWarning(`${hp.gpsDeniedFallback} ${selectedCity}`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  // Build candidates strictly using /lib/costEstimator.ts and /lib/realCost.ts
  const candidates = useMemo<CompareCandidate[]>(() => {
    if (!selectedTreatment) return [];
    const homeTownOverride = towns.find((tw) => tw.id === homeTownId);
    const allHospitalsOverride = liveFacilities;
    return comparedHospitals.map((hospital) => {
      const distanceKm = haversineDistanceKm(
        referenceCoords.lat,
        referenceCoords.lng,
        hospital.lat,
        hospital.lng
      );

      const est = estimateForHospital({
        hospital,
        treatmentId: selectedTreatment.id,
        roomType,
        ageBand: situation.age70Plus ? "56+" : situation.ageBand,
        treatmentOverride: selectedTreatment,
      });

      const realRes = calculateRealCost({
        treatmentId: selectedTreatment.id,
        hospitalId: hospital.id,
        roomType,
        homeTownId,
        attendants: situation.attendants,
        savings: situation.savings,
        privateInsuranceCover: situation.privateInsuranceCover,
        eligibility: {
          hasAyushmanCard: situation.hasAyushmanCard,
          age70Plus: situation.age70Plus,
          incomeBand: situation.incomeBand,
        },
        treatmentOverride: selectedTreatment,
        hospitalOverride: hospital,
        homeTownOverride,
        allHospitalsOverride,
      });

      return {
        hospital,
        distanceKm,
        estimatedCost: est?.estimatedCost ?? 0,
        costLow: est?.costLow ?? 0,
        costHigh: est?.costHigh ?? 0,
        itemized: est?.itemized ?? {
          consultation: 0,
          diagnostics: 0,
          procedure: 0,
          medicines: 0,
          followUp: 0,
        },
        realOutOfPocket: realRes?.realOutOfPocket.expected,
        realOutOfPocketLow: realRes?.realOutOfPocket.low,
        realOutOfPocketHigh: realRes?.realOutOfPocket.high,
        schemeCoverage: realRes?.schemeCoverage.expected ?? 0,
        travelCost: realRes?.indirectCosts.travel ?? 0,
        pmjayEmpanelled: realRes?.pmjayEmpanelled ?? false,
      };
    });
  }, [
    comparedHospitals,
    selectedTreatment,
    roomType,
    referenceCoords,
    homeTownId,
    situation.age70Plus,
    situation.ageBand,
    situation.attendants,
    situation.savings,
    situation.privateInsuranceCover,
    situation.hasAyushmanCard,
    situation.incomeBand,
    towns,
    liveFacilities,
  ]);

  const { trustedIds, byId: partnerById, ratings: patientRatings } = usePartners();
  const ranked = useMemo<RankedHospital[]>(() => {
    if (!selectedTreatment || candidates.length === 0) return [];
    return rankHospitals(candidates, selectedTreatment, preferences, {
      useRealCost: useRealCostRanking,
      trustedIds,
    });
  }, [candidates, selectedTreatment, preferences, useRealCostRanking, trustedIds]);

  const topPick = ranked[0];

  const renderBadges = (item: RankedHospital) => (
    <div className="flex flex-wrap gap-1.5">
      {item.badges.bestValue && (
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-700 px-2.5 py-0.5 text-2xs font-bold text-white">
          <Award className="h-3 w-3" />
          {cmp.badges.bestValue}
        </span>
      )}
      {item.badges.lowestCost && (
        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-2xs font-bold text-emerald-800">
          {cmp.badges.lowestCost}
        </span>
      )}
      {item.badges.nearest && (
        <span className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-0.5 text-2xs font-bold text-sky-800">
          {cmp.badges.nearest}
        </span>
      )}
      {trustedIds.has(item.candidate.hospital.id) && (
        <TrustedTag hi={lang === "hi"} demo={partnerById.get(item.candidate.hospital.id)?.is_demo ?? true} />
      )}
      {item.partnerBonus > 0 && (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-2xs font-bold text-slate-700">
          {lang === "hi" ? `स्कोर में पार्टनर के +${item.partnerBonus}` : `Score includes +${item.partnerBonus} as partner`}
        </span>
      )}
      {patientRatings[item.candidate.hospital.id] && <PatientRating rating={patientRatings[item.candidate.hospital.id]} hi={lang === "hi"} />}
    </div>
  );

  // A shared or Saarthi link: wait for the hospitals instead of asking the user to pick them.
  if (booting || (dataLoading && activeIds.length >= 2 && comparedHospitals.length < activeIds.length)) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  // Empty State (< 2 hospitals selected)
  if (comparedHospitals.length < 2) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-6">
        <div
          role="note"
          className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <span>{cmp.noteBanner}</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <GitCompare className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {cmp.emptyTitle}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            {cmp.emptyDesc}
          </p>
          <Link
            href="/hospitals"
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-brand-700 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-brand-800"
          >
            <Building2 className="h-4 w-4" />
            <span>{cmp.goToHospitalsBtn}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden">
      {/* Visible Indicative Data Disclaimer */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <span>{cmp.noteBanner}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {cmp.title}
          </h1>
          <p className="text-sm text-slate-600">{cmp.subtitle}</p>
          <LocationChip />
        </div>
        <Link
          href="/find-care"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-brand-50 hover:text-brand-700"
        >
          <Building2 className="h-4 w-4 text-brand-700" />
          <span>{cmp.addMoreHospitals}</span>
        </Link>
      </div>

      {/* Shared Situation Bar */}
      <SituationBar />

      {/* Configuration + Preference Sliders */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Distance Anchor + Real-Cost Ranking Toggle */}
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900">
            {cmp.configTitle}
          </h2>
          <p className="text-xs text-slate-600">
            {lang === "hi"
              ? "इलाज, शहर, कमरा व आयुष्मान विवरण ऊपर साझा स्थिति से लिए गए हैं।"
              : "Treatment, home town, room preference, and Ayushman eligibility come from your shared situation above."}
          </p>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              {hp.youLabel}
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locating}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                  userGps
                    ? "bg-brand-700 text-white"
                    : "border border-brand-700 bg-brand-50 text-brand-700"
                }`}
              >
                <LocateFixed className="h-3.5 w-3.5" />
                <span>{locating ? hp.locating : hp.useMyLocation}</span>
              </button>
              {CITIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setUserGps(null);
                    setGeoWarning(null);
                    setSelectedCity(c);
                  }}
                  className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    !userGps && selectedCity === c
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  {cp.cities[c]}
                </button>
              ))}
            </div>
            {geoWarning && (
              <p className="text-xs text-amber-700">{geoWarning}</p>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3">
            <label className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-brand-200 bg-brand-50/60 px-3 text-xs font-bold text-brand-700">
              <input
                type="checkbox"
                checked={useRealCostRanking}
                onChange={(e) => setUseRealCostRanking(e.target.checked)}
                className="h-4 w-4 rounded text-brand-700"
              />
              <span>{cmp.rankByRealCost}</span>
            </label>
          </div>
        </section>

        {/* Live Priority Sliders */}
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-brand-700" />
            <h2 className="text-base font-bold text-slate-900">
              {cmp.slidersTitle}
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["lowCost", cmp.sliders.lowCost],
                ["nearby", cmp.sliders.nearby],
                ["quality", cmp.sliders.quality],
                ["facilities", cmp.sliders.facilities],
              ] as Array<[keyof PreferenceSliders, string]>
            ).map(([key, label]) => (
              <div
                key={key}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5"
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-800">{label}</span>
                  <span className="rounded-lg bg-brand-50 px-2 py-0.5 font-bold text-brand-700">
                    {preferences[key]} / 5
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={1}
                  value={preferences[key]}
                  onChange={(e) =>
                    setPreferences((prev) => ({
                      ...prev,
                      [key]: Number(e.target.value),
                    }))
                  }
                  className="mt-2 w-full accent-brand-700"
                />
              </div>
            ))}
          </div>

          {/* Live Rank Preview Strip */}
          <div className="grid gap-2 pt-1 sm:grid-cols-3">
            {ranked.map((r) => (
              <div
                key={r.candidate.hospital.id}
                className={`rounded-xl border p-3 transition-all duration-300 ${
                  r.rank === 1
                    ? "border-brand-700 bg-brand-50/60 shadow-xs"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-brand-700">#{r.rank}</span>
                  <span className="text-slate-900">{r.totalScore} / 100</span>
                </div>
                <p className="mt-1 truncate text-xs font-semibold text-slate-800">
                  {r.candidate.hospital.name}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Sensitive Care Banner (Mental Health items) */}
      {selectedTreatment?.sensitive && <SensitiveCareBanner />}

      {/* Highlighted "Our Recommendation" Card */}
      {topPick && (
        <section className="rounded-2xl border-2 border-brand-700 bg-gradient-to-br from-brand-50/80 via-white to-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-3 py-1 text-xs font-bold text-white">
                  <Sparkles className="h-3.5 w-3.5" />
                  {cmp.recommendationTitle}
                </span>
                {renderBadges(topPick)}
              </div>

              <h2 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
                {topPick.candidate.hospital.name}
              </h2>

              <p className="text-sm leading-relaxed text-slate-700">
                <span className="font-bold text-brand-700">
                  {cmp.whyRecommended}:{" "}
                </span>
                {pickExplanation(topPick, lang)}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-start gap-2 rounded-2xl bg-white p-4 ring-1 ring-brand-200 md:items-end">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {cmp.scoreLabel}
              </span>
              <span className="text-3xl font-black text-brand-700">
                {topPick.totalScore}
                <span className="text-base font-bold text-slate-400">/100</span>
              </span>
              <span className="text-xs font-semibold text-slate-700">
                {useRealCostRanking && topPick.candidate.realOutOfPocket !== undefined
                  ? `${cmp.rows.realCost}: ${formatInr(
                      topPick.candidate.realOutOfPocket
                    )}`
                  : formatInr(topPick.candidate.estimatedCost)}
              </span>

              <Link
                href={asliKharchaHref(selectedTreatment.id, topPick.candidate.hospital.id)}
                className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-300 hover:shadow-md"
              >
                <Calculator className="h-4 w-4" />
                {lang === "hi" ? "इस अस्पताल का असली खर्च निकालें" : "Calculate Asli Kharcha here"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>

              <AddToPlanFlow
                treatmentId={selectedTreatment.id}
                treatmentName={selectedTreatment.name}
                hospitalId={topPick.candidate.hospital.id}
                hospitalName={topPick.candidate.hospital.name}
                city={topPick.candidate.hospital.city}
                department={selectedTreatment.specialty}
                estimateLow={topPick.candidate.costLow}
                estimateHigh={topPick.candidate.costHigh}
                realOutOfPocketBudget={topPick.candidate.realOutOfPocketHigh}
                buttonLabel={cmp.saveToPlanBtn}
                buttonClassName="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-800"
              />
            </div>
          </div>
        </section>
      )}

      {/* Charts: each answers one question */}
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">{lang === "hi" ? "कुल स्कोर, सबसे अच्छा पहले" : "Overall score, best first"}</h2>
          <p className="mb-3 mt-0.5 text-xs text-slate-500">{lang === "hi" ? "ऊपर की आपकी प्राथमिकताओं पर आधारित। ज़्यादा बेहतर।" : "Based on your priorities above. Higher is better."}</p>
          <CompareScoreChart ranked={ranked} label={lang === "hi" ? "स्कोर" : "Score"} />
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">{lang === "hi" ? "असली खर्च बनाम दूरी" : "Real cost vs distance"}</h2>
          <p className="mb-3 mt-0.5 text-xs text-slate-500">{lang === "hi" ? "नीचे-बाएँ = सबसे सस्ता और पास। बड़ा बिंदु = ऊँचा स्कोर।" : "Bottom-left is cheapest and nearest. Bigger dot = higher score."}</p>
          <CompareCostDistanceChart ranked={ranked} costLabel={cmp.rows.realCost} distanceLabel={lang === "hi" ? "दूरी (किमी)" : "Distance (km)"} />
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">{lang === "hi" ? "अस्पताल का बिल कहाँ जाता है" : "Where the hospital bill goes"}</h2>
          <p className="mb-3 mt-0.5 text-xs text-slate-500">{lang === "hi" ? "अनुमानित बिल का हर हिस्सा, आमने-सामने।" : "Each part of the estimated bill, side by side."}</p>
          <CompareBreakdownChart ranked={ranked} labels={cp.breakdownLabels} />
        </section>

        {/* Radar Chart (Criteria Balance — duplicate cost bar & compact Asli Kharcha cards removed) */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-base font-bold text-slate-900">
            {cmp.charts.radarTitle}
          </h2>
          {selectedTreatment && topPick && (
            <Link
              href={asliKharchaHref(selectedTreatment.id, topPick.candidate.hospital.id)}
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
            >
              <span>
                {lang === "hi"
                  ? "पूरा खर्च विवरण / शहर तुलना खोलें"
                  : "Open full cost breakdown & city charts"}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
        <CompareCriteriaRadarChart
          ranked={ranked}
          axisLabels={cmp.charts.axes}
        />
      </section>
      </div>

      {/* Side-by-Side Comparison: Horizontal Swipe Cards on Mobile + Full Table on Desktop */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
            {cmp.tableTitle}
          </h2>
          <span className="text-xs font-medium text-slate-500 lg:hidden">
            {cmp.swipeHint}
          </span>
        </div>

        {/* Mobile Horizontal Swipe Cards */}
        <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 lg:hidden">
          {ranked.map((item) => {
            const h = item.candidate.hospital;
            return (
              <div
                key={h.id}
                className={`w-[86vw] max-w-[360px] shrink-0 snap-center space-y-4 rounded-2xl border bg-white p-5 shadow-sm transition-all duration-300 ${
                  item.rank === 1
                    ? "border-brand-700 ring-1 ring-brand-700/30"
                    : "border-slate-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-brand-700">
                      #{item.rank} · {item.totalScore}/100
                    </span>
                    <h3 className="mt-0.5 text-base font-bold text-slate-900">
                      {h.name}
                    </h3>
                    <span
                      className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-2xs font-semibold ring-1 ${
                        TYPE_BADGE_CLASSES[h.type]
                      }`}
                    >
                      {hp.types[h.type]}
                    </span>
                  </div>
                  {!urlIds && (
                    <button
                      type="button"
                      onClick={() => removeCompare(h.id)}
                      aria-label={cmp.removeHospital}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {renderBadges(item)}

                <div className="rounded-xl bg-slate-50 p-3 text-xs">
                  <span className="font-bold text-slate-700">
                    {item.rank === 1 ? cmp.whyRecommended : cmp.tradeOffLabel}:{" "}
                  </span>
                  <span className="text-slate-600">
                    {pickExplanation(item, lang)}
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-2.5 space-y-1">
                    {liveCompareMap[h.id]?.hbp_reference && (
                      <div className="flex justify-between text-2xs text-slate-600">
                        <span>HBP Reference</span>
                        <span className="font-bold text-slate-900">
                          {formatInr(liveCompareMap[h.id]!.hbp_reference!)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-600">{cmp.rows.costRange}</span>
                      <span className="font-bold text-slate-900">
                        {formatInr(item.candidate.costLow)} –{" "}
                        {formatInr(item.candidate.costHigh)}
                      </span>
                    </div>
                    {item.candidate.realOutOfPocket !== undefined && (
                      <div className="flex justify-between">
                        <span className="font-bold text-brand-700">
                          {cmp.rows.realCost}
                        </span>
                        <span className="font-extrabold text-brand-700">
                          {formatInr(item.candidate.realOutOfPocketLow ?? 0)} –{" "}
                          {formatInr(item.candidate.realOutOfPocketHigh ?? 0)}
                        </span>
                      </div>
                    )}
                    {selectedTreatment && (
                      <Link
                        href={asliKharchaHref(selectedTreatment.id, h.id)}
                        className="mt-2 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-3 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-md"
                      >
                        <Calculator className="h-4 w-4" />
                        {lang === "hi" ? "इसका असली खर्च निकालें" : "Calculate Asli Kharcha"}
                      </Link>
                    )}
                  </div>
                  {(() => {
                    const dm = computeDistanceMetrics(
                      referenceCoords.lat,
                      referenceCoords.lng,
                      h.lat,
                      h.lng
                    );
                    return (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{cmp.rows.distance}</span>
                        <span className="text-right font-semibold text-brand-700">
                          {dm.straightKm} km · {lang === "hi" ? dm.travelLabelHi : dm.travelLabelEn}
                        </span>
                      </div>
                    );
                  })()}
                  <div className="flex justify-between">
                    <span className="text-slate-500">{cmp.rows.rating}</span>
                    <span className="font-semibold text-amber-600">
                      {h.rating.toFixed(1)} ★
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{cmp.rows.emergency}</span>
                    <span
                      className={`font-semibold ${
                        h.hasEmergency ? "text-emerald-700" : "text-slate-500"
                      }`}
                    >
                      {h.hasEmergency ? cmp.yesLabel : cmp.noLabel}
                    </span>
                  </div>
                </div>

                {/* Required Facilities Checklist */}
                <div className="space-y-1.5 border-t border-slate-100 pt-3">
                  <p className="text-xs font-bold text-slate-700">
                    {cmp.rows.requiredFacilities}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-2xs">
                    {item.facilityChecks.map((fc) => (
                      <div
                        key={fc.label}
                        className="flex items-center gap-1 text-slate-700"
                      >
                        {fc.available ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <X className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                        )}
                        <span className="truncate">{fc.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  {hospitalTel(h.phone) && (
                  <a
                    href={hospitalTel(h.phone)!}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3 py-2 text-xs font-bold text-white"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    <span>{hp.callBtn}</span>
                  </a>
                  )}
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    <Navigation className="h-3.5 w-3.5 text-brand-700" />
                    <span>{hp.directionsBtn}</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Side-by-Side Table */}
        <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm lg:block">
          <table
            className="w-full table-fixed text-left text-sm"
            style={{ minWidth: 192 + ranked.length * 230 }}
          >
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80">
                <th className="w-48 p-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {cmp.tableTitle}
                </th>
                {ranked.map((item) => {
                  const h = item.candidate.hospital;
                  return (
                    <th key={h.id} className="p-4 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-xs font-bold text-brand-700">
                            <span>#{item.rank}</span>
                            <span>·</span>
                            <span>{item.totalScore} / 100</span>
                          </div>
                          <div className="text-base font-bold text-slate-900">
                            {h.name}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-2xs font-semibold ring-1 ${
                                TYPE_BADGE_CLASSES[h.type]
                              }`}
                            >
                              {hp.types[h.type]}
                            </span>
                            {h.provenance === "hospital_verified" && (
                              <span className="inline-flex rounded-full bg-brand-100 px-2 py-0.5 text-2xs font-bold uppercase text-brand-700">
                                Hospital-verified
                              </span>
                            )}
                            {h.erStatus && (
                              <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-2xs font-bold uppercase text-emerald-800 ring-1 ring-emerald-200">
                                ER {h.erStatus} · ICU {h.icuBedsFree ?? 0}
                                {h.availabilityUpdatedAt
                                  ? ` (${Math.max(
                                      0,
                                      Math.round(
                                        (Date.now() -
                                          new Date(h.availabilityUpdatedAt).getTime()) /
                                          60_000
                                      )
                                    )}m ago)`
                                  : ""}
                              </span>
                            )}
                          </div>
                          {renderBadges(item)}
                        </div>
                        {!urlIds && (
                          <button
                            type="button"
                            onClick={() => removeCompare(h.id)}
                            aria-label={cmp.removeHospital}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* Rationale / Trade-off Row */}
              <tr>
                <td className="p-4 text-xs font-bold text-slate-600">
                  {cmp.whyRecommended} / {cmp.tradeOffLabel}
                </td>
                {ranked.map((item) => (
                  <td
                    key={item.candidate.hospital.id}
                    className="p-4 text-xs leading-relaxed text-slate-700"
                  >
                    {pickExplanation(item, lang)}
                  </td>
                ))}
              </tr>

              {/* Unified Price Block (HBP Ref + Modeled Range + Real Cost + /cost link) */}
              <tr>
                <td className="p-4 align-top text-xs font-bold text-slate-600">
                  {lang === "hi" ? "अनुमान और असली खर्च" : "Price & Real Cost"}
                </td>
                {ranked.map((item) => {
                  const h = item.candidate.hospital;
                  const liveRow = liveCompareMap[h.id];
                  const overrideMatch = h.hospitalReportedOverrides?.find(
                    (o) =>
                      o.procedureId === selectedTreatment?.id &&
                      o.roomType === roomType
                  );
                  return (
                    <td key={h.id} className="p-4 align-top space-y-2">
                      {liveRow?.hbp_reference && (
                        <div className="text-2xs text-slate-600">
                          HBP Ref:{" "}
                          <span className="font-bold text-slate-900">
                            {formatInr(liveRow.hbp_reference)}
                          </span>{" "}
                          <span className={`rounded px-1.5 py-0.5 text-2xs font-semibold ${liveRow.hbp_provenance === "official" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
                            {liveRow.hbp_provenance === "official"
                              ? "Official"
                              : "Modeled"}
                          </span>
                        </div>
                      )}
                      <div>
                        <div className="text-2xs text-slate-500">
                          {cmp.rows.costRange}
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {formatInr(
                            overrideMatch
                              ? overrideMatch.priceLow
                              : item.candidate.costLow
                          )}{" "}
                          –{" "}
                          {formatInr(
                            overrideMatch
                              ? overrideMatch.priceHigh
                              : item.candidate.costHigh
                          )}
                        </div>
                        {overrideMatch && (
                          <span className="mt-0.5 inline-flex rounded-full bg-brand-50 px-2 py-0.5 text-2xs font-bold text-brand-700 ring-1 ring-brand-200">
                            Hospital-reported
                          </span>
                        )}
                      </div>

                      <div className="rounded-xl bg-brand-50/70 p-2.5 ring-1 ring-brand-100">
                        <div className="text-2xs font-bold text-brand-700">
                          {cmp.rows.realCost}
                        </div>
                        <div className="text-base font-extrabold text-brand-700">
                          {item.candidate.realOutOfPocket !== undefined
                            ? `${formatInr(
                                item.candidate.realOutOfPocketLow ?? 0
                              )} – ${formatInr(
                                item.candidate.realOutOfPocketHigh ?? 0
                              )}`
                            : "—"}
                        </div>
                        <div className="mt-0.5 text-2xs text-slate-600">
                          {cmp.rows.pmjayCover}:{" "}
                          {formatInr(item.candidate.schemeCoverage ?? 0)}
                        </div>
                      </div>

                      {selectedTreatment && (
                        <Link
                          href={asliKharchaHref(selectedTreatment.id, h.id)}
                          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-brand-700 px-4 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-md"
                        >
                          <Calculator className="h-4 w-4" />
                          <span>
                            {lang === "hi"
                              ? "इसका असली खर्च निकालें"
                              : "Calculate Asli Kharcha"}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Itemized Breakdown */}
              <tr>
                <td className="p-4 align-top text-xs font-bold text-slate-600">
                  {cmp.rows.itemized}
                </td>
                {ranked.map((item) => {
                  const it = item.candidate.itemized;
                  return (
                    <td
                      key={item.candidate.hospital.id}
                      className="p-4 text-xs text-slate-700"
                    >
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span>{cp.breakdownLabels.consultation}</span>
                          <span className="font-semibold">
                            {formatInr(it.consultation)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{cp.breakdownLabels.diagnostics}</span>
                          <span className="font-semibold">
                            {formatInr(it.diagnostics)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{cp.breakdownLabels.procedure}</span>
                          <span className="font-semibold">
                            {formatInr(it.procedure)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{cp.breakdownLabels.medicines}</span>
                          <span className="font-semibold">
                            {formatInr(it.medicines)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>{cp.breakdownLabels.followUp}</span>
                          <span className="font-semibold">
                            {formatInr(it.followUp)}
                          </span>
                        </div>
                      </div>
                    </td>
                  );
                })}
              </tr>

              {/* Distance & Approximate Road Distance */}
              <tr>
                <td className="p-4 text-xs font-bold text-slate-600">
                  {cmp.rows.distance} / Road (Approx)
                </td>
                {ranked.map((item) => {
                  const liveRow = liveCompareMap[item.candidate.hospital.id];
                  const dm = computeDistanceMetrics(
                    referenceCoords.lat,
                    referenceCoords.lng,
                    item.candidate.hospital.lat,
                    item.candidate.hospital.lng
                  );
                  const roadKm = liveRow?.approx_road_km ?? dm.approxRoadKm;
                  return (
                    <td
                      key={item.candidate.hospital.id}
                      className="p-4 font-semibold text-brand-700"
                    >
                      <div className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {item.candidate.distanceKm} km ({item.candidate.hospital.cityName || item.candidate.hospital.city})
                        </span>
                      </div>
                      <div className="mt-0.5 text-2xs font-medium text-slate-500">
                        ~{roadKm} km approx. road · {lang === "hi" ? dm.travelLabelHi : dm.travelLabelEn.split(" · ")[1]}
                      </div>
                    </td>
                  );
                })}
              </tr>

              {/* Quality Index, Accreditation, HBP Ref & Specialty Doctors (Data Trust Layer) */}
              <tr>
                <td className="p-4 align-top text-xs font-bold text-slate-600">
                  Quality Index &amp; Data Confidence
                </td>
                {ranked.map((item) => {
                  const h = item.candidate.hospital;
                  const liveRow = liveCompareMap[h.id];
                  const qi = liveRow?.quality_index ?? h.qualityIndex;
                  const conf = liveRow?.quality_confidence ?? h.qualityConfidence ?? h.confidence;
                  return (
                    <td key={h.id} className="p-4 text-xs space-y-1">
                      <div className="font-extrabold text-slate-900">
                        {qi !== undefined && qi !== null ? `${qi} / 100` : "—"}
                        <span className="ml-1.5 rounded bg-brand-50 px-1.5 py-0.5 text-2xs font-bold text-brand-700">
                          Modeled
                        </span>
                      </div>
                      <div className="text-2xs text-slate-600">
                        Confidence:{" "}
                        <span className="font-bold">
                          {conf !== undefined && conf !== null ? `${Math.round(conf * 100)}%` : "—"}
                        </span>
                      </div>
                      <div className="text-2xs text-slate-600">
                        NABH: {liveRow?.nabh_status || h.nabhStatus || "Unknown (NULL)"}
                      </div>
                      <div className="text-2xs text-slate-600">
                        PM-JAY:{" "}
                        {liveRow?.pmjay_empanelled === true || h.pmjayStatus === true
                          ? "Verified"
                          : liveRow?.pmjay_empanelled === false
                          ? "Not Empanelled"
                          : "Unknown (NULL)"}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-4 align-top text-xs font-bold text-slate-600">
                  HBP Ref &amp; Specialty Doctors (Demo)
                </td>
                {ranked.map((item) => {
                  const h = item.candidate.hospital;
                  const liveRow = liveCompareMap[h.id];
                  return (
                    <td key={h.id} className="p-4 text-xs space-y-1">
                      <div>
                        HBP Ref:{" "}
                        <span className="font-bold text-slate-900">
                          {liveRow?.hbp_reference ? formatInr(liveRow.hbp_reference) : "—"}
                        </span>{" "}
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-2xs font-semibold text-amber-900">
                          {liveRow?.hbp_provenance === "official" ? "Official" : "Modeled pending"}
                        </span>
                      </div>
                      {liveRow?.price_low && liveRow?.price_high && (
                        <div className="text-2xs text-brand-700 font-semibold">
                          Modeled ({roomType}): {formatInr(liveRow.price_low)}–{formatInr(liveRow.price_high)}
                        </div>
                      )}
                      <div className="text-2xs text-slate-700">
                        Doctors ({selectedTreatment?.specialty}):{" "}
                        <span className="font-bold">{liveRow?.specialty_doctor_count ?? "—"}</span>
                        {liveRow?.specialty_fee_min !== null && liveRow?.specialty_fee_min !== undefined && (
                          <span>
                            {" "}
                            · Fee {formatInr(liveRow.specialty_fee_min)}–
                            {formatInr(liveRow.specialty_fee_max ?? liveRow.specialty_fee_min)}
                          </span>
                        )}
                        <span className="ml-1 rounded bg-amber-100 px-1 text-2xs font-bold text-amber-900">
                          Demo
                        </span>
                      </div>
                      {liveRow?.unknown_services && liveRow.unknown_services.length > 0 && (
                        <div className="text-2xs text-amber-800">
                          Not recorded (unknown): {liveRow.unknown_services.slice(0, 3).join(", ")}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Rating (Demo) */}
              {showDemoRatings && (
                <tr>
                  <td className="p-4 text-xs font-bold text-slate-600">
                    {cmp.rows.rating} (Demo rating)
                  </td>
                  {ranked.map((item) => {
                    const liveRow = liveCompareMap[item.candidate.hospital.id];
                    const r = liveRow?.demo_rating ?? item.candidate.hospital.rating;
                    return (
                      <td key={item.candidate.hospital.id} className="p-4">
                        <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                          <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                          {r.toFixed(1)}
                          <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-2xs font-semibold text-amber-900">
                            Demo rating
                          </span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              )}

              {/* Specialties */}
              <tr>
                <td className="p-4 align-top text-xs font-bold text-slate-600">
                  {cmp.rows.specialties}
                </td>
                {ranked.map((item) => (
                  <td key={item.candidate.hospital.id} className="p-4">
                    <div className="flex flex-wrap gap-1">
                      {item.candidate.hospital.specialties.map((s) => (
                        <span
                          key={s}
                          className={`rounded-md px-2 py-0.5 text-2xs font-medium ${
                            selectedTreatment?.specialty === s
                              ? "bg-brand-100 text-brand-700 font-bold"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>

              {/* Required Facilities (Check / Cross) */}
              <tr>
                <td className="p-4 align-top text-xs font-bold text-slate-600">
                  {cmp.rows.requiredFacilities}
                </td>
                {ranked.map((item) => (
                  <td key={item.candidate.hospital.id} className="p-4">
                    <ul className="space-y-1.5 text-xs">
                      {item.facilityChecks.map((fc) => (
                        <li key={fc.label} className="flex items-center gap-1.5">
                          {fc.available ? (
                            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <X className="h-4 w-4 shrink-0 text-rose-500" />
                          )}
                          <span
                            className={
                              fc.available ? "text-slate-800" : "text-slate-400"
                            }
                          >
                            {fc.label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </td>
                ))}
              </tr>

              {/* Emergency */}
              <tr>
                <td className="p-4 text-xs font-bold text-slate-600">
                  {cmp.rows.emergency}
                </td>
                {ranked.map((item) => (
                  <td key={item.candidate.hospital.id} className="p-4">
                    {item.candidate.hospital.hasEmergency ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                        <Ambulance className="h-3.5 w-3.5" />
                        {cmp.yesLabel}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500">
                        {cmp.noLabel}
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              {/* Actions */}
              <tr>
                <td className="p-4 text-xs font-bold text-slate-600">
                  {cmp.rows.actions}
                </td>
                {ranked.map((item) => {
                  const h = item.candidate.hospital;
                  return (
                    <td key={h.id} className="p-4">
                      <div className="flex flex-wrap gap-2">
                        {hospitalTel(h.phone) && (
                        <a
                          href={hospitalTel(h.phone)!}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-800"
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          <span>{hp.callBtn}</span>
                        </a>
                        )}
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <Navigation className="h-3.5 w-3.5 text-brand-700" />
                          <span>{hp.directionsBtn}</span>
                        </a>
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <DataSources variant="compact" />
    </div>
  );
}

/** Opens Asli Kharcha for one hospital from Compare; the cost page calculates it right away. */
function asliKharchaHref(treatmentId: string, hospitalId: string) {
  return `/cost?treatment=${encodeURIComponent(treatmentId)}&hospital=${encodeURIComponent(
    hospitalId
  )}&view=real&from=compare`;
}

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      }
    >
      <CompareContent />
    </Suspense>
  );
}
