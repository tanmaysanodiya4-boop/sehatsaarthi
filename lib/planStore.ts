"use client";

import { useCallback, useEffect, useState } from "react";
import type { City, RoomType } from "./types";

export const PLANS_STORAGE_KEY = "sehat_v1_plans";
export const PROFILE_STORAGE_KEY = "sehat_v1_profile";
export const PENDING_PLAN_KEY = "sehat_pending_plan";
const SYNC_EVENT = "sehat-plan-sync";

export type ExpenseCategory =
  | "consultation"
  | "diagnostics"
  | "procedure"
  | "medicines"
  | "travel"
  | "other";

export interface PlanCheckpoint {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  reminderTime: string; // HH:mm
  estimatedCost: number;
  done: boolean;
}

export interface PlanExpense {
  id: string;
  category: ExpenseCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  note: string;
}

export interface HealthPlan {
  id: string;
  treatmentId: string;
  treatmentName: string;
  hospitalId?: string;
  hospitalName?: string;
  city: City;
  roomType: RoomType;
  budget: number;
  targetDate: string; // YYYY-MM-DD
  checkpoints: PlanCheckpoint[];
  expenses: PlanExpense[];
  createdAt: string;
  updatedAt: string;
}

export interface HealthProfile {
  consentGiven: boolean;
  name: string;
  ageBand: "0-17" | "18-35" | "36-55" | "56+";
  city: City;
  knownConditions: string;
  hasInsurance: boolean;
  updatedAt: string;
}

export interface PendingPlanSelection {
  treatmentId: string;
  hospitalId?: string;
  city?: City;
  roomType?: RoomType;
  estimatedCost?: number;
  savedAt?: string;
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event(SYNC_EVENT));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function getPlans(): HealthPlan[] {
  const list = safeReadJson<HealthPlan[]>(PLANS_STORAGE_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function createPlan(
  input: Omit<HealthPlan, "id" | "createdAt" | "updatedAt">
): HealthPlan {
  const now = new Date().toISOString();
  const created: HealthPlan = {
    ...input,
    id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    updatedAt: now,
  };
  const current = getPlans();
  safeWriteJson(PLANS_STORAGE_KEY, [created, ...current]);
  return created;
}

export function updatePlan(
  planId: string,
  patch: Partial<Omit<HealthPlan, "id" | "createdAt">>
): HealthPlan | null {
  const plans = getPlans();
  let updated: HealthPlan | null = null;
  const next = plans.map((p) => {
    if (p.id !== planId) return p;
    updated = {
      ...p,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return updated;
  });
  safeWriteJson(PLANS_STORAGE_KEY, next);
  return updated;
}

export function deletePlan(planId: string): void {
  const next = getPlans().filter((p) => p.id !== planId);
  safeWriteJson(PLANS_STORAGE_KEY, next);
}

export function addExpense(
  planId: string,
  expense: Omit<PlanExpense, "id">
): HealthPlan | null {
  const plans = getPlans();
  const target = plans.find((p) => p.id === planId);
  if (!target) return null;

  const entry: PlanExpense = {
    ...expense,
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
  };

  return updatePlan(planId, {
    expenses: [entry, ...target.expenses],
  });
}

export function removeExpense(planId: string, expenseId: string): HealthPlan | null {
  const target = getPlans().find((p) => p.id === planId);
  if (!target) return null;
  return updatePlan(planId, {
    expenses: target.expenses.filter((e) => e.id !== expenseId),
  });
}

export function addCheckpoint(
  planId: string,
  checkpoint: Omit<PlanCheckpoint, "id" | "done">
): HealthPlan | null {
  const target = getPlans().find((p) => p.id === planId);
  if (!target) return null;

  const entry: PlanCheckpoint = {
    ...checkpoint,
    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    done: false,
  };

  return updatePlan(planId, {
    checkpoints: [...target.checkpoints, entry],
  });
}

export function removeCheckpoint(
  planId: string,
  checkpointId: string
): HealthPlan | null {
  const target = getPlans().find((p) => p.id === planId);
  if (!target) return null;
  return updatePlan(planId, {
    checkpoints: target.checkpoints.filter((c) => c.id !== checkpointId),
  });
}

export function toggleCheckpoint(
  planId: string,
  checkpointId: string
): HealthPlan | null {
  const target = getPlans().find((p) => p.id === planId);
  if (!target) return null;
  return updatePlan(planId, {
    checkpoints: target.checkpoints.map((c) =>
      c.id === checkpointId ? { ...c, done: !c.done } : c
    ),
  });
}

export function getProfile(): HealthProfile | null {
  return safeReadJson<HealthProfile | null>(PROFILE_STORAGE_KEY, null);
}

export function saveProfile(profile: HealthProfile): void {
  if (!profile.consentGiven) return;
  safeWriteJson(PROFILE_STORAGE_KEY, {
    ...profile,
    updatedAt: new Date().toISOString(),
  });
}

export function getPendingPlan(): PendingPlanSelection | null {
  return safeReadJson<PendingPlanSelection | null>(PENDING_PLAN_KEY, null);
}

export function clearPendingPlan(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_PLAN_KEY);
    window.dispatchEvent(new Event(SYNC_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function clearAllPlanData(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PLANS_STORAGE_KEY);
    window.localStorage.removeItem(PROFILE_STORAGE_KEY);
    window.localStorage.removeItem(PENDING_PLAN_KEY);
    window.dispatchEvent(new Event(SYNC_EVENT));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Generates an RFC 5545 .ics calendar file string for one or more checkpoints.
 */
export function buildIcsCalendar(
  planTitle: string,
  checkpoints: PlanCheckpoint[],
  hospitalName?: string
): string {
  const escapeText = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;");

  const toIcsStamp = (dateStr: string, timeStr: string) => {
    const cleanDate = dateStr.replace(/-/g, "");
    const cleanTime = (timeStr || "09:30").replace(":", "") + "00";
    return `${cleanDate}T${cleanTime}`;
  };

  const events = checkpoints.map((chk) => {
    const dtStart = toIcsStamp(chk.dueDate, chk.reminderTime);
    return [
      "BEGIN:VEVENT",
      `UID:${chk.id}@sehatsaarthi.local`,
      `DTSTART:${dtStart}`,
      "DURATION:PT30M",
      `SUMMARY:${escapeText(`${planTitle}: ${chk.title}`)}`,
      hospitalName ? `LOCATION:${escapeText(hospitalName)}` : "",
      `DESCRIPTION:${escapeText(
        `Estimated cost: INR ${chk.estimatedCost}. Created by SehatSaarthi (device-local).`
      )}`,
      "END:VEVENT",
    ]
      .filter(Boolean)
      .join("\r\n");
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SehatSaarthi//HealthPlan//EN",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}

/**
 * React hook keeping plans, profile, and pending selection synced across components & browser tabs.
 */
export function usePlans() {
  const [plans, setPlans] = useState<HealthPlan[]>([]);
  const [profile, setProfile] = useState<HealthProfile | null>(null);
  const [pendingPlan, setPendingPlan] = useState<PendingPlanSelection | null>(
    null
  );
  const [hydrated, setHydrated] = useState(false);

  const reload = useCallback(() => {
    setPlans(getPlans());
    setProfile(getProfile());
    setPendingPlan(getPendingPlan());
    setHydrated(true);
  }, []);

  useEffect(() => {
    reload();

    const onStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === PLANS_STORAGE_KEY ||
        e.key === PROFILE_STORAGE_KEY ||
        e.key === PENDING_PLAN_KEY
      ) {
        reload();
      }
    };
    const onCustomSync = () => reload();

    window.addEventListener("storage", onStorage);
    window.addEventListener(SYNC_EVENT, onCustomSync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SYNC_EVENT, onCustomSync);
    };
  }, [reload]);

  return {
    plans,
    profile,
    pendingPlan,
    hydrated,
    reload,
    createPlan,
    updatePlan,
    deletePlan,
    addExpense,
    removeExpense,
    addCheckpoint,
    removeCheckpoint,
    toggleCheckpoint,
    saveProfile,
    clearPendingPlan,
    clearAllPlanData,
  };
}
