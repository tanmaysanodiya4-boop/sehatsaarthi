"use client";

import { useCallback, useEffect, useState } from "react";

/** Hospitals the user wants an emergency alert to go to first. Stored on this device only. */
export interface EmergencyPrefHospital {
  id: string;
  name: string;
  city?: string;
}

const KEY = "sehat_v1_emergency_hospitals";
export const MAX_EMERGENCY_PREFS = 3;
const EVENT = "sehat-emergency-prefs";

function read(): EmergencyPrefHospital[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as EmergencyPrefHospital[]) : [];
    return Array.isArray(parsed)
      ? parsed.filter((h) => h && typeof h.id === "string" && typeof h.name === "string").slice(0, MAX_EMERGENCY_PREFS)
      : [];
  } catch {
    return [];
  }
}

export function useEmergencyPrefs() {
  const [prefs, setPrefs] = useState<EmergencyPrefHospital[]>([]);
  useEffect(() => {
    setPrefs(read());
    // Keep every component using this hook (picker + form) in sync, also across tabs.
    const sync = () => setPrefs(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const save = useCallback((next: EmergencyPrefHospital[]) => {
    const trimmed = next.slice(0, MAX_EMERGENCY_PREFS);
    setPrefs(trimmed);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(trimmed));
      window.dispatchEvent(new Event(EVENT));
    } catch {
      /* storage unavailable: keep in memory */
    }
  }, []);

  const add = useCallback(
    (h: EmergencyPrefHospital) => {
      const cur = read();
      if (cur.some((x) => x.id === h.id) || cur.length >= MAX_EMERGENCY_PREFS) return;
      save([...cur, h]);
    },
    [save]
  );
  const remove = useCallback((id: string) => save(read().filter((x) => x.id !== id)), [save]);

  return { prefs, add, remove };
}
