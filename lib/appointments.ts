/**
 * Client-side & shared Appointment store + pure date/migration helpers.
 *
 * - Versioned localStorage key: "sehat_v1_appointments" (try/catch safe)
 * - Cross-tab synchronization via window 'storage' and custom event
 * - One-time migration from legacy "sehat_v1_plans" -> appointments, deleting
 *   legacy keys ("sehat_v1_plans", "sehat_v1_profile", "sehat_pending_plan")
 * - Pure calendar-date `computeDaysLeft` (safe across DST, month & year boundaries)
 * - RFC 5545 .ics calendar export helper
 */

"use client";

import { useCallback, useEffect, useState } from "react";

export const APPOINTMENTS_STORAGE_KEY = "sehat_v1_appointments";
export const LEGACY_PLANS_KEY = "sehat_v1_plans";
export const LEGACY_PROFILE_KEY = "sehat_v1_profile";
export const LEGACY_PENDING_PLAN_KEY = "sehat_pending_plan";
export const ASSISTANT_MEMORY_KEY = "sehat_v1_assistant_memory";
export const COMPARE_STORAGE_KEY = "sehat_v1_compare";

const APPOINTMENTS_EVENT = "sehat-appointments-updated";

export type AppointmentStatus = "planned" | "requested" | "confirmed" | "cancelled";

export interface AppointmentItem {
  id: string;
  treatmentId: string;
  treatmentName?: string;
  hospitalId: string | null;
  hospitalName: string;
  city: string;
  department?: string;
  doctorName?: string;
  budget: number;
  estimateLow?: number;
  estimateHigh?: number;
  /** YYYY-MM-DD, or "" when saved without a specific date */
  appointmentDate: string;
  /** Optional HH:MM */
  time?: string;
  note?: string;
  status: AppointmentStatus;
  createdAt: string;
}

export interface DaysLeftResult {
  daysLeft: number;
  isPast: boolean;
  isToday: boolean;
  isTomorrow: boolean;
  labelEn: string;
  labelHi: string;
}

/**
 * Format local Date -> YYYY-MM-DD cleanly.
 */
export function toIsoDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Parse YYYY-MM-DD into UTC epoch day number so DST hours never shift calendar math.
 */
function parseUtcDayNumber(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / 86_400_000);
}

/**
 * Compute pure calendar days remaining between `now` (default today) and `appointmentDate`.
 * Handles today, tomorrow, multi-month, year-end, and past dates cleanly.
 */
export function computeDaysLeft(
  appointmentDate: string,
  now: Date = new Date()
): DaysLeftResult | null {
  const targetDay = parseUtcDayNumber(appointmentDate);
  if (targetDay === null) return null;
  const todayDay = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000
  );
  const diff = targetDay - todayDay;
  if (diff === 0) {
    return {
      daysLeft: 0,
      isPast: false,
      isToday: true,
      isTomorrow: false,
      labelEn: "Today",
      labelHi: "आज",
    };
  }
  if (diff === 1) {
    return {
      daysLeft: 1,
      isPast: false,
      isToday: false,
      isTomorrow: true,
      labelEn: "Tomorrow",
      labelHi: "कल",
    };
  }
  if (diff > 1) {
    return {
      daysLeft: diff,
      isPast: false,
      isToday: false,
      isTomorrow: false,
      labelEn: `${diff} days left`,
      labelHi: `${diff} दिन शेष`,
    };
  }
  const ago = Math.abs(diff);
  return {
    daysLeft: diff,
    isPast: true,
    isToday: false,
    isTomorrow: false,
    labelEn: ago === 1 ? "Yesterday" : `${ago} days ago`,
    labelHi: ago === 1 ? "कल बीत चुका" : `${ago} दिन पहले`,
  };
}

/**
 * Format YYYY-MM-DD with weekday e.g. "Mon, 28 Dec 2026".
 */
export function formatAppointmentDateWithWeekday(
  isoDate: string,
  lang: "en" | "hi" = "en"
): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return lang === "hi" ? "बिना तिथि के सहेजा गया" : "Saved without date";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

interface LegacyPlanShape {
  id?: string;
  treatmentId?: string;
  treatmentName?: string;
  hospitalId?: string | null;
  hospitalName?: string;
  city?: string;
  budget?: number;
  estimatedLow?: number;
  estimatedHigh?: number;
  targetDate?: string;
  notes?: string;
  createdAt?: string;
}

/**
 * One-time migration: reads any existing "sehat_v1_plans" entries with targetDate,
 * converts them to AppointmentItem[], merges into "sehat_v1_appointments", and
 * deletes "sehat_v1_plans", "sehat_v1_profile", and "sehat_pending_plan".
 */
export function migrateLegacyPlansStorage(storage: Storage): AppointmentItem[] {
  const currentRaw = storage.getItem(APPOINTMENTS_STORAGE_KEY);
  let existing: AppointmentItem[] = [];
  if (currentRaw) {
    try {
      const parsed = JSON.parse(currentRaw);
      if (Array.isArray(parsed)) existing = parsed;
    } catch {
      existing = [];
    }
  }

  const legacyRaw = storage.getItem(LEGACY_PLANS_KEY);
  let migratedCount = 0;

  if (legacyRaw) {
    try {
      const parsedPlans = JSON.parse(legacyRaw);
      if (Array.isArray(parsedPlans)) {
        const seenIds = new Set(existing.map((a) => a.id));
        for (const p of parsedPlans as LegacyPlanShape[]) {
          const targetDate = String(p?.targetDate ?? "").trim();
          if (!targetDate) continue;
          const id = p.id ? `migrated-${p.id}` : `migrated-${Math.random().toString(36).slice(2, 10)}`;
          if (seenIds.has(id)) continue;
          seenIds.add(id);
          existing.push({
            id,
            treatmentId: String(p.treatmentId ?? "trt-01"),
            treatmentName: p.treatmentName,
            hospitalId: p.hospitalId ?? null,
            hospitalName: p.hospitalName || "Selected Hospital",
            city: p.city || "Bhopal",
            budget: Number(p.budget) || 0,
            estimateLow: typeof p.estimatedLow === "number" ? p.estimatedLow : undefined,
            estimateHigh: typeof p.estimatedHigh === "number" ? p.estimatedHigh : undefined,
            appointmentDate: targetDate,
            note: p.notes || undefined,
            status: "planned",
            createdAt: p.createdAt || new Date().toISOString(),
          });
          migratedCount += 1;
        }
      }
    } catch {
      // Ignore malformed legacy JSON
    }
  }

  if (migratedCount > 0) {
    try {
      storage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(existing));
    } catch {
      // Ignore quota errors
    }
  }

  // Always clean up legacy /plan localStorage keys
  try {
    storage.removeItem(LEGACY_PLANS_KEY);
    storage.removeItem(LEGACY_PROFILE_KEY);
    storage.removeItem(LEGACY_PENDING_PLAN_KEY);
  } catch {
    // Ignore storage removal errors
  }

  return existing;
}

export function sortAppointmentsNearestFirst(items: AppointmentItem[]): AppointmentItem[] {
  return [...items].sort((a, b) => {
    if (!a.appointmentDate && !b.appointmentDate) {
      return a.createdAt < b.createdAt ? 1 : -1;
    }
    if (!a.appointmentDate) return 1;
    if (!b.appointmentDate) return -1;
    if (a.appointmentDate === b.appointmentDate) {
      return (a.time ?? "").localeCompare(b.time ?? "");
    }
    return a.appointmentDate.localeCompare(b.appointmentDate);
  });
}

export function getAppointments(storage?: Storage): AppointmentItem[] {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return [];
  try {
    const items = migrateLegacyPlansStorage(store);
    return sortAppointmentsNearestFirst(items);
  } catch {
    return [];
  }
}

export function saveAppointmentsList(items: AppointmentItem[], storage?: Storage): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return;
  try {
    const sorted = sortAppointmentsNearestFirst(items);
    store.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(sorted));
    if (typeof window !== "undefined" && !storage) {
      window.dispatchEvent(new Event(APPOINTMENTS_EVENT));
    }
  } catch {
    // Ignore storage errors
  }
}

export function createAppointmentLocal(
  input: Omit<AppointmentItem, "id" | "createdAt">,
  storage?: Storage
): AppointmentItem {
  const current = getAppointments(storage);
  const item: AppointmentItem = {
    ...input,
    id: `appt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  saveAppointmentsList([item, ...current], storage);
  return item;
}

export function updateAppointmentLocal(
  id: string,
  patch: Partial<AppointmentItem>,
  storage?: Storage
): AppointmentItem[] {
  const current = getAppointments(storage);
  const next = current.map((a) => (a.id === id ? { ...a, ...patch } : a));
  saveAppointmentsList(next, storage);
  return sortAppointmentsNearestFirst(next);
}

export function deleteAppointmentLocal(id: string, storage?: Storage): AppointmentItem[] {
  const next = getAppointments(storage).filter((a) => a.id !== id);
  saveAppointmentsList(next, storage);
  return next;
}

export function clearAllLocalUserData(storage?: Storage): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.removeItem(APPOINTMENTS_STORAGE_KEY);
    store.removeItem(LEGACY_PLANS_KEY);
    store.removeItem(LEGACY_PROFILE_KEY);
    store.removeItem(LEGACY_PENDING_PLAN_KEY);
    store.removeItem(ASSISTANT_MEMORY_KEY);
    store.removeItem(COMPARE_STORAGE_KEY);
    store.removeItem("sehat_v1_situation");
    if (typeof window !== "undefined" && !storage) {
      window.dispatchEvent(new Event(APPOINTMENTS_EVENT));
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Generate an RFC 5545 .ics calendar file string for an appointment reminder.
 */
export function buildIcsContent(item: AppointmentItem): string {
  const cleanDate = item.appointmentDate.replace(/-/g, "");
  const hasTime = Boolean(item.time && /^\d{2}:\d{2}$/.test(item.time));
  const cleanTime = hasTime ? `${item.time!.replace(":", "")}00` : "093000";
  const dtStart = cleanDate ? `${cleanDate}T${cleanTime}` : toIsoDateString().replace(/-/g, "") + "T093000";
  const summary = `SehatSaarthi: ${item.treatmentName || item.treatmentId} @ ${item.hospitalName}`;
  const desc = [
    `Hospital: ${item.hospitalName} (${item.city})`,
    `Planned budget: INR ${item.budget.toLocaleString("en-IN")}`,
    item.doctorName ? `Doctor / Dept: ${item.doctorName}` : "",
    item.note ? `Notes: ${item.note}` : "",
    "Reminder only — confirm booking directly with the hospital.",
  ]
    .filter(Boolean)
    .join("\\n");

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SehatSaarthi//Appointments//EN",
    "BEGIN:VEVENT",
    `UID:${item.id}@sehatsaarthi`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART:${dtStart}`,
    `SUMMARY:${summary.replace(/\r?\n/g, " ")}`,
    `LOCATION:${item.hospitalName}, ${item.city}`,
    `DESCRIPTION:${desc}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/**
 * Split appointments into Upcoming and Past tabs deterministically.
 */
export function partitionAppointments(
  items: AppointmentItem[],
  now: Date = new Date()
): { upcoming: AppointmentItem[]; past: AppointmentItem[] } {
  const upcoming: AppointmentItem[] = [];
  const past: AppointmentItem[] = [];

  for (const item of items) {
    if (item.status === "cancelled") {
      past.push(item);
      continue;
    }
    if (!item.appointmentDate) {
      upcoming.push(item);
      continue;
    }
    const dl = computeDaysLeft(item.appointmentDate, now);
    if (dl && dl.isPast) {
      past.push(item);
    } else {
      upcoming.push(item);
    }
  }

  return {
    upcoming: sortAppointmentsNearestFirst(upcoming),
    past: sortAppointmentsNearestFirst(past),
  };
}

/**
 * React hook synced across browser tabs + optional signed-in DB sync.
 */
export function useAppointments() {
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reloadLocal = useCallback(() => {
    setAppointments(getAppointments());
    setLoaded(true);
  }, []);

  useEffect(() => {
    reloadLocal();
    const onStorage = (e: StorageEvent) => {
      if (e.key === APPOINTMENTS_STORAGE_KEY || e.key === null) {
        reloadLocal();
      }
    };
    const onCustom = () => reloadLocal();
    window.addEventListener("storage", onStorage);
    window.addEventListener(APPOINTMENTS_EVENT, onCustom);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(APPOINTMENTS_EVENT, onCustom);
    };
  }, [reloadLocal]);

  const addAppointment = useCallback(
    async (
      input: Omit<AppointmentItem, "id" | "createdAt" | "status"> & {
        status?: AppointmentStatus;
      }
    ) => {
      let resolvedStatus: AppointmentStatus = input.status ?? "planned";
      let serverId: string | undefined;

      // Best-effort sync to server DB if signed in (and triggers hospital inbox request if portal-enabled)
      try {
        const res = await fetch("/api/appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "patient_appointment",
            ...input,
          }),
        });
        if (res.ok) {
          const body = (await res.json()) as {
            id?: string;
            status?: AppointmentStatus;
          };
          if (body.id) serverId = body.id;
          if (body.status) resolvedStatus = body.status;
        }
      } catch {
        // Offline / guest: remain purely local
      }

      const item = createAppointmentLocal({
        ...input,
        status: resolvedStatus,
      });
      if (serverId) {
        updateAppointmentLocal(item.id, { id: serverId });
        item.id = serverId;
      }
      reloadLocal();
      return item;
    },
    [reloadLocal]
  );

  const updateAppointment = useCallback(
    async (id: string, patch: Partial<AppointmentItem>) => {
      updateAppointmentLocal(id, patch);
      reloadLocal();
      try {
        await fetch("/api/appointments", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, ...patch }),
        });
      } catch {
        // Ignore offline
      }
    },
    [reloadLocal]
  );

  const deleteAppointment = useCallback(
    async (id: string) => {
      deleteAppointmentLocal(id);
      reloadLocal();
      try {
        await fetch(`/api/appointments?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
      } catch {
        // Ignore offline
      }
    },
    [reloadLocal]
  );

  const clearAll = useCallback(async () => {
    clearAllLocalUserData();
    reloadLocal();
    try {
      await fetch("/api/appointments?all=1", { method: "DELETE" });
    } catch {
      // Ignore offline
    }
  }, [reloadLocal]);

  return {
    appointments,
    loaded,
    addAppointment,
    updateAppointment,
    deleteAppointment,
    clearAll,
    reloadLocal,
  };
}
