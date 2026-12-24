"use client";

import { DataSources } from "@/components/DataSources";
import { PartnerRequestDialog, usePartners } from "@/components/PartnerRequestDialog";
import { FollowupTag, OfferTag, PatientRating, TrustedTag } from "@/components/TrustedPartner";
import { placePartner } from "@/lib/business";
import { HospitalThumb } from "@/components/HospitalThumb";
import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { OTHER_MEDICINE } from "@/lib/facilityFilter";
import {
  AlertTriangle,
  Ambulance,
  ArrowRight,
  BedDouble,
  Building2,
  CheckSquare,
  Compass,
  GitCompare,
  Map as MapIcon,
  MapPin,
  Navigation,
  PhoneCall,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  Star,
  UserRound,
  X,
  Handshake,
} from "lucide-react";
import {
  getAllConditions,
  getAllSpecialties,
  getTreatmentById,
  matchesSpecialty,
  searchableSpecialty,
} from "@/lib/data";
import { useDataTrust } from "@/lib/dataProvider";
import { useDoctorSpecialties } from "@/lib/useDoctorSpecialties";
import { estimateForHospital } from "@/lib/costEstimator";
import {
  CITY_CENTERS,
  computeDistanceMetrics,
  type Coordinates,
} from "@/lib/geo";
import { useLocation } from "@/lib/locationProvider";
import { useSituation } from "@/lib/situation";
import { useLang } from "@/lib/i18n";
import { MAX_COMPARE_HOSPITALS, useCompare } from "@/lib/compareStore";
import type {
  City,
  DoctorListItem,
  Hospital,
  HospitalType,
} from "@/lib/types";
import type { DoctorsPaginatedResponse } from "@/lib/doctorsQuery";
import {
  DEFAULT_FILTERS,
  HospitalFilters,
  type HospitalFilterState,
} from "@/components/HospitalFilters";
import { FacilityDetailModal } from "@/components/FacilityDetailModal";
import { countFacilityEvent } from "@/lib/facilityEvents";
import { LocationChip } from "@/components/LocationChip";
import { SituationBar } from "@/components/SituationBar";
import { SensitiveCareBanner } from "@/components/SensitiveCareBanner";
import { DoctorCard } from "@/components/DoctorCard";
import {
  HOSPITAL_INITIAL_SIZE,
  HOSPITAL_OVERFLOW_THRESHOLD,
  HOSPITAL_PAGE_SIZE,
  INITIAL_PAGE_SIZE,
  PAGE_SIZE,
  ShowMoreFooter,
} from "@/components/ShowMoreFooter";
import type { MapHospitalItem, MapPolylineTarget } from "@/components/HospitalMap";

const DOCTORS_CACHE_TTL_MS = 60_000;
const DOCTORS_CLIENT_CACHE = new Map<
  string,
  { data: DoctorsPaginatedResponse; expiresAt: number }
>();

const HospitalMap = dynamic(() => import("@/components/HospitalMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[360px] w-full animate-pulse rounded-2xl border border-slate-200 bg-slate-100 sm:h-[440px] lg:h-[600px]" />
  ),
});

type FindCareTab = "hospitals" | "doctors" | "map";
type SortOption = "nearest" | "cheapest" | "rating";

const CITIES: City[] = ["Bhopal", "Indore", "Jabalpur"];
const DAYS_OF_WEEK = ["All", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const LANGUAGES = [
  "All",
  "Hindi",
  "English",
  "Malwi",
  "Bundeli",
  "Nimadi",
  "Bagheli",
] as const;

const TYPE_BADGE_CLASSES: Record<HospitalType, string> = {
  private: "bg-brand-50 text-brand-700 ring-brand-200",
  government: "bg-blue-50 text-blue-700 ring-blue-200",
  trust: "bg-orange-50 text-orange-700 ring-orange-200",
};

function formatInr(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

const CITY_CENTERS_BY_NAME: Record<string, City> = Object.fromEntries(
  (Object.keys(CITY_CENTERS) as City[]).map((c) => [c.toLowerCase(), c])
);

function FindCareContent() {
  const { lang, t } = useLang();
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
    showDemoRatings,
    loading: dataLoading,
  } = useDataTrust();
  const sharedLoc = useLocation();
  const { situation } = useSituation();

  const urlTab = searchParams.get("tab");
  const urlTreatmentId = searchParams.get("treatment");
  const urlSpecialty = searchParams.get("specialty");
  const urlCondition = searchParams.get("condition") ?? "";
  const urlEmergency = searchParams.get("mode") === "emergency";
  const urlHospital = searchParams.get("hospital");
  const urlCity = searchParams.get("city");
  const urlSort = searchParams.get("sort");
  const urlType = searchParams.get("type");

  const [activeTab, setActiveTab] = useState<FindCareTab>(
    urlTab === "doctors" || urlTab === "map" ? urlTab : "hospitals"
  );
  useEffect(() => {
    if (urlTab === "doctors" || urlTab === "map" || urlTab === "hospitals") {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const switchTab = (next: FindCareTab) => {
    setActiveTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`/find-care?${params.toString()}`, { scroll: false });
  };

  // Shared Hospital + Map states
  const allSpecialties = useMemo(() => {
    const base = new Set(getAllSpecialties());
    for (const h of allHospitals) {
      for (const sp of h.specialties) base.add(sp);
    }
    return [...base].sort();
  }, [allHospitals]);
  // Only offer specialties that really have doctors.
  const doctorSpecialties = useDoctorSpecialties();
  const offeredSpecialties = useMemo(
    () => allSpecialties.filter((s) => doctorSpecialties.some((d) => matchesSpecialty(d, s))),
    [allSpecialties, doctorSpecialties]
  );

  const [emergencyMode, setEmergencyMode] = useState<boolean>(urlEmergency);
  const [selectedCity, setSelectedCity] = useState<City>(situation.city);
  const [detailModal, setDetailModal] = useState<{ id: string; name: string } | null>(null);
  // Partner hospitals: only these take appointment requests in the app.
  const { partnerIds, trustedIds, byId: partnerById, ratings: patientRatings } = usePartners();
  const [partnerOnly, setPartnerOnly] = useState(searchParams.get("partner") === "1");
  const [requestFor, setRequestFor] = useState<{ id: string; name: string } | null>(null);
  const [filters, setFilters] = useState<HospitalFilterState>(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState<SortOption>("nearest");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(HOSPITAL_INITIAL_SIZE);
  const [hospAnnouncement, setHospAnnouncement] = useState("");
  const pendingHospFocusIdxRef = useRef<number | null>(null);
  const hospIndexRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [panTrigger, setPanTrigger] = useState(0);
  const [nearestCarePolylines, setNearestCarePolylines] = useState<MapPolylineTarget[]>([]);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setEmergencyMode(urlEmergency);
  }, [urlEmergency]);

  // When no hospital lists the asked department, show the usual first visit instead of an empty page.
  const linkedSpecialty = urlSpecialty && !dataLoading ? searchableSpecialty(urlSpecialty, allHospitals) : urlSpecialty;
  useEffect(() => {
    if (linkedSpecialty && allSpecialties.includes(linkedSpecialty)) {
      setFilters((prev) => ({
        ...prev,
        specialties: [linkedSpecialty],
      }));
    }
  }, [linkedSpecialty, allSpecialties]);

  // Links from Saarthi: open one hospital, or a city, order and type already chosen.
  const openedFromUrl = useRef<string | null>(null);
  useEffect(() => {
    if (!urlHospital) {
      openedFromUrl.current = null;
      return;
    }
    if (openedFromUrl.current === urlHospital) return;
    openedFromUrl.current = urlHospital;
    // The details window loads its own data by id, so it need not wait for the full list.
    setDetailModal({ id: urlHospital, name: allHospitals.find((h) => h.id === urlHospital)?.name ?? "" });
  }, [urlHospital, allHospitals]);

  useEffect(() => {
    if (urlSort === "cheapest" || urlSort === "rating" || urlSort === "nearest") setSortBy(urlSort);
  }, [urlSort]);

  useEffect(() => {
    if (urlType === "government" || urlType === "private" || urlType === "trust") setFilters((prev) => ({ ...prev, type: urlType }));
  }, [urlType]);

  useEffect(() => {
    if (!urlCity || dataLoading) return;
    const target = urlCity.trim().toLowerCase();
    if (target in CITY_CENTERS_BY_NAME) setSelectedCity(CITY_CENTERS_BY_NAME[target]);
    const match = allHospitals.find((h) => (h.cityName ?? h.city).toLowerCase() === target || h.districtName?.toLowerCase() === target);
    if (match?.districtId) setFilters((prev) => ({ ...prev, districtId: match.districtId as string }));
  }, [urlCity, dataLoading, allHospitals]);

  const effectiveTreatmentId = urlTreatmentId || situation.treatmentId;
  const activeTreatment = useMemo(() => {
    return (
      allTreatments.find((tr) => tr.id === effectiveTreatmentId) ??
      getTreatmentById(effectiveTreatmentId)
    );
  }, [effectiveTreatmentId, allTreatments]);

  const activeReferenceCoords: Coordinates = sharedLoc.hasExplicitLocation
    ? sharedLoc.coords
    : CITY_CENTERS[selectedCity];

  // Enrich hospitals with distance + price from /lib/costEstimator.ts ONLY
  const enrichedHospitals = useMemo(() => {
    const pricingTreatmentId = activeTreatment?.id ?? "trt-01";

    return allHospitals.map((hospital: Hospital) => {
      const dm = computeDistanceMetrics(
        activeReferenceCoords.lat,
        activeReferenceCoords.lng,
        hospital.lat,
        hospital.lng
      );
      const res = estimateForHospital({
        hospital,
        treatmentId: pricingTreatmentId,
        roomType: situation.roomType,
        treatmentOverride: activeTreatment,
      });
      const adjustedCost = res?.estimatedCost ?? 0;

      return {
        ...hospital,
        distanceKm: dm.straightKm,
        estimatedCost: activeTreatment ? adjustedCost : undefined,
        _sortCost: adjustedCost,
      } as MapHospitalItem & { _sortCost: number };
    });
  }, [allHospitals, activeReferenceCoords, activeTreatment, situation.roomType]);

  const maxCostCeiling = 200000;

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
      if (partnerOnly && !partnerIds.has(h.id)) return false;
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
        (OTHER_MEDICINE.test(h.name) ||
          !filters.specialties.some((s) =>
            h.specialties.some((hs) => matchesSpecialty(hs, s))
          ))
      )
        return false;
      if (
        filters.facilities.length > 0 &&
        !filters.facilities.every((fac) =>
          h.facilities.some((hf) => hf.toLowerCase().includes(fac.toLowerCase()))
        )
      )
        return false;
      if (q) {
        const hay = `${h.name} ${h.cityName ?? h.city} ${h.specialties.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const near = a.distanceKm - b.distanceKm;
      if (sortBy === "cheapest") {
        return (
          (a as MapHospitalItem & { _sortCost: number })._sortCost -
            (b as MapHospitalItem & { _sortCost: number })._sortCost ||
          Number(trustedIds.has(b.id)) - Number(trustedIds.has(a.id)) ||
          near
        );
      }
      if (sortBy === "rating") {
        return (b.qualityIndex ?? b.rating * 16) - (a.qualityIndex ?? a.rating * 16) || near;
      }
      return near;
    });
    // One nearby trusted partner can reach 3rd place, said on screen. Emergency mode returned above
    // without it, and "cheapest" stays truly cheapest: there a partner only wins a tie.
    return sortBy === "cheapest" ? filtered : placePartner(filtered, trustedIds);
  }, [emergencyMode, enrichedHospitals, filters, sortBy, partnerOnly, partnerIds, trustedIds]);

  // Nearest Care benchmarks
  const nearestCareTiers = useMemo(() => {
    const sorted = [...enrichedHospitals].sort((a, b) => a.distanceKm - b.distanceKm);
    const pick = (pred: (h: MapHospitalItem) => boolean) => sorted.find(pred) ?? null;

    const phcChc = pick(
      (h) =>
        h.facilityTypeRaw === "phc" ||
        h.facilityTypeRaw === "chc" ||
        /\b(?:phc|chc|primary health|community health)\b/i.test(h.name)
    );
    const districtH = pick(
      (h) =>
        h.facilityTypeRaw === "district_hospital" ||
        /\b(?:district hospital|civil hospital|jp hospital)\b/i.test(h.name)
    );
    const medCollege = pick(
      (h) =>
        h.facilityTypeRaw === "medical_college" ||
        /\b(?:aiims|medical college|hamidia|gandhi medical)\b/i.test(h.name)
    );
    const er24 = pick((h) => h.hasEmergency);
    const icuFac = pick(
      (h) =>
        Boolean(h.servicesAvailable?.includes("icu")) ||
        h.facilities.some((f) => f.toLowerCase().includes("icu"))
    );
    const activeSpecQuery =
      filters.specialties[0] ?? activeTreatment?.specialty ?? null;
    const specMatch = activeSpecQuery
      ? pick((h) => h.specialties.some((s) => matchesSpecialty(s, activeSpecQuery)))
      : null;

    const rawTiers: Array<{
      key: string;
      label: string;
      hospital: MapHospitalItem | null;
      color: string;
    }> = [
      { key: "phc", label: "Nearest PHC / CHC", hospital: phcChc, color: "#2563EB" },
      { key: "dh", label: "District Hospital", hospital: districtH, color: "#1D4ED8" },
      { key: "mc", label: "Medical College", hospital: medCollege, color: "#275636" },
      { key: "er", label: "24x7 Emergency", hospital: er24, color: "#DC2626" },
      { key: "icu", label: "Nearest ICU", hospital: icuFac, color: "#7C3AED" },
      ...(activeSpecQuery
        ? [{ key: "spec", label: `Nearest ${activeSpecQuery}`, hospital: specMatch, color: "#EA580C" }]
        : []),
    ];

    return rawTiers.filter(
      (x): x is { key: string; label: string; hospital: MapHospitalItem; color: string } =>
        // Further than 60 km is not "near": say nothing rather than mislead.
        Boolean(x.hospital) && x.hospital!.distanceKm <= 60
    );
  }, [enrichedHospitals, filters.specialties, activeTreatment]);

  // Doctors Tab state
  const conditions = useMemo(() => getAllConditions(), []);
  const [docSpecialty, setDocSpecialty] = useState<string>(
    urlSpecialty ?? activeTreatment?.specialty ?? "All"
  );
  const [docConditionSlug, setDocConditionSlug] = useState<string>(urlCondition);
  const [docSearchText, setDocSearchText] = useState<string>("");
  const [docMaxDist, setDocMaxDist] = useState<number>(50);
  const [docFeeMax, setDocFeeMax] = useState<number>(1500);
  const [docLang, setDocLang] = useState<string>("All");
  const [docGender, setDocGender] = useState<string>("All");
  const [docDay, setDocDay] = useState<string>("All");
  const [docHospType, setDocHospType] = useState<HospitalType | "All">("All");
  const [doctors, setDoctors] = useState<DoctorListItem[]>([]);
  const [doctorsTotal, setDoctorsTotal] = useState<number>(0);
  const [doctorsNextOffset, setDoctorsNextOffset] = useState<number | null>(null);
  const [doctorsLoading, setDoctorsLoading] = useState(false);
  const [doctorsLoadingMore, setDoctorsLoadingMore] = useState(false);
  const [doctorsAnnouncement, setDoctorsAnnouncement] = useState<string>("");

  // A link or treatment can ask for a specialty with no doctors: show the usual first visit and say so.
  const [docSwitchedFrom, setDocSwitchedFrom] = useState<string | null>(null);
  useEffect(() => {
    if (docSpecialty === "All" || doctorSpecialties.some((d) => matchesSpecialty(d, docSpecialty))) return;
    const next = searchableSpecialty(docSpecialty, [{ specialties: doctorSpecialties }]);
    setDocSwitchedFrom(docSpecialty);
    setDocSpecialty(next === docSpecialty ? "All" : next);
  }, [docSpecialty, doctorSpecialties]);

  const doctorsAbortRef = useRef<AbortController | null>(null);
  const doctorCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const pendingDoctorFocusIdxRef = useRef<number | null>(null);
  const prevDocFilterSigRef = useRef<string>("");

  useEffect(() => {
    if (urlCondition) {
      setDocConditionSlug(urlCondition);
      const cond = conditions.find((c) => c.slug === urlCondition);
      if (cond) setDocSpecialty(cond.specialty);
    } else if (urlSpecialty) {
      setDocSpecialty(urlSpecialty);
    }
  }, [urlSpecialty, urlCondition, conditions]);

  // Reset hospital pagination to 6 whenever filters, sort, emergency mode, or location change
  useEffect(() => {
    setVisibleLimit(HOSPITAL_INITIAL_SIZE);
    pendingHospFocusIdxRef.current = null;
  }, [filters, sortBy, emergencyMode, selectedCity, sharedLoc.hasExplicitLocation]);

  const buildDoctorsParams = useCallback(
    (offset: number, limit: number) => {
      const qs = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
        specialty: docSpecialty,
        condition: docConditionSlug,
        maxDistanceKm: String(docMaxDist >= 50 ? 500 : docMaxDist),
        feeMax: String(docFeeMax >= 1500 ? 10000 : docFeeMax),
        language: docLang,
        gender: docGender,
        availableDay: docDay,
        hospitalType: docHospType,
        search: docSearchText.trim(),
      });
      // Send coordinates only when GPS granted or distance slider is constrained;
      // otherwise server sorts by relevance then name.
      if (sharedLoc.hasExplicitLocation || docMaxDist < 50) {
        qs.set("lat", activeReferenceCoords.lat.toFixed(4));
        qs.set("lng", activeReferenceCoords.lng.toFixed(4));
      }
      return qs;
    },
    [
      docSpecialty,
      docConditionSlug,
      docMaxDist,
      docFeeMax,
      docLang,
      docGender,
      docDay,
      docHospType,
      docSearchText,
      sharedLoc.hasExplicitLocation,
      activeReferenceCoords.lat,
      activeReferenceCoords.lng,
    ]
  );

  const fetchDoctorsPage = useCallback(
    async (offset: number, limit: number, append: boolean) => {
      const qs = buildDoctorsParams(offset, limit);
      const cacheKey = qs.toString();
      const cached = DOCTORS_CLIENT_CACHE.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        const res = cached.data;
        if (append) {
          setDoctors((prev) => {
            pendingDoctorFocusIdxRef.current = prev.length;
            const seen = new Set(prev.map((d) => d.doctorId));
            return [...prev, ...res.items.filter((d) => !seen.has(d.doctorId))];
          });
          setDoctorsAnnouncement(
            lang === "hi"
              ? `${res.items.length} और डॉक्टर लोड हुए। कुल ${res.total} में से ${offset + res.items.length} दिख रहे हैं।`
              : `Loaded ${res.items.length} more doctors. Showing ${offset + res.items.length} of ${res.total} doctors.`
          );
        } else {
          setDoctors(res.items);
        }
        setDoctorsTotal(res.total);
        setDoctorsNextOffset(res.nextOffset);
        setDoctorsLoading(false);
        setDoctorsLoadingMore(false);
        return;
      }

      doctorsAbortRef.current?.abort();
      const controller = new AbortController();
      doctorsAbortRef.current = controller;

      if (append) setDoctorsLoadingMore(true);
      else setDoctorsLoading(true);

      try {
        const response = await fetch(`/api/doctors?${cacheKey}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = (await response.json()) as DoctorsPaginatedResponse;
        const items = Array.isArray(json.items) ? json.items : [];
        const total = Number(json.total ?? items.length);
        const nextOffset =
          typeof json.nextOffset === "number" ? json.nextOffset : null;

        if (DOCTORS_CLIENT_CACHE.size > 80) {
          const oldestKey = DOCTORS_CLIENT_CACHE.keys().next().value;
          if (oldestKey) DOCTORS_CLIENT_CACHE.delete(oldestKey);
        }
        DOCTORS_CLIENT_CACHE.set(cacheKey, {
          data: { ...json, items, total, nextOffset },
          expiresAt: Date.now() + DOCTORS_CACHE_TTL_MS,
        });

        if (append) {
          setDoctors((prev) => {
            pendingDoctorFocusIdxRef.current = prev.length;
            const seen = new Set(prev.map((d) => d.doctorId));
            return [...prev, ...items.filter((d) => !seen.has(d.doctorId))];
          });
          setDoctorsAnnouncement(
            lang === "hi"
              ? `${items.length} और डॉक्टर लोड हुए। कुल ${total} में से ${offset + items.length} दिख रहे हैं।`
              : `Loaded ${items.length} more doctors. Showing ${offset + items.length} of ${total} doctors.`
          );
        } else {
          setDoctors(items);
        }
        setDoctorsTotal(total);
        setDoctorsNextOffset(nextOffset);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (doctorsAbortRef.current === controller) {
          setDoctorsLoading(false);
          setDoctorsLoadingMore(false);
        }
      }
    },
    [buildDoctorsParams, lang]
  );

  // Filter signature for detecting changes & debouncing (~300ms) while fetching immediately on first tab entry
  const docFilterSig = useMemo(
    () =>
      JSON.stringify([
        docSpecialty,
        docConditionSlug,
        docMaxDist,
        docFeeMax,
        docLang,
        docGender,
        docDay,
        docHospType,
        docSearchText.trim(),
        sharedLoc.hasExplicitLocation,
        sharedLoc.hasExplicitLocation || docMaxDist < 50
          ? activeReferenceCoords.lat.toFixed(4)
          : "",
        sharedLoc.hasExplicitLocation || docMaxDist < 50
          ? activeReferenceCoords.lng.toFixed(4)
          : "",
      ]),
    [
      docSpecialty,
      docConditionSlug,
      docMaxDist,
      docFeeMax,
      docLang,
      docGender,
      docDay,
      docHospType,
      docSearchText,
      sharedLoc.hasExplicitLocation,
      activeReferenceCoords.lat,
      activeReferenceCoords.lng,
    ]
  );

  useEffect(() => {
    if (activeTab !== "doctors") return;
    const isFilterChange =
      prevDocFilterSigRef.current !== "" &&
      prevDocFilterSigRef.current !== docFilterSig;
    prevDocFilterSigRef.current = docFilterSig;

    // Abort any in-flight request when filter/location changes
    doctorsAbortRef.current?.abort();
    pendingDoctorFocusIdxRef.current = null;

    if (!isFilterChange) {
      fetchDoctorsPage(0, INITIAL_PAGE_SIZE, false);
      return () => {
        doctorsAbortRef.current?.abort();
      };
    }

    // Reset immediately on filter change and debounce 300ms
    setDoctorsLoading(true);
    const timer = window.setTimeout(() => {
      fetchDoctorsPage(0, INITIAL_PAGE_SIZE, false);
    }, 300);

    return () => {
      window.clearTimeout(timer);
      doctorsAbortRef.current?.abort();
    };
  }, [activeTab, docFilterSig, fetchDoctorsPage]);

  // Move keyboard focus to first newly loaded doctor card
  useEffect(() => {
    const idx = pendingDoctorFocusIdxRef.current;
    if (idx !== null && doctorCardRefs.current[idx]) {
      doctorCardRefs.current[idx]?.focus();
      pendingDoctorFocusIdxRef.current = null;
    }
  }, [doctors.length]);

  const handleShowMoreDoctors = useCallback(() => {
    const offset = doctorsNextOffset ?? doctors.length;
    fetchDoctorsPage(offset, PAGE_SIZE, true);
  }, [doctorsNextOffset, doctors.length, fetchDoctorsPage]);

  const handleCardClick = (hospitalId: string) => {
    setSelectedHospitalId(hospitalId);
    const found = enrichedHospitals.find((h) => h.id === hospitalId);
    if (found) {
      setNearestCarePolylines([
        {
          id: found.id,
          to: { lat: found.lat, lng: found.lng },
          color: emergencyMode ? "#DC2626" : "#275636",
        },
      ]);
    }
    setPanTrigger((n) => n + 1);
  };

  const resetAllFilters = () => {
    setFilters({ ...DEFAULT_FILTERS, maxEstimatedCost: maxCostCeiling });
  };

  const visibleHospitals =
    displayedHospitals.length > HOSPITAL_OVERFLOW_THRESHOLD
      ? displayedHospitals.slice(0, visibleLimit)
      : displayedHospitals;

  useEffect(() => {
    const idx = pendingHospFocusIdxRef.current;
    if (idx !== null && hospIndexRefs.current[idx]) {
      hospIndexRefs.current[idx]?.focus();
      pendingHospFocusIdxRef.current = null;
    }
  }, [visibleHospitals.length]);

  // Tell hospitals they were shown, once the list has settled (not on every keystroke).
  const shownKey = activeTab === "hospitals" ? visibleHospitals.map((h) => h.id).join(",") : "";
  useEffect(() => {
    if (!shownKey) return;
    const id = window.setTimeout(() => countFacilityEvent("search_impression", shownKey.split(",")), 1500);
    return () => window.clearTimeout(id);
  }, [shownKey]);

  const handleShowMoreHospitals = () => {
    const prevCount = visibleHospitals.length;
    const nextCount = Math.min(displayedHospitals.length, prevCount + HOSPITAL_PAGE_SIZE);
    pendingHospFocusIdxRef.current = prevCount;
    setVisibleLimit(nextCount);
    setHospAnnouncement(
      lang === "hi"
        ? `${nextCount - prevCount} और अस्पताल दिखाए गए। कुल ${displayedHospitals.length} में से ${nextCount} दिख रहे हैं।`
        : `Showing ${nextCount} of ${displayedHospitals.length} hospitals.`
    );
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Emergency Persistent Banner */}
      {emergencyMode && (
        <div className="rounded-2xl border-2 border-red-500 bg-red-600 p-4 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-extrabold">
              <Ambulance className="h-5 w-5 shrink-0" />
              <span>{hp.emergencyBannerTitle}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="tel:108"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 py-1.5 text-xs font-extrabold text-red-700"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{hp.call108}</span>
              </a>
              <a
                href="tel:112"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/40 bg-red-700 px-4 py-1.5 text-xs font-extrabold text-white"
              >
                <span>{hp.call112}</span>
              </a>
              <Link
                href="/emergency"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-extrabold text-white"
              >
                <span>Live Hospital Alert →</span>
              </Link>
            </div>
          </div>
          <p className="mt-2 text-xs text-red-100">{hp.firstAidReminder}</p>
        </div>
      )}

      {/* Shared Situation Bar */}
      <SituationBar compact />

      {/* Header + 3-Tab Switch + Emergency Toggle */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {lang === "hi"
                ? "देखभाल खोजें: अस्पताल, डॉक्टर और मानचित्र"
                : "Find Care: Hospitals, Doctors & Map"}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <LocationChip />
              {!sharedLoc.hasExplicitLocation && (
                <div className="flex flex-wrap gap-1">
                  {CITIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedCity(c)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        selectedCity === c
                          ? "bg-brand-700 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setEmergencyMode((e) => !e)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  emergencyMode
                    ? "bg-red-600 text-white"
                    : "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{emergencyMode ? hp.emergencyToggleOn : hp.emergencyToggleOff}</span>
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Find Care Tabs"
            className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 shrink-0"
          >
            {[
              { id: "hospitals" as const, en: "Hospitals", hi: "अस्पताल", icon: Building2 },
              { id: "doctors" as const, en: "Doctors", hi: "डॉक्टर", icon: UserRound },
              { id: "map" as const, en: "Map", hi: "मानचित्र", icon: MapIcon },
            ].map((tb) => {
              const Icon = tb.icon;
              return (
                <button
                  key={tb.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tb.id}
                  onClick={() => switchTab(tb.id)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                    activeTab === tb.id
                      ? "bg-brand-700 text-white shadow-xs"
                      : "text-slate-700 hover:bg-white/70"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{lang === "hi" ? tb.hi : tb.en}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Nearest Care Panel (Hospitals & Map tabs) */}
      {(activeTab === "hospitals" || activeTab === "map") && nearestCareTiers.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-brand-700">
            <Compass className="h-4 w-4" />
            <span>
              {lang === "hi"
                ? "आपके सबसे नज़दीकी प्रमुख देखभाल केंद्र"
                : "Nearest Key Care Facilities from Your Location"}
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {nearestCareTiers.map((tier) => (
              <div
                key={tier.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-brand-700">{tier.label}</div>
                  <div className="truncate font-semibold text-slate-900">
                    {tier.hospital.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {tier.hospital.distanceKm} km away
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleCardClick(tier.hospital.id);
                    setDetailModal({
                      id: tier.hospital.id,
                      name: tier.hospital.name,
                    });
                  }}
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB: HOSPITALS */}
      {activeTab === "hospitals" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Desktop Sidebar Filters */}
          {!emergencyMode && (
            <aside className="hidden lg:col-span-3 lg:block">
              <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <HospitalFilters
                  filters={filters}
                  onChange={setFilters}
                  onReset={resetAllFilters}
                  allSpecialties={offeredSpecialties}
                  districts={districts}
                  hasActiveTreatment={Boolean(activeTreatment)}
                  maxCostCeiling={maxCostCeiling}
                  t={t}
                />
              </div>
            </aside>
          )}

          {/* List + Map */}
          <div className={emergencyMode ? "lg:col-span-12 space-y-4" : "lg:col-span-9 space-y-4"}>
            {!emergencyMode && (
              <section
                aria-label={lang === "hi" ? "अस्पतालों की तुलना" : "Compare hospitals"}
                className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 p-4 text-white shadow-md sm:p-5"
              >
                <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-200">
                      <GitCompare className="h-4 w-4" /> {lang === "hi" ? "मुख्य सुविधा" : "Key feature"}
                    </p>
                    <h2 className="mt-1 text-lg font-extrabold sm:text-xl">
                      {lang === "hi"
                        ? `${MAX_COMPARE_HOSPITALS} अस्पताल तक की आमने-सामने तुलना`
                        : `Compare up to ${MAX_COMPARE_HOSPITALS} hospitals side by side`}
                    </h2>
                    <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-brand-50/90">
                      <li>
                        <span className="font-bold text-white">1.</span>{" "}
                        {lang === "hi" ? "कार्ड के कोने में ☐ पर टैप करें" : "Tap ☐ on a hospital card"}
                      </li>
                      <li>
                        <span className="font-bold text-white">2.</span>{" "}
                        {lang === "hi" ? "कम से कम 2 चुनें" : "Pick at least 2"}
                      </li>
                      <li>
                        <span className="font-bold text-white">3.</span>{" "}
                        {lang === "hi" ? "खर्च, दूरी, सुविधाएँ और स्कोर ग्राफ़ में देखें" : "See cost, distance, facilities & score in charts"}
                      </li>
                    </ol>
                    {compareIds.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {compareIds.map((id) => {
                          const h = allHospitals.find((x) => x.id === id);
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => toggleCompare(id)}
                              title={lang === "hi" ? "हटाएँ" : "Remove"}
                              className="inline-flex max-w-[200px] items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/25"
                            >
                              <span className="truncate">{h?.name ?? id}</span>
                              <span aria-hidden>×</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
                    <div className="flex items-center gap-1" aria-label={`${compareIds.length} / ${MAX_COMPARE_HOSPITALS}`}>
                      {Array.from({ length: MAX_COMPARE_HOSPITALS }).map((_, i) => (
                        <span
                          key={i}
                          className={`h-2.5 w-5 rounded-full transition-colors duration-300 ${
                            i < compareIds.length ? "bg-amber-300" : "bg-white/20"
                          }`}
                        />
                      ))}
                    </div>
                    <Link
                      href={`/compare${activeTreatment ? `?treatment=${encodeURIComponent(activeTreatment.id)}` : ""}`}
                      aria-disabled={compareIds.length < 2}
                      onClick={(e) => {
                        if (compareIds.length < 2) e.preventDefault();
                      }}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-extrabold transition ${
                        compareIds.length >= 2
                          ? "bg-white text-brand-700 shadow-md hover:-translate-y-0.5"
                          : "cursor-not-allowed bg-white/20 text-white/70"
                      }`}
                    >
                      {compareIds.length >= 2
                        ? lang === "hi"
                          ? `${compareIds.length} अस्पताल तुलना करें`
                          : `Compare ${compareIds.length} hospitals`
                        : lang === "hi"
                          ? `${compareIds.length}/${MAX_COMPARE_HOSPITALS} चुने गए`
                          : `${compareIds.length}/${MAX_COMPARE_HOSPITALS} selected`}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </section>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
              <span className="font-bold text-slate-800">
                {displayedHospitals.length}{" "}
                {lang === "hi" ? "अस्पताल मिले" : "hospitals matching"}
              </span>

              <div className="flex items-center gap-2">
                {!emergencyMode && (
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-bold text-slate-800 lg:hidden"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-brand-700" />
                    <span>{hp.filtersTitle}</span>
                  </button>
                )}

                {!emergencyMode && partnerIds.size > 0 && (
                  <button
                    type="button"
                    aria-pressed={partnerOnly}
                    onClick={() => setPartnerOnly((v) => !v)}
                    title="Partner hospitals take appointment requests in the app"
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold ${
                      partnerOnly
                        ? "border-brand-700 bg-brand-50 text-brand-700"
                        : "border-slate-200 bg-slate-50 text-slate-800"
                    }`}
                  >
                    <Handshake className="h-3.5 w-3.5 text-brand-700" />
                    <span>{lang === "hi" ? "पार्टनर अस्पताल" : "Partner hospitals"}</span>
                  </button>
                )}

                <select
                  aria-label="Sort hospitals"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-bold text-slate-800"
                >
                  <option value="nearest">{hp.sortOptions.nearest}</option>
                  <option value="cheapest">{hp.sortOptions.cheapest}</option>
                  <option value="rating">{hp.sortOptions.rating}</option>
                </select>
              </div>
            </div>

            {!emergencyMode && trustedIds.size > 0 && (
              <p className="text-xs text-slate-600">
                {lang === "hi"
                  ? "पास का एक भरोसेमंद पार्टनर तीसरी जगह तक आ सकता है। पार्टनर हमें मासिक फ़ीस देते हैं। इमरजेंसी में ऐसा कभी नहीं होता।"
                  : "One nearby trusted partner can move up to 3rd place. Partners pay us a monthly fee. This never happens in an emergency."}
              </p>
            )}

            {displayedHospitals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-3">
                <AlertTriangle className="mx-auto h-8 w-8 text-amber-600" />
                <p className="text-sm font-bold text-slate-900">
                  {hp.emptyTitle}
                </p>
                <p className="text-xs text-slate-500">{hp.emptyDesc}</p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{hp.resetFilters}</span>
                </button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {visibleHospitals.map((hospital, idx) => {
                  const selected = selectedHospitalId === hospital.id;
                  const compared = isCompared(hospital.id);
                  const disableCompare = !compared && maxReached;
                  return (
                    <div
                      key={hospital.id}
                      tabIndex={-1}
                      ref={(el) => {
                        cardRefs.current[hospital.id] = el;
                        hospIndexRefs.current[idx] = el;
                      }}
                      onClick={() => handleCardClick(hospital.id)}
                      className={`flex cursor-pointer flex-col gap-3 rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${
                        selected
                          ? "border-brand-700 ring-2 ring-brand-700/25"
                          : "border-slate-200 hover:border-brand-300"
                      }`}
                    >
                      {/* Header: photo + name + meta */}
                      <div className="flex items-start gap-3">
                        <HospitalThumb
                          id={hospital.id}
                          name={hospital.name}
                          type={hospital.type}
                          className="h-16 w-16 sm:h-[72px] sm:w-[72px]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="line-clamp-2 text-[15px] font-extrabold leading-snug text-slate-900">
                              {hospital.name}
                            </h2>
                            <button
                              type="button"
                              disabled={disableCompare}
                              aria-pressed={compared}
                              aria-label={compared ? `Remove ${hospital.name} from compare` : `Compare ${hospital.name}`}
                              title={compared ? "Added to compare" : "Compare"}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCompare(hospital.id);
                              }}
                              className={`-mr-1 -mt-1 shrink-0 rounded-lg p-1.5 disabled:opacity-40 ${
                                compared ? "text-brand-700" : "text-slate-400 hover:text-slate-700"
                              }`}
                            >
                              {compared ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                            </button>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${
                                TYPE_BADGE_CLASSES[hospital.type]
                              }`}
                            >
                              {hp.types[hospital.type]}
                            </span>
                            <span className="inline-flex items-center gap-0.5 font-semibold text-slate-600">
                              <MapPin className="h-3 w-3 text-brand-700" />
                              {hospital.distanceKm} km
                            </span>
                            {showDemoRatings && !patientRatings[hospital.id] && (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
                                <Star className="h-3 w-3 fill-amber-400" />
                                {hospital.rating.toFixed(1)}
                              </span>
                            )}
                          </div>
                          {(hospital.hasEmergency || partnerIds.has(hospital.id) || patientRatings[hospital.id]) && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {hospital.hasEmergency && (
                                <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 ring-1 ring-red-200">
                                  24x7 ER
                                </span>
                              )}
                              {trustedIds.has(hospital.id) && (
                                <TrustedTag hi={lang === "hi"} demo={partnerById.get(hospital.id)?.is_demo ?? true} />
                              )}
                              {patientRatings[hospital.id] && <PatientRating rating={patientRatings[hospital.id]} hi={lang === "hi"} />}
                              {partnerById.get(hospital.id)?.offer && (
                                <OfferTag offer={partnerById.get(hospital.id)!.offer!} hi={lang === "hi"} />
                              )}
                              {typeof partnerById.get(hospital.id)?.followupPct === "number" && (
                                <FollowupTag pct={partnerById.get(hospital.id)!.followupPct!} hi={lang === "hi"} />
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {hospital.estimatedCost !== undefined && (
                        <div className="flex items-baseline justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
                          <span className="min-w-0 truncate text-slate-500">
                            Est. {activeTreatment?.name}
                          </span>
                          <span className="shrink-0 text-base font-extrabold text-brand-700">
                            {formatInr(hospital.estimatedCost)}
                          </span>
                        </div>
                      )}

                      {/* Actions */}
                      <div className="mt-auto grid grid-cols-3 gap-2 text-xs">
                        <a
                          href={`tel:${hospital.phone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-brand-700 px-2 font-bold text-white hover:bg-brand-800"
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          <span>{hp.callBtn}</span>
                        </a>
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${hospital.lat},${hospital.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-200 px-2 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Navigation className="h-3.5 w-3.5 text-brand-700" />
                          <span className="truncate">{hp.directionsBtn}</span>
                        </a>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailModal({ id: hospital.id, name: hospital.name });
                          }}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-200 px-2 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <BedDouble className="h-3.5 w-3.5 text-brand-700" />
                          <span>Details</span>
                        </button>
                        {partnerIds.has(hospital.id) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRequestFor({ id: hospital.id, name: hospital.name });
                            }}
                            className="col-span-3 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-brand-700 bg-brand-50 px-3 font-bold text-brand-700 hover:bg-brand-100"
                          >
                            <Handshake className="h-3.5 w-3.5" />
                            <span>{lang === "hi" ? "अपॉइंटमेंट माँगें" : "Request appointment"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <ShowMoreFooter
              shownCount={visibleHospitals.length}
              totalCount={displayedHospitals.length}
              hasMore={
                displayedHospitals.length > HOSPITAL_OVERFLOW_THRESHOLD &&
                visibleHospitals.length < displayedHospitals.length
              }
              loadingMore={false}
              onShowMore={handleShowMoreHospitals}
              nounEn="hospitals"
              nounHi="अस्पताल"
              lang={lang}
              announcement={hospAnnouncement}
            />
          </div>
        </div>
      )}

      {/* TAB: DOCTORS */}
      {activeTab === "doctors" && (
        <div className="space-y-5">
          {(docSpecialty === "Psychiatry" ||
            docSpecialty === "Clinical Psychology/Counselling") && (
            <SensitiveCareBanner compact />
          )}

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={docSearchText}
                  onChange={(e) => setDocSearchText(e.target.value)}
                  placeholder="Search doctor, hospital, qualification..."
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs"
                />
              </div>

              <select
                value={docSpecialty}
                onChange={(e) => {
                  setDocSpecialty(e.target.value);
                  setDocSwitchedFrom(null);
                  setDocConditionSlug("");
                }}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
              >
                <option value="All">All Specialties</option>
                {offeredSpecialties.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={docHospType}
                onChange={(e) =>
                  setDocHospType(e.target.value as HospitalType | "All")
                }
                className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold"
              >
                <option value="All">All Hospital Types</option>
                <option value="government">Government</option>
                <option value="trust">Trust</option>
                <option value="private">Private</option>
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-4 text-xs">
              <div>
                <label className="font-semibold text-slate-600">
                  Max Distance: {docMaxDist >= 50 ? "Any" : `${docMaxDist} km`}
                </label>
                <input
                  type="range"
                  min={5}
                  max={50}
                  step={5}
                  value={docMaxDist}
                  onChange={(e) => setDocMaxDist(Number(e.target.value))}
                  className="mt-1 w-full accent-brand-700"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">
                  Max Fee: {docFeeMax >= 1500 ? "Any" : `₹${docFeeMax}`}
                </label>
                <input
                  type="range"
                  min={100}
                  max={1500}
                  step={100}
                  value={docFeeMax}
                  onChange={(e) => setDocFeeMax(Number(e.target.value))}
                  className="mt-1 w-full accent-brand-700"
                />
              </div>
              <select
                value={docLang}
                onChange={(e) => setDocLang(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-semibold"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l === "All" ? "Any Language" : l}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={docGender}
                  onChange={(e) => setDocGender(e.target.value)}
                  className="min-h-[38px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2 font-semibold"
                >
                  <option value="All">Any Gender</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
                <select
                  value={docDay}
                  onChange={(e) => setDocDay(e.target.value)}
                  className="min-h-[38px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2 font-semibold"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>
                      {d === "All" ? "Any Day" : d}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {docSwitchedFrom && (
            <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
              {lang === "hi"
                ? `हमारी सूची में अभी ${docSwitchedFrom} का कोई डॉक्टर नहीं है। ${docSpecialty === "All" ? "सभी डॉक्टर" : docSpecialty + " के डॉक्टर"} दिखा रहे हैं।`
                : `We have no ${docSwitchedFrom} doctors listed yet. Showing ${docSpecialty === "All" ? "all doctors" : docSpecialty + " doctors"} instead.`}
            </p>
          )}

          {doctorsLoading && doctors.length === 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-200" />
              ))}
            </div>
          ) : doctors.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-600">
              {lang === "hi"
                ? "इन फ़िल्टर से कोई डॉक्टर नहीं मिला।"
                : "No matching doctors found for these filters."}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {doctors.map((d, idx) => (
                  <DoctorCard
                    key={d.doctorId}
                    doctor={d}
                    cardRef={(el) => {
                      doctorCardRefs.current[idx] = el;
                    }}
                  />
                ))}
                {doctorsLoadingMore &&
                  [1, 2, 3].map((i) => (
                    <div
                      key={`doc-skel-${i}`}
                      className="h-44 animate-pulse rounded-2xl bg-slate-200"
                    />
                  ))}
              </div>

              <ShowMoreFooter
                shownCount={doctors.length}
                totalCount={doctorsTotal}
                hasMore={doctorsNextOffset !== null && doctors.length < doctorsTotal}
                loadingMore={doctorsLoadingMore}
                onShowMore={handleShowMoreDoctors}
                nounEn="doctors"
                nounHi="डॉक्टर"
                lang={lang}
                announcement={doctorsAnnouncement}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB: MAP */}
      {activeTab === "map" && (
        <div className="space-y-4">
          <div className="h-[460px] sm:h-[580px] rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
            <HospitalMap
              hospitals={displayedHospitals.slice(0, 180)}
              center={activeReferenceCoords}
              selectedId={selectedHospitalId}
              panTrigger={panTrigger}
              emergencyMode={emergencyMode}
              userHasGps={sharedLoc.hasExplicitLocation}
              accuracyMeters={sharedLoc.accuracyMeters}
              radiusKm={filters.maxDistanceKm}
              polylines={nearestCarePolylines}
              onSelectHospital={(id) => setSelectedHospitalId(id)}
              labels={{
                youLabel: hp.youLabel,
                kmAway: hp.kmAway,
                estCost: hp.estCost,
                call: hp.callBtn,
                directions: hp.directionsBtn,
                types: hp.types,
              }}
            />
          </div>
          <p className="text-xs text-slate-500">
            Showing up to 180 matching mapped facilities near{" "}
            <strong>{selectedCity}</strong>. Click any pin to highlight details.
          </p>
        </div>
      )}

      {/* Mobile Filter Bottom Sheet */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/60 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileFiltersOpen(false);
          }}
        >
          <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-extrabold">{hp.filtersTitle}</span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="rounded-lg p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <HospitalFilters
              filters={filters}
              onChange={setFilters}
              onReset={resetAllFilters}
              allSpecialties={offeredSpecialties}
              districts={districts}
              hasActiveTreatment={Boolean(activeTreatment)}
              maxCostCeiling={maxCostCeiling}
              t={t}
            />
          </div>
        </div>
      )}

      {/* Sticky Compare Bar */}
      {compareIds.length >= 1 && (
        <div className="fixed inset-x-0 bottom-24 z-40 mx-auto max-w-lg px-4 md:bottom-6">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-brand-700 px-4 py-3 text-white shadow-2xl shadow-brand-900/30 ring-1 ring-white/10">
            <div className="flex min-w-0 items-center gap-2 text-xs font-bold">
              <GitCompare className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {compareIds.length < 2
                  ? lang === "hi"
                    ? "तुलना के लिए 1 और चुनें"
                    : "Pick 1 more to compare"
                  : lang === "hi"
                    ? `तुलना (${compareIds.length}/${MAX_COMPARE_HOSPITALS})`
                    : `Compare (${compareIds.length}/${MAX_COMPARE_HOSPITALS})`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearCompare}
                className="rounded-lg px-2 py-1 text-xs text-brand-100 hover:bg-white/10"
              >
                Clear
              </button>
              <Link
                href={`/compare${
                  activeTreatment
                    ? `?treatment=${encodeURIComponent(activeTreatment.id)}`
                    : ""
                }`}
                aria-disabled={compareIds.length < 2}
                onClick={(e) => {
                  if (compareIds.length < 2) e.preventDefault();
                }}
                className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-extrabold ${
                  compareIds.length >= 2 ? "bg-white text-brand-700" : "cursor-not-allowed bg-white/30 text-white/80"
                }`}
              >
                <span>{lang === "hi" ? "अभी तुलना करें" : "Compare Now"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {requestFor && (
        <PartnerRequestDialog
          hospital={requestFor}
          kind="appointment"
          treatmentId={activeTreatment?.id}
          onClose={() => setRequestFor(null)}
        />
      )}

      {detailModal && (
        <FacilityDetailModal
          facilityId={detailModal.id}
          facilityName={detailModal.name}
          treatment={urlHospital === detailModal.id && urlTreatmentId ? activeTreatment : undefined}
          onRequest={partnerIds.has(detailModal.id) ? () => setRequestFor(detailModal) : undefined}
          partner={partnerById.get(detailModal.id)}
          rating={patientRatings[detailModal.id]}
          onClose={() => {
            setDetailModal(null);
            if (urlHospital) {
              const params = new URLSearchParams(searchParams.toString());
              params.delete("hospital");
              router.replace(`/find-care?${params.toString()}`, { scroll: false });
            }
          }}
        />
      )}

      <DataSources variant="compact" />
    </div>
  );
}

export default function FindCarePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-96 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      }
    >
      <FindCareContent />
    </Suspense>
  );
}
