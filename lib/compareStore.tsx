"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "sehatsaarthi_compare_ids";
export const MAX_COMPARE_HOSPITALS = 4;

interface CompareContextValue {
  selectedIds: string[];
  isSelected: (id: string) => boolean;
  toggleCompare: (id: string) => void;
  removeCompare: (id: string) => void;
  clearCompare: () => void;
  maxReached: boolean;
}

const CompareContext = createContext<CompareContextValue | undefined>(undefined);

/**
 * Global hospital comparison selection store backed by localStorage (max 3 hospitals).
 */
export function CompareProvider({ children }: { children: ReactNode }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSelectedIds(
            parsed.filter((x): x is string => typeof x === "string").slice(0, MAX_COMPARE_HOSPITALS)
          );
        }
      }
    } catch {
      // Ignore invalid localStorage payload
    }
  }, []);

  const persist = (next: string[]) => {
    setSelectedIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  };

  const isSelected = (id: string) => selectedIds.includes(id);

  const toggleCompare = (id: string) => {
    if (selectedIds.includes(id)) {
      persist(selectedIds.filter((item) => item !== id));
    } else if (selectedIds.length < MAX_COMPARE_HOSPITALS) {
      persist([...selectedIds, id]);
    }
  };

  const removeCompare = (id: string) => {
    persist(selectedIds.filter((item) => item !== id));
  };

  const clearCompare = () => {
    persist([]);
  };

  return (
    <CompareContext.Provider
      value={{
        selectedIds,
        isSelected,
        toggleCompare,
        removeCompare,
        clearCompare,
        maxReached: selectedIds.length >= MAX_COMPARE_HOSPITALS,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) {
    throw new Error("useCompare must be used inside CompareProvider");
  }
  return ctx;
}
