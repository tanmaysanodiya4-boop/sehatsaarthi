"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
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
};

const DataContext = createContext<DataContextValue>(DEFAULT_FALLBACK);

/**
 * Loads /api/data/snapshot asynchronously and swaps the live Supabase+PostGIS
 * layer in place while keeping seeded /data/*.json as instantaneous offline fallback.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<DataContextValue, "refreshSnapshot">>({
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
      const res = await fetch("/api/data/snapshot", { cache: "no-store" });
      if (!res.ok) throw new Error("Snapshot fetch failed");
      const data = await res.json();
      setState({
        mode: data.mode === "live" ? "live" : "offline",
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
      });
    } catch {
      setState((prev) => ({
        ...prev,
        mode: "offline",
        loading: false,
      }));
    }
  }, []);

  useEffect(() => {
    refreshSnapshot();
  }, [refreshSnapshot]);

  return (
    <DataContext.Provider value={{ ...state, refreshSnapshot }}>
      {children}
    </DataContext.Provider>
  );
}

export function useDataTrust(): DataContextValue {
  return useContext(DataContext);
}
