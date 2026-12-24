"use client";

import React, { startTransition,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  getAllHospitals,
  getAllTreatments,
  getHomeTowns,
} from "@/lib/data";
import type { HomeTown, Hospital, Treatment } from "@/lib/types";

export interface DistrictSummary {
  id: string;
  name: string;
  hq_city_name: string;
}

export interface CitySummary {
  id: string;
  district_id: string;
  name: string;
  tier_label: "X" | "Y" | "Z";
  tier_basis: string;
  is_state_capital: boolean;
  is_district_hq: boolean;
  lat: number;
  lng: number;
}

export interface SourceSummary {
  id: string;
  name: string;
  url: string | null;
  license: string;
  version: string | null;
  provenance: string;
  notes: string | null;
}

export interface AssumptionSummary {
  id: string;
  kind: string;
  key: string;
  low: number;
  high: number;
  rationale: string;
}

export interface TrustCounts {
  totalFacilities: number;
  snapshotFacilities?: number;
  totalDistricts: number;
  totalTreatments: number;
  totalDoctors?: number;
  totalPrices?: number;
  totalCostRecords?: number;
  hbpOfficial: number;
  hbpModeled: number;
  osmFacilities?: number;
  derivedFacilities?: number;
  nullPmjay?: number;
  verifiedPmjay?: number;
  conditionsCount: number;
}

interface DataContextValue {
  mode: "live" | "offline";
  /** Set when the database was slow and the saved copy is shown. */
  savedAt?: string;
  loading: boolean;
  showDemoRatings: boolean;
  facilities: Hospital[];
  treatments: Treatment[];
  towns: HomeTown[];
  districts: DistrictSummary[];
  cities: CitySummary[];
  sources: SourceSummary[];
  assumptions: AssumptionSummary[];
  trustCounts: TrustCounts;
  refreshSnapshot: () => Promise<void>;
  /** Loads hospitals by id when a link names one outside the compact list. */
  ensureFacilities: (ids: string[]) => void;
}

const DEFAULT_FALLBACK: DataContextValue = {
  mode: "offline",
  loading: true,
  showDemoRatings: true,
  facilities: getAllHospitals(),
  treatments: getAllTreatments(),
  towns: getHomeTowns(),
  districts: [],
  cities: [],
  sources: [],
  assumptions: [],
  trustCounts: {
    totalFacilities: getAllHospitals().length,
    totalDistricts: 3,
    totalTreatments: getAllTreatments().length,
    hbpOfficial: 0,
    hbpModeled: getAllTreatments().length,
    conditionsCount: 41,
  },
  refreshSnapshot: async () => {},
  ensureFacilities: () => {},
};

const DataContext = createContext<DataContextValue>(DEFAULT_FALLBACK);

/**
 * Loads /api/data/snapshot asynchronously and swaps the live Supabase+PostGIS
 * layer in place while keeping seeded /data/*.json as instantaneous offline fallback.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<DataContextValue, "refreshSnapshot" | "ensureFacilities">>({
    mode: "offline",
    loading: true,
    showDemoRatings: true,
    facilities: getAllHospitals(),
    treatments: getAllTreatments(),
    towns: getHomeTowns(),
    districts: [],
    cities: [],
    sources: [],
    assumptions: [],
    trustCounts: DEFAULT_FALLBACK.trustCounts,
  });

  const refreshSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/data/snapshot");
      if (!res.ok) throw new Error("Snapshot fetch failed");
      const data = await res.json();
      // The full list redraws a lot: let taps and scrolling go first.
      startTransition(() => setState({
        mode: data.mode === "live" ? "live" : "offline",
        savedAt: data.savedAt,
        loading: false,
        showDemoRatings: data.showDemoRatings !== false,
        facilities:
          Array.isArray(data.facilities) && data.facilities.length > 0
            ? data.facilities
            : getAllHospitals(),
        treatments:
          Array.isArray(data.treatments) && data.treatments.length > 0
            ? data.treatments
            : getAllTreatments(),
        towns:
          Array.isArray(data.towns) && data.towns.length > 0
            ? data.towns
            : getHomeTowns(),
        districts: Array.isArray(data.districts) ? data.districts : [],
        cities: Array.isArray(data.cities) ? data.cities : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
        assumptions: Array.isArray(data.assumptions) ? data.assumptions : [],
        trustCounts: data.trustCounts ?? DEFAULT_FALLBACK.trustCounts,
      }));
    } catch {
      setState((prev) => ({
        ...prev,
        mode: "offline",
        loading: false,
      }));
    }
  }, []);

  // Hospital and admin screens have their own data, so they skip the big patient list.
  const wanted = !/^\/(portal|admin|hospital)(\/|$)/.test(usePathname() ?? "/");
  const loaded = useRef(false);
  useEffect(() => {
    if (!wanted || loaded.current) return;
    loaded.current = true;
    refreshSnapshot();
  }, [wanted, refreshSnapshot]);

  // Extra hospitals are kept apart so a snapshot refresh does not drop them.
  const [extra, setExtra] = useState<Hospital[]>([]);
  const asked = useRef(new Set<string>());
  const ensureFacilities = useCallback((ids: string[]) => {
    const missing = ids.filter((id) => id && !asked.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => asked.current.add(id));
    fetch(`/api/data/snapshot?ids=${missing.map(encodeURIComponent).join(",")}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.facilities)) setExtra((prev) => [...prev, ...(data.facilities as Hospital[])]);
      })
      .catch(() => missing.forEach((id) => asked.current.delete(id)));
  }, []);

  const facilities = useMemo(() => {
    const known = new Set(state.facilities.map((f) => f.id));
    const add = extra.filter((f) => !known.has(f.id));
    return add.length > 0 ? [...state.facilities, ...add] : state.facilities;
  }, [state.facilities, extra]);

  return (
    <DataContext.Provider value={{ ...state, facilities, refreshSnapshot, ensureFacilities }}>
      {children}
    </DataContext.Provider>
  );
}

export function useDataTrust(): DataContextValue {
  return useContext(DataContext);
}
