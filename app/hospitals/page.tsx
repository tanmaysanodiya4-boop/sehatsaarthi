"use client";

import React, {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Ambulance,
  ArrowRight,
  Award,
  BedDouble,
  CheckSquare,
  Compass,
  GitCompare,
  LocateFixed,
  MapPin,
  Navigation,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  Star,
  Stethoscope,
  X,
} from "lucide-react";
import {
  getAllSpecialties,
  getCostFactors,
  getTreatmentById,
} from "@/lib/data";
import { useDataTrust } from "@/lib/dataProvider";
import { estimate } from "@/lib/costEstimator";
import {
  CITY_CENTERS,
  computeDistanceMetrics,
  getNearestCity,
  type Coordinates,
} from "@/lib/geo";
import { matchesSpecialty } from "@/lib/data";
import { useLocation } from "@/lib/locationProvider";
import { useLang } from "@/lib/i18n";
import { MAX_COMPARE_HOSPITALS, useCompare } from "@/lib/compareStore";
import type { City, Hospital, HospitalType } from "@/lib/types";
import {
  DEFAULT_FILTERS,
  HospitalFilters,
  type HospitalFilterState,
} from "@/components/HospitalFilters";
import { FacilityDetailModal } from "@/components/FacilityDetailModal";
import { LocationChip } from "@/components/LocationChip";
import type { MapHospitalItem, MapPolylineTarget } from "@/components/HospitalMap";

const HospitalMap = dynamic(() => import("@/components/HospitalMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[340px] w-full animate-pulse rounded-2xl border border-slate-200 bg-slate-100 sm:h-[420px] lg:h-[600px]" />
  ),
});

type SortOption = "nearest" | "cheapest" | "rating";

const CITIES: City[] = ["Bhopal", "Indore", "Jabalpur"];

function formatInr(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

const TYPE_BADGE_CLASSES: Record<HospitalType, string> = {
  private: "bg-teal-50 text-[#0F766E] ring-teal-200",
  government: "bg-blue-50 text-blue-700 ring-blue-200",
  trust: "bg-orange-50 text-orange-700 ring-orange-200",
};

function HospitalsDiscoveryContent() {
  const { t } = useLang();
  const hp = t.hospitalsPage;
  const router = useRouter();
  const searchParams = useSearchParams();

  const {
    selectedIds: compareIds,
    isSelected: isCompared,
    toggleCompare,
    clearCompare,
    maxReached,
  } = useCompare();

  const {
    facilities: allHospitals,
    treatments: allTreatments,
    districts,
    cities: allCities,
    mode: dataMode,
    showDemoRatings,
  } = useDataTrust();

  const allSpecialties = useMemo(() => {
    const base = new Set(getAllSpecialties());
    for (const h of allHospitals) {
      for (const sp of h.specialties) base.add(sp);
    }
    return [...base].sort();
  }, [allHospitals]);
  const factors = useMemo(() => getCostFactors(), []);

  // URL params (?treatment=<id>, ?specialty=<name>, ?mode=emergency)
  const urlTreatmentId = searchParams.get("treatment");
  const urlSpecialty = searchParams.get("specialty");
  const urlEmergency = searchParams.get("mode") === "emergency";

  const [emergencyMode, setEmergencyMode] = useState<boolean>(urlEmergency);
  const [selectedCityCoords, setSelectedCityCoords] = useState<Coordinates | null>(null);
  const [selectedTownLabel, setSelectedTownLabel] = useState<string | null>(null);
  const [detailModal, setDetailModal] = useState<{ id: string; name: string } | null>(null);
  const [nearestQuery, setNearestQuery] = useState<string>("");
  const [nearestResults, setNearestResults] = useState<
    Array<{
      id: string;
      name_display: string;
      lat: number;
      lng: number;
      distance_km: number;
      approx_road_km: number;
      estimated_roundtrip_travel_inr: number;
      quality_index: number | null;
      provenance: string;
    }>
  >([]);
  const [nearestLoading, setNearestLoading] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(40);
  useEffect(() => {
    setEmergencyMode(urlEmergency);
  }, [urlEmergency]);

  useEffect(() => {
    if (urlSpecialty && allSpecialties.includes(urlSpecialty)) {
      setFilters((prev) => ({
        ...prev,
        specialties: [urlSpecialty],
      }));
    }
  }, [urlSpecialty, allSpecialties]);

  const activeTreatment = useMemo(() => {
    if (!urlTreatmentId) return undefined;
    return (
      allTreatments.find((tr) => tr.id === urlTreatmentId) ??
      getTreatmentById(urlTreatmentId)
    );
  }, [urlTreatmentId, allTreatments]);

  // Location State (Shared LocationProvider + fallback presets)
  const sharedLoc = useLocation();
  const [selectedCity, setSelectedCity] = useState<City>("Bhopal");
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  // Filter & Sort State
  const [filters, setFilters] = useState<HospitalFilterState>(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState<SortOption>("nearest");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);

  // Default sort becomes "nearest" whenever explicit location exists
  useEffect(() => {
    if (sharedLoc.hasExplicitLocation) {
      setSortBy("nearest");
      setSelectedCity(sharedLoc.cityBucket);
    }
  }, [sharedLoc.hasExplicitLocation, sharedLoc.cityBucket]);

  // Map-Card Sync State
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(
    null
  );
  const [panTrigger, setPanTrigger] = useState(0);
  const [nearestCarePolylines, setNearestCarePolylines] = useState<
    MapPolylineTarget[]
  >([]);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const timer = setTimeout(() => setBootLoading(false), 180);
    return () => clearTimeout(timer);
  }, []);

  // Auto-apply treatment specialty filter & widen cost ceiling when ?treatment=<id> changes
  const maxCostCeiling = activeTreatment
    ? Math.max(5000, Math.round(activeTreatment.basePrice * 2.2))
    : 2000;

  useEffect(() => {
    if (activeTreatment) {
      setFilters((prev) => ({
        ...prev,
        specialties: [activeTreatment.specialty],
        maxEstimatedCost: Math.max(
          5000,
          Math.round(activeTreatment.basePrice * 2.2)
        ),
      }));
    } else {
      setFilters((prev) => ({
        ...prev,
        maxEstimatedCost: 2000,
      }));
    }
  }, [activeTreatment]);

  const activeReferenceCoords: Coordinates =
    sharedLoc.hasExplicitLocation
      ? sharedLoc.coords
      : selectedCityCoords ?? CITY_CENTERS[selectedCity];

  // Hydrate nearby PostGIS RPC results whenever reference location or radius changes
  const [nearbyRpcIds, setNearbyRpcIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    let active = true;
    const rad = filters.maxDistanceKm >= 50 ? 150 : filters.maxDistanceKm;
    fetch(
      `/api/facilities/nearby?lat=${activeReferenceCoords.lat}&lng=${activeReferenceCoords.lng}&radiusKm=${rad}&limit=200`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!active || !Array.isArray(j?.results)) return;
        setNearbyRpcIds(new Set(j.results.map((x: { id: string }) => x.id)));
      })
      .catch(() => {
        if (active) setNearbyRpcIds(null);
      });
    return () => {
      active = false;
    };
  }, [activeReferenceCoords.lat, activeReferenceCoords.lng, filters.maxDistanceKm]);

  const handleUseMyLocation = () => {
    setGeoMessage(null);
    sharedLoc.requestLocation();
  };

  const handleSelectCity = (city: City) => {
    setSelectedCityCoords(null);
    setSelectedTownLabel(null);
    setGeoMessage(null);
    setSelectedCity(city);
    sharedLoc.selectTown({
      id: `city-${city.toLowerCase()}`,
      name: city,
      lat: CITY_CENTERS[city].lat,
      lng: CITY_CENTERS[city].lng,
      district: city,
    });
  };

  const handleSelectMpTown = (cityId: string) => {
    const found = allCities.find((c) => c.id === cityId);
    if (!found) return;
    setGeoMessage(null);
    setSelectedCityCoords({ lat: found.lat, lng: found.lng });
    setSelectedTownLabel(found.name);
    setSelectedCity(getNearestCity({ lat: found.lat, lng: found.lng }));
    sharedLoc.selectTown({
      id: found.id,
      name: found.name,
      lat: found.lat,
      lng: found.lng,
      tierLabel: found.tier_label,
      district: found.name,
    });
  };

  const handleFindNearestService = async (queryTerm: string) => {
    const q = queryTerm.trim();
    setNearestQuery(q);
    if (!q) {
      setNearestResults([]);
      return;
    }
    setNearestLoading(true);
    try {
      const res = await fetch(
        `/api/facilities/nearest?lat=${activeReferenceCoords.lat}&lng=${activeReferenceCoords.lng}&q=${encodeURIComponent(q)}`
      );
      if (res.ok) {
        const j = await res.json();
        setNearestResults(j.results ?? []);
      }
    } catch {
      setNearestResults([]);
    } finally {
      setNearestLoading(false);
    }
  };

  const toggleEmergencyMode = () => {
    const next = !emergencyMode;
    setEmergencyMode(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next) {
      params.set("mode", "emergency");
    } else {
      params.delete("mode");
    }
    const qs = params.toString();
    router.replace(qs ? `/hospitals?${qs}` : "/hospitals", { scroll: false });
  };

  const clearTreatmentParam = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("treatment");
    const qs = params.toString();
    setFilters((prev) => ({ ...prev, specialties: [] }));
    router.replace(qs ? `/hospitals?${qs}` : "/hospitals", { scroll: false });
  };

  // Compute distance & ML-calibrated cost estimate per hospital
  const enrichedHospitals = useMemo<MapHospitalItem[]>(() => {
    const pricingTreatmentId = activeTreatment?.id ?? "trt-01";

    // Cache baseline ML estimates per (city, type) to keep memoization fast
    const estimateCache = new Map<string, number>();

    return allHospitals.map((hospital: Hospital) => {
      const dm = computeDistanceMetrics(
        activeReferenceCoords.lat,
        activeReferenceCoords.lng,
        hospital.lat,
        hospital.lng
      );
      const distanceKm = dm.straightKm;

      const cacheKey = `${hospital.city}|${hospital.type}`;
      let baseTypeEstimate = estimateCache.get(cacheKey);
      if (baseTypeEstimate === undefined) {
        const res = estimate({
          treatmentId: pricingTreatmentId,
          city: hospital.city,
          cityTier: hospital.tier,
          hospitalType: hospital.type,
          roomType: "general",
          treatmentOverride: activeTreatment,
        });
        baseTypeEstimate = res?.mlEstimate ?? 0;
        estimateCache.set(cacheKey, baseTypeEstimate);
      }

      // Scale ML estimate by hospital's specific costFactor relative to its category norm
      const categoryFactor = factors.hospitalTypeFactors[hospital.type] || 1;
      const hospitalAdjustedCost = Math.round(
        baseTypeEstimate * (hospital.costFactor / categoryFactor)
      );

      return {
        ...hospital,
        distanceKm,
        estimatedCost: activeTreatment ? hospitalAdjustedCost : undefined,
        // Keep internal cost for sorting/filtering even without treatment param
        _sortCost: hospitalAdjustedCost,
      } as MapHospitalItem & { _sortCost: number };
    });
  }, [allHospitals, activeReferenceCoords, activeTreatment, factors]);

  // Apply Emergency Mode OR Standard Filters + Sorting
  const displayedHospitals = useMemo(() => {
    if (emergencyMode) {
      return enrichedHospitals
        .filter((h) => h.hasEmergency)
        .sort((a, b) => a.distanceKm - b.distanceKm);
    }

    const q = filters.search.trim().toLowerCase();

    const filtered = enrichedHospitals.filter((h) => {
      const sortCost = (h as MapHospitalItem & { _sortCost: number })._sortCost;

      if (filters.type !== "All" && h.type !== filters.type) return false;
      if (filters.districtId !== "All" && h.districtId !== filters.districtId)
        return false;
      if (filters.careLevel > 0 && (h.careLevel ?? 0) !== filters.careLevel)
        return false;
      if (filters.emergencyOnly && !h.hasEmergency) return false;
      if (h.rating < filters.minRating) return false;
      if (filters.maxDistanceKm < 50 && h.distanceKm > filters.maxDistanceKm)
        return false;
      if (
        filters.maxEstimatedCost < maxCostCeiling &&
        sortCost > filters.maxEstimatedCost
      )
        return false;

      if (
        filters.specialties.length > 0 &&
        !filters.specialties.some((s) =>
          h.specialties.some((hs) => matchesSpecialty(hs, s))
        )
      ) {
        return false;
      }

      if (
        filters.facilities.length > 0 &&
        !filters.facilities.every((fac) =>
          h.facilities.some((hf) =>
            hf.toLowerCase().includes(fac.toLowerCase())
          )
        )
      ) {
        return false;
      }

      if (q) {
        const hay = `${h.name} ${h.city} ${h.specialties.join(" ")} ${h.facilities.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === "cheapest") {
        const ca = (a as MapHospitalItem & { _sortCost: number })._sortCost;
        const cb = (b as MapHospitalItem & { _sortCost: number })._sortCost;
        return ca - cb;
      }
      if (sortBy === "rating") {
        return (
          (b.qualityIndex ?? b.rating * 16) - (a.qualityIndex ?? a.rating * 16) ||
          a.distanceKm - b.distanceKm
        );
      }
      return a.distanceKm - b.distanceKm;
    });
  }, [
    emergencyMode,
    enrichedHospitals,
    filters,
    maxCostCeiling,
    sortBy,
  ]);

  // Nearest Care benchmark tiers (PHC/CHC, District Hospital, Medical College, ER, ICU, Searched Specialty)
  const nearestCareTiers = useMemo(() => {
    const sorted = [...enrichedHospitals].sort((a, b) => a.distanceKm - b.distanceKm);
    const pick = (pred: (h: MapHospitalItem) => boolean) => sorted.find(pred) ?? null;

    const phcChc =
      pick(
        (h) =>
          h.facilityTypeRaw === "phc" ||
          h.facilityTypeRaw === "chc" ||
          /\b(?:phc|chc|primary health|community health)\b/i.test(h.name)
      ) ?? pick((h) => h.type === "government" && h.beds <= 100);

    const districtH =
      pick(
        (h) =>
          h.facilityTypeRaw === "district_hospital" ||
          /\b(?:district hospital|civil hospital|jp hospital|my hospital)\b/i.test(
            h.name
          )
      ) ?? pick((h) => h.type === "government" && h.beds >= 150);

    const medCollege =
      pick(
        (h) =>
          h.facilityTypeRaw === "medical_college" ||
          /\b(?:aiims|medical college|hamidia|my |gandhi medical|netaji)\b/i.test(
            h.name
          )
      ) ?? pick((h) => (h.careLevel ?? 0) >= 4);

    const er24 = pick((h) => h.hasEmergency);
    const icuFac = pick(
      (h) =>
        Boolean(h.servicesAvailable?.includes("icu")) ||
        h.facilities.some((f) => f.toLowerCase().includes("icu"))
    );

    const activeSpecQuery =
      filters.specialties[0] ?? activeTreatment?.specialty ?? (nearestQuery || null);
    const specMatch = activeSpecQuery
      ? pick(
          (h) =>
            h.specialties.some((s) => matchesSpecialty(s, activeSpecQuery)) ||
            Boolean(
              h.servicesAvailable?.some(
                (sv) => sv.toLowerCase() === activeSpecQuery.toLowerCase()
              )
            ) ||
            h.facilities.some((f) =>
              f.toLowerCase().includes(activeSpecQuery.toLowerCase().replace(/_/g, " "))
            )
        )
      : null;

    return [
      { key: "phc", label: "Nearest PHC / CHC", hospital: phcChc, color: "#2563EB" },
      { key: "dh", label: "District Hospital", hospital: districtH, color: "#1D4ED8" },
      { key: "mc", label: "Medical College", hospital: medCollege, color: "#0F766E" },
      { key: "er", label: "24x7 Emergency", hospital: er24, color: "#DC2626" },
      { key: "icu", label: "Nearest ICU", hospital: icuFac, color: "#7C3AED" },
      ...(activeSpecQuery
        ? [
            {
              key: "spec",
              label: `Nearest ${activeSpecQuery}`,
              hospital: specMatch,
              color: "#EA580C",
            },
          ]
        : []),
    ].filter((x): x is { key: string; label: string; hospital: MapHospitalItem; color: string } => Boolean(x.hospital));
  }, [enrichedHospitals, filters.specialties, activeTreatment, nearestQuery]);

  // Nearest fallback outside selected radius when 0 results exist inside radius (D2)
  const nearestFallbackAlternative = useMemo(() => {
    if (displayedHospitals.length > 0 || emergencyMode) return null;
    const candidates = enrichedHospitals
      .filter((h) => {
        if (filters.type !== "All" && h.type !== filters.type) return false;
        if (
          filters.specialties.length > 0 &&
          !filters.specialties.some((s) => h.specialties.includes(s))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
    return candidates[0] ?? null;
  }, [displayedHospitals.length, emergencyMode, enrichedHospitals, filters]);

  const handleCardClick = (hospitalId: string) => {
    setSelectedHospitalId(hospitalId);
    const found = enrichedHospitals.find((h) => h.id === hospitalId);
    if (found) {
      setNearestCarePolylines([
        {
          id: found.id,
          to: { lat: found.lat, lng: found.lng },
          color: emergencyMode ? "#DC2626" : "#0F766E",
        },
      ]);
    }
    setPanTrigger((n) => n + 1);
  };

  const handlePinClick = (hospitalId: string) => {
    setSelectedHospitalId(hospitalId);
    const el = cardRefs.current[hospitalId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const resetAllFilters = () => {
    setFilters({
      ...DEFAULT_FILTERS,
      maxEstimatedCost: maxCostCeiling,
    });
  };

  const activeFilterCount =
    (filters.type !== "All" ? 1 : 0) +
    (filters.districtId !== "All" ? 1 : 0) +
    (filters.careLevel > 0 ? 1 : 0) +
    filters.specialties.length +
    filters.facilities.length +
    (filters.emergencyOnly ? 1 : 0) +
    (filters.minRating > 0 ? 1 : 0) +
    (filters.maxDistanceKm < 50 && filters.maxDistanceKm !== 25 ? 1 : 0) +
    (filters.search ? 1 : 0);

  const topEmergencyThree = emergencyMode ? displayedHospitals.slice(0, 3) : [];
  const remainingEmergency = emergencyMode ? displayedHospitals.slice(3) : [];

  const renderHospitalCard = (
    hospital: MapHospitalItem,
    highlightEmergency = false
  ) => {
    const selected = selectedHospitalId === hospital.id;
    const compared = isCompared(hospital.id);
    const disableCompare = !compared && maxReached;

    return (
      <div
        key={hospital.id}
        ref={(el) => {
          cardRefs.current[hospital.id] = el;
        }}
        onClick={() => handleCardClick(hospital.id)}
        className={`cursor-pointer rounded-2xl border p-4 transition-all sm:p-5 ${
          highlightEmergency
            ? selected
              ? "border-red-600 bg-red-50 shadow-md ring-2 ring-red-500/40"
              : "border-red-300 bg-red-50/80 shadow-sm hover:border-red-500"
            : selected
            ? "border-[#0F766E] bg-teal-50/40 shadow-md ring-2 ring-[#0F766E]/25"
            : "border-slate-200 bg-white shadow-sm hover:border-slate-300"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                  TYPE_BADGE_CLASSES[hospital.type]
                }`}
              >
                {hp.types[hospital.type]}
              </span>
              {hospital.hasEmergency && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                  <Ambulance className="h-3 w-3" />
                  {hp.emergencyBadge}
                </span>
              )}
              {hospital.qualityIndex !== undefined && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                  <Award className="h-3 w-3" />
                  QI {hospital.qualityIndex} · Modeled
                </span>
              )}
              {hospital.provenance && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    hospital.provenance === "hospital_verified"
                      ? "bg-teal-100 text-[#0F766E] ring-1 ring-teal-300"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {hospital.provenance === "hospital_verified"
                    ? "Hospital-verified"
                    : hospital.provenance}
                </span>
              )}
              {hospital.erStatus && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    hospital.erStatus === "open"
                      ? "bg-emerald-100 text-emerald-800"
                      : hospital.erStatus === "busy"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  ER {hospital.erStatus} · ICU {hospital.icuBedsFree ?? 0} free
                  {hospital.availabilityUpdatedAt
                    ? ` (${Math.max(
                        0,
                        Math.round(
                          (Date.now() -
                            new Date(hospital.availabilityUpdatedAt).getTime()) /
                            60_000
                        )
                      )}m ago)`
                    : ""}
                </span>
              )}
              {showDemoRatings && (
                <span
                  title="Demo rating (simulated)"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  {hospital.rating.toFixed(1)}
                  <span className="text-[10px] font-medium text-slate-400">(Demo)</span>
                </span>
              )}
            </div>

            <h3 className="mt-2 text-base font-bold text-slate-900 sm:text-lg">
              {hospital.name}
            </h3>

            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              {(() => {
                const dm = computeDistanceMetrics(
                  activeReferenceCoords.lat,
                  activeReferenceCoords.lng,
                  hospital.lat,
                  hospital.lng
                );
                return (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0F766E]">
                    <MapPin className="h-3.5 w-3.5" />
                    {dm.straightKm} {hp.kmAway} · ~{dm.approxRoadKm} km approx. road · ~{dm.estimatedMinutes} min approx.
                  </span>
                );
              })()}
              <span>{hospital.cityName || hospital.city}</span>
              {hospital.districtName && (
                <span className="text-slate-500">{hospital.districtName} Dist.</span>
              )}
              <span className="text-[11px] font-semibold text-slate-500">
                {hospital.pmjayStatus === true
                  ? "PM-JAY: Verified"
                  : hospital.pmjayStatus === false
                  ? "PM-JAY: No"
                  : "PM-JAY: Unknown"}
              </span>
              <span className="inline-flex items-center gap-1">
                <BedDouble className="h-3.5 w-3.5 text-slate-400" />
                {hospital.beds} {hp.bedsLabel}
              </span>
            </div>
          </div>

          {hospital.estimatedCost !== undefined && (
            <div className="rounded-xl bg-teal-50 px-3 py-2 text-right ring-1 ring-teal-200/80">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#0F766E]">
                {hp.estCost}
              </span>
              <span className="text-sm font-extrabold text-slate-900 sm:text-base">
                {formatInr(hospital.estimatedCost)}
              </span>
            </div>
          )}
        </div>

        {/* Specialties Chips */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {hospital.specialties.slice(0, 4).map((spec) => (
            <span
              key={spec}
              className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
            >
              {spec}
            </span>
          ))}
          {hospital.specialties.length > 4 && (
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
              +{hospital.specialties.length - 4}
            </span>
          )}
        </div>

        {/* Action Row */}
        <div
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"
          onClick={(e) => e.stopPropagation()}
        >
          <a
            href={`tel:${hospital.phone}`}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition-colors ${
              highlightEmergency
                ? "bg-red-600 text-white hover:bg-red-700"
                : "bg-[#0F766E] text-white hover:bg-[#115E59]"
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5" />
            <span>{hp.callBtn}</span>
          </a>

          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${hospital.lat},${hospital.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Navigation className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>{hp.directionsBtn}</span>
          </a>

          <button
            type="button"
            onClick={() => setDetailModal({ id: hospital.id, name: hospital.name })}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-teal-100"
          >
            <Stethoscope className="h-3.5 w-3.5" />
            <span>Doctors &amp; Quality</span>
          </button>

          {!emergencyMode && (
            <button
              type="button"
              disabled={disableCompare}
              onClick={() => toggleCompare(hospital.id)}
              title={disableCompare ? hp.compareLimitNote : undefined}
              className={`ml-auto inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                compared
                  ? "border-[#0F766E] bg-teal-50 text-[#0F766E]"
                  : disableCompare
                  ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#0F766E]/40 hover:text-[#0F766E]"
              }`}
            >
              {compared ? (
                <CheckSquare className="h-4 w-4 text-[#0F766E]" />
              ) : (
                <Square className="h-4 w-4" />
              )}
              <span>{compared ? hp.addedToCompare : hp.addToCompare}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* Top Header + Prominent Red Emergency Toggle */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {hp.title}
          </h1>
          <p className="text-sm text-slate-600">{hp.subtitle}</p>
          <LocationChip />
        </div>

        <button
          type="button"
          onClick={toggleEmergencyMode}
          className={`inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold shadow-sm transition-all ${
            emergencyMode
              ? "bg-red-600 text-white ring-4 ring-red-200 hover:bg-red-700"
              : "border-2 border-red-600 bg-red-50 text-red-700 hover:bg-red-600 hover:text-white"
          }`}
        >
          <ShieldAlert className="h-5 w-5" />
          <span>
            {emergencyMode ? hp.emergencyToggleOn : hp.emergencyToggleOff}
          </span>
        </button>
      </div>

      {/* Emergency Persistent Banner */}
      {emergencyMode && (
        <div className="space-y-4 rounded-2xl border-2 border-red-500 bg-red-600 p-5 text-white shadow-md">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-extrabold sm:text-lg">
                <Ambulance className="h-5 w-5 shrink-0" />
                <span>{hp.emergencyBannerTitle}</span>
              </div>
              <p className="text-xs font-medium text-red-100 sm:text-sm">
                {hp.firstAidReminder}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <a
                href="tel:108"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-red-700 shadow-sm hover:bg-red-50"
              >
                <PhoneCall className="h-4 w-4" />
                <span>{hp.call108}</span>
              </a>
              <a
                href="tel:112"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/50 bg-red-700 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-red-800"
              >
                <PhoneCall className="h-4 w-4" />
                <span>{hp.call112}</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Location & Active Treatment Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={sharedLoc.status === "prompting"}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
              sharedLoc.status === "granted"
                ? "bg-[#0F766E] text-white shadow-sm"
                : "border border-[#0F766E] bg-teal-50 text-[#0F766E] hover:bg-teal-100"
            }`}
          >
            <LocateFixed className="h-4 w-4" />
            <span>
              {sharedLoc.status === "prompting"
                ? hp.locating
                : hp.useMyLocation}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {CITIES.map((c) => {
              const active =
                sharedLoc.status !== "granted" &&
                !selectedTownLabel &&
                (sharedLoc.selectedTown?.name === c || selectedCity === c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleSelectCity(c)}
                  className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold sm:text-sm transition-colors ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {t.costPage.cities[c]}
                </button>
              );
            })}

            {allCities.length > 0 && (
              <select
                aria-label="Select any MP district town"
                value=""
                onChange={(e) => {
                  if (e.target.value) handleSelectMpTown(e.target.value);
                }}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0F766E]"
              >
                <option value="">
                  {selectedTownLabel || sharedLoc.selectedTown?.name
                    ? `Town: ${selectedTownLabel ?? sharedLoc.selectedTown?.name}`
                    : `All MP Towns (${allCities.length})`}
                </option>
                {allCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Tier {c.tier_label})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Sort & Mobile Filter Trigger */}
        {!emergencyMode && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#0F766E]" />
              <span>{hp.filtersBtn}</span>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-[#0F766E] px-2 py-0.5 text-[11px] text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                {hp.sortLabel}:
              </span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0F766E] focus:outline-none sm:text-sm"
              >
                <option value="nearest">{hp.sortOptions.nearest}</option>
                <option value="cheapest">{hp.sortOptions.cheapest}</option>
                <option value="rating">{hp.sortOptions.rating}</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Geolocation status or active treatment badge */}
      {(geoMessage || sharedLoc.status === "granted" || activeTreatment || nearbyRpcIds) && (
        <div className="flex flex-wrap items-center gap-2">
          {sharedLoc.status === "granted" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0F766E] ring-1 ring-teal-200">
              <MapPin className="h-3.5 w-3.5" />
              {hp.gpsActivePrefix}
              {sharedLoc.accuracyMeters ? ` (±${sharedLoc.accuracyMeters} m)` : ""}
            </span>
          )}
          {nearbyRpcIds && dataMode === "live" && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-700">
              PostGIS nearby index: {nearbyRpcIds.size} within{" "}
              {filters.maxDistanceKm >= 50 ? 150 : filters.maxDistanceKm} km
            </span>
          )}
          {geoMessage && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900 ring-1 ring-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              {geoMessage}
            </span>
          )}
          {activeTreatment && !emergencyMode && (
            <span className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1 text-xs font-semibold text-[#0F766E] ring-1 ring-teal-200">
              <span>
                {hp.treatmentActiveLabel} {activeTreatment.name}
              </span>
              <button
                type="button"
                onClick={clearTreatmentParam}
                className="inline-flex items-center gap-0.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3 w-3" />
                {hp.clearTreatment}
              </button>
            </span>
          )}
        </div>
      )}

      {/* Top 3 Big Red Emergency Cards (when Emergency Mode ON) */}
      {emergencyMode && topEmergencyThree.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-red-700 sm:text-lg">
            {hp.topEmergencyHeading}
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {topEmergencyThree.map((h) => renderHospitalCard(h, true))}
          </div>
        </section>
      )}

      {/* Nearest Care Panel (PHC/CHC, District Hospital, Medical College, 24x7 ER, ICU, Searched Specialty) */}
      {!emergencyMode && (
        <div className="rounded-2xl border border-teal-200/80 bg-teal-50/50 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E] sm:text-sm">
              <Compass className="h-4 w-4" />
              <span>
                Nearest Care Summary &amp; Specialty Finder{" "}
                {dataMode === "live" ? "(PostGIS across MP facilities)" : "(Offline JSON)"}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["icu", "blood_bank", "mri", "ct", "dialysis", "Cardiology", "Orthopedics", "Psychiatry"].map(
                (q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleFindNearestService(q)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      nearestQuery === q
                        ? "bg-[#0F766E] text-white"
                        : "border border-teal-200 bg-white text-[#0F766E] hover:bg-teal-100"
                    }`}
                  >
                    {q}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Benchmark Tiers Grid */}
          {nearestCareTiers.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {nearestCareTiers.map(({ key, label, hospital, color }) => {
                const dm = computeDistanceMetrics(
                  activeReferenceCoords.lat,
                  activeReferenceCoords.lng,
                  hospital.lat,
                  hospital.lng
                );
                return (
                  <div
                    key={key}
                    onClick={() => {
                      setSelectedHospitalId(hospital.id);
                      setNearestCarePolylines([
                        {
                          id: hospital.id,
                          to: { lat: hospital.lat, lng: hospital.lng },
                          color,
                        },
                      ]);
                      setPanTrigger((n) => n + 1);
                    }}
                    className="cursor-pointer rounded-xl border border-teal-200/80 bg-white p-3 text-xs shadow-xs transition-all hover:border-[#0F766E]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white"
                        style={{ backgroundColor: color }}
                      >
                        {label}
                      </span>
                      <span className="font-bold text-[#0F766E]">
                        {dm.straightKm} km
                      </span>
                    </div>
                    <p className="mt-1.5 truncate font-bold text-slate-900">
                      {hospital.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      ~{dm.approxRoadKm} km approx. road · ~{dm.estimatedMinutes} min approx.
                    </p>
                    <div
                      className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={`tel:${hospital.phone}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        <PhoneCall className="h-3 w-3" />
                        <span>{hp.callBtn}</span>
                      </a>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${hospital.lat},${hospital.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        <Navigation className="h-3 w-3 text-[#0F766E]" />
                        <span>{hp.directionsBtn}</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {nearestLoading ? (
            <div className="h-12 animate-pulse rounded-xl bg-white/80" />
          ) : (
            nearestResults.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-3">
                {nearestResults.slice(0, 3).map((r) => (
                  <div
                    key={r.id}
                    onClick={() =>
                      setNearestCarePolylines([
                        {
                          id: r.id,
                          to: { lat: r.lat, lng: r.lng },
                          color: "#EA580C",
                        },
                      ])
                    }
                    className="cursor-pointer flex flex-col justify-between rounded-xl border border-orange-200 bg-white p-3 text-xs"
                  >
                    <div className="font-bold text-slate-900">{r.name_display}</div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-slate-600">
                      <span className="font-semibold text-[#0F766E]">
                        {r.distance_km} km ({r.approx_road_km} km approx. road)
                      </span>
                      <span>Travel ~{formatInr(r.estimated_roundtrip_travel_inr)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* Main Content Layout: Desktop Filter Sidebar + Map & Hospital List */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Desktop Filter Sidebar (hidden in Emergency Mode) */}
        {!emergencyMode && (
          <aside className="hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-4 lg:block h-fit">
            <HospitalFilters
              filters={filters}
              onChange={setFilters}
              onReset={resetAllFilters}
              allSpecialties={allSpecialties}
              districts={districts}
              hasActiveTreatment={Boolean(activeTreatment)}
              maxCostCeiling={maxCostCeiling}
              t={t}
            />
          </aside>
        )}

        {/* Map + List Column */}
        <div
          className={`space-y-5 ${
            emergencyMode ? "lg:col-span-12" : "lg:col-span-8"
          }`}
        >
          {/* Interactive Map */}
          <HospitalMap
            hospitals={displayedHospitals}
            center={activeReferenceCoords}
            selectedId={selectedHospitalId}
            panTrigger={panTrigger}
            emergencyMode={emergencyMode}
            userHasGps={sharedLoc.status === "granted"}
            accuracyMeters={sharedLoc.accuracyMeters}
            radiusKm={filters.maxDistanceKm}
            polylines={nearestCarePolylines}
            onSelectHospital={handlePinClick}
            labels={{
              youLabel:
                sharedLoc.status === "granted"
                  ? hp.youLabel
                  : `${sharedLoc.selectedTown?.name ?? t.costPage.cities[selectedCity]} ${hp.cityCenterLabel}`,
              kmAway: hp.kmAway,
              estCost: hp.estCost,
              call: hp.callBtn,
              directions: hp.directionsBtn,
              recentre: "Recentre",
              types: hp.types,
            }}
          />

          {/* Result Count Header */}
          <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
            <span>
              {emergencyMode ? hp.allEmergencyHeading : ""}
              {!emergencyMode &&
                `${displayedHospitals.length} ${hp.resultsCountSuffix}`}
            </span>
          </div>

          {/* Hospital Cards List (with Loading Skeletons & Empty State) */}
          {bootLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                />
              ))}
            </div>
          ) : (emergencyMode ? remainingEmergency : displayedHospitals)
              .length === 0 && !emergencyMode ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <p className="text-lg font-bold text-slate-900">
                {hp.emptyTitle}
              </p>
              <p className="mt-2 text-sm text-slate-600">{hp.emptyDesc}</p>

              {nearestFallbackAlternative && (
                <div className="mx-auto mt-4 max-w-md rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-left text-xs text-slate-800">
                  <p className="font-bold text-[#0F766E]">
                    No facility within {filters.maxDistanceKm} km — nearest alternative:
                  </p>
                  <p className="mt-1 font-bold text-slate-900">
                    {nearestFallbackAlternative.name} ({nearestFallbackAlternative.distanceKm} km straight-line · ~
                    {Math.round(nearestFallbackAlternative.distanceKm * 1.3 * 10) / 10} km approx road)
                  </p>
                  <p className="mt-1 text-slate-600">
                    Estimated round-trip travel via Asli Kharcha: ~
                    {formatInr(
                      Math.round(nearestFallbackAlternative.distanceKm * 1.3 * 2 * 6)
                    )}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{hp.resetFilters}</span>
              </button>
            </div>
          ) : (
            <div className="max-h-[640px] space-y-4 overflow-y-auto pr-0.5">
              {(emergencyMode ? remainingEmergency : displayedHospitals)
                .slice(0, visibleLimit)
                .map((h) => renderHospitalCard(h, emergencyMode))}
              {(emergencyMode ? remainingEmergency : displayedHospitals).length >
                visibleLimit && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit((n) => n + 40)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0F766E] hover:bg-teal-50"
                >
                  Load more facilities (showing {visibleLimit} of{" "}
                  {(emergencyMode ? remainingEmergency : displayedHospitals).length})
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Sheet Filters */}
      {mobileFiltersOpen && !emergencyMode && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/50 backdrop-blur-xs lg:hidden">
          <div className="max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-base font-bold text-slate-900">
                {hp.filtersTitle}
              </span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <HospitalFilters
              filters={filters}
              onChange={setFilters}
              onReset={resetAllFilters}
              allSpecialties={allSpecialties}
              districts={districts}
              hasActiveTreatment={Boolean(activeTreatment)}
              maxCostCeiling={maxCostCeiling}
              t={t}
            />

            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="mt-6 flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#0F766E] px-5 py-3 text-sm font-bold text-white"
            >
              {hp.applyFiltersBtn} ({displayedHospitals.length})
            </button>
          </div>
        </div>
      )}

      {/* Sticky Compare Bar (appears when 2-3 hospitals selected) */}
      {compareIds.length >= 2 && !emergencyMode && (
        <div className="fixed inset-x-0 bottom-20 z-40 mx-auto max-w-xl px-4 md:bottom-6">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-teal-300 bg-slate-900 px-4 py-3 text-white shadow-xl">
            <div className="flex items-center gap-2.5 min-w-0">
              <GitCompare className="h-5 w-5 shrink-0 text-teal-300" />
              <div className="truncate text-sm font-semibold">
                {hp.compareBarLabel} ({compareIds.length}/{MAX_COMPARE_HOSPITALS})
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={clearCompare}
                className="rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                {hp.compareClear}
              </button>
              <Link
                href={
                  activeTreatment
                    ? `/compare?treatment=${encodeURIComponent(
                        activeTreatment.id
                      )}`
                    : "/compare"
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-teal-600"
              >
                <span>
                  {hp.compareBarLabel} ({compareIds.length})
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {detailModal && (
        <FacilityDetailModal
          facilityId={detailModal.id}
          facilityName={detailModal.name}
          onClose={() => setDetailModal(null)}
        />
      )}
    </div>
  );
}

export default function HospitalsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-[420px] animate-pulse rounded-2xl bg-slate-200" />
        </div>
      }
    >
      <HospitalsDiscoveryContent />
    </Suspense>
  );
}
