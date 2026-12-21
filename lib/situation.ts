"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { AgeBand } from "@/lib/costModel";
import type { AyushmanCardStatus, IncomeBand } from "@/lib/realCost";
import type { City, HospitalType, RoomType } from "@/lib/types";
import { getHomeTowns } from "@/lib/data";
import { useLocation } from "@/lib/locationProvider";

export const SITUATION_STORAGE_KEY = "sehat_v1_situation";
const SITUATION_EVENT = "sehat-situation-updated";

export interface PatientSituation {
  treatmentId: string;
  city: City;
  homeTownId: string;
  hospitalType: HospitalType;
  roomType: RoomType;
  preferredHospitalId: string | null;
  ageBand: AgeBand;
  hasAyushmanCard: AyushmanCardStatus;
  age70Plus: boolean;
  incomeBand: IncomeBand;
  savings: number;
  privateInsuranceCover: number;
  attendants: number; // 0-3
  dailyWageLost: number; // INR/day
}

export const DEFAULT_SITUATION: PatientSituation = {
  treatmentId: "trt-07",
  city: "Bhopal",
  homeTownId: "twn-sehore",
  hospitalType: "private",
  roomType: "general",
  preferredHospitalId: null,
  ageBand: "36-55",
  hasAyushmanCard: "not_sure",
  age70Plus: false,
  incomeBand: "lower_middle",
  savings: 45000,
  privateInsuranceCover: 0,
  attendants: 2,
  dailyWageLost: 600,
};

export function inferHubCityFromTownName(name?: string | null): City {
  if (!name) return "Bhopal";
  const low = name.toLowerCase();
  if (
    low.includes("indore") ||
    low.includes("ujjain") ||
    low.includes("dewas") ||
    low.includes("dhar") ||
    low.includes("mhow") ||
    low.includes("khandwa") ||
    low.includes("khargone") ||
    low.includes("ratlam") ||
    low.includes("jhabua") ||
    low.includes("burhanpur")
  ) {
    return "Indore";
  }
  if (
    low.includes("jabalpur") ||
    low.includes("katni") ||
    low.includes("mandla") ||
    low.includes("seoni") ||
    low.includes("chhindwara") ||
    low.includes("narsinghpur") ||
    low.includes("damoh") ||
    low.includes("sagar") ||
    low.includes("rewa") ||
    low.includes("satna") ||
    low.includes("shahdol") ||
    low.includes("pandhurna") ||
    low.includes("singrauli") ||
    low.includes("balaghat")
  ) {
    return "Jabalpur";
  }
  return "Bhopal";
}

export function loadSituation(storage?: Storage): PatientSituation {
  const store =
    storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return DEFAULT_SITUATION;
  try {
    const raw = store.getItem(SITUATION_STORAGE_KEY);
    if (!raw) return DEFAULT_SITUATION;
    const parsed = JSON.parse(raw) as Partial<PatientSituation>;
    return {
      ...DEFAULT_SITUATION,
      ...parsed,
      savings: Math.max(0, Number(parsed.savings ?? DEFAULT_SITUATION.savings)),
      privateInsuranceCover: Math.max(
        0,
        Number(
          parsed.privateInsuranceCover ?? DEFAULT_SITUATION.privateInsuranceCover
        )
      ),
      attendants: Math.min(
        3,
        Math.max(0, Number(parsed.attendants ?? DEFAULT_SITUATION.attendants))
      ),
      dailyWageLost: Math.max(
        0,
        Number(parsed.dailyWageLost ?? DEFAULT_SITUATION.dailyWageLost)
      ),
    };
  } catch {
    return DEFAULT_SITUATION;
  }
}

export function saveSituation(
  next: PatientSituation,
  storage?: Storage
): void {
  const store =
    storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(SITUATION_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== "undefined" && !storage) {
      window.dispatchEvent(new Event(SITUATION_EVENT));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function clearSituation(storage?: Storage): void {
  const store =
    storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.removeItem(SITUATION_STORAGE_KEY);
    if (typeof window !== "undefined" && !storage) {
      window.dispatchEvent(new Event(SITUATION_EVENT));
    }
  } catch {
    // Ignore
  }
}

interface SituationContextValue {
  situation: PatientSituation;
  hydrated: boolean;
  updateSituation: (patch: Partial<PatientSituation>) => void;
  resetSituation: () => void;
}

const SituationContext = createContext<SituationContextValue>({
  situation: DEFAULT_SITUATION,
  hydrated: false,
  updateSituation: () => {},
  resetSituation: () => {},
});

export function SituationProvider({ children }: { children: ReactNode }) {
  const [situation, setSituation] =
    useState<PatientSituation>(DEFAULT_SITUATION);
  const [hydrated, setHydrated] = useState(false);
  const sharedLoc = useLocation();

  useEffect(() => {
    setSituation(loadSituation());
    setHydrated(true);

    const onSync = () => setSituation(loadSituation());
    const onStorage = (e: StorageEvent) => {
      if (e.key === SITUATION_STORAGE_KEY || e.key === null) {
        onSync();
      }
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SITUATION_EVENT, onSync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SITUATION_EVENT, onSync);
    };
  }, []);

  // Keep city/town synced gently with explicit LocationProvider town selection when set
  useEffect(() => {
    if (!hydrated || !sharedLoc.hasExplicitLocation) return;
    if (sharedLoc.selectedTown?.id) {
      const towns = getHomeTowns();
      const matched = towns.find(
        (tw) =>
          tw.id === sharedLoc.selectedTown?.id ||
          tw.name.toLowerCase() === sharedLoc.selectedTown?.name.toLowerCase()
      );
      if (matched) {
        setSituation((prev) => {
          if (
            prev.homeTownId === matched.id &&
            prev.city === inferHubCityFromTownName(matched.name)
          ) {
            return prev;
          }
          const updated: PatientSituation = {
            ...prev,
            homeTownId: matched.id,
            city: inferHubCityFromTownName(matched.name),
          };
          saveSituation(updated);
          return updated;
        });
      }
    }
  }, [hydrated, sharedLoc.hasExplicitLocation, sharedLoc.selectedTown]);

  const updateSituation = useCallback((patch: Partial<PatientSituation>) => {
    setSituation((prev) => {
      const next: PatientSituation = {
        ...prev,
        ...patch,
      };
      if (patch.age70Plus === true) {
        next.ageBand = "56+";
      }
      saveSituation(next);
      return next;
    });
  }, []);

  const resetSituation = useCallback(() => {
    clearSituation();
    setSituation(DEFAULT_SITUATION);
  }, []);

  return React.createElement(
    SituationContext.Provider,
    { value: { situation, hydrated, updateSituation, resetSituation } },
    children
  );
}

export function useSituation(): SituationContextValue {
  return useContext(SituationContext);
}
