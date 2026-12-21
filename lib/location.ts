import { CITY_CENTERS, getNearestCity, type Coordinates } from "./geo";
import type { City } from "./types";

export type LocationStatus =
  | "unknown"
  | "prompting"
  | "granted"
  | "denied"
  | "unavailable"
  | "stale";

export type LocationSource = "gps" | "town" | "default";

export interface SelectedTown {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tierLabel?: string;
  district?: string;
}

export interface StoredLocationSnapshot {
  status: LocationStatus;
  source: LocationSource;
  coords: Coordinates | null;
  accuracyMeters: number | null;
  updatedAt: number | null;
  selectedTown: SelectedTown | null;
  promptDismissed: boolean;
  errorReason: string | null;
}

export const LOCATION_SESSION_KEY = "sehat_v1_location_session";
export const LOCATION_TTL_MS = 30 * 60 * 1000; // 30 minutes strict expiry

export interface GeolocationPositionLike {
  coords: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
  };
  timestamp?: number;
}

export interface GeolocationErrorLike {
  code: number; // 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT
  message?: string;
}

export interface GeolocationApiLike {
  getCurrentPosition: (
    success: (pos: GeolocationPositionLike) => void,
    error?: (err: GeolocationErrorLike) => void,
    options?: PositionOptions
  ) => void;
}

export interface PermissionsApiLike {
  query: (descriptor: { name: "geolocation" }) => Promise<{
    state: "granted" | "denied" | "prompt";
  }>;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export function createEmptyLocationSnapshot(): StoredLocationSnapshot {
  return {
    status: "unknown",
    source: "default",
    coords: null,
    accuracyMeters: null,
    updatedAt: null,
    selectedTown: null,
    promptDismissed: false,
    errorReason: null,
  };
}

/**
 * Checks whether stored GPS coordinates have exceeded the 30-minute session TTL.
 */
export function isLocationStale(
  snapshot: StoredLocationSnapshot,
  now: number = Date.now()
): boolean {
  if (snapshot.source !== "gps" || !snapshot.coords || !snapshot.updatedAt) {
    return false;
  }
  return now - snapshot.updatedAt > LOCATION_TTL_MS;
}

/**
 * Reads location state strictly from sessionStorage (never localStorage or DB),
 * expiring GPS fixes automatically after 30 minutes into "stale" status.
 */
export function readSessionLocation(
  storage?: StorageLike | null,
  now: number = Date.now()
): StoredLocationSnapshot {
  const s =
    storage ??
    (typeof window !== "undefined" ? window.sessionStorage : null);
  if (!s) return createEmptyLocationSnapshot();

  try {
    const raw = s.getItem(LOCATION_SESSION_KEY);
    if (!raw) return createEmptyLocationSnapshot();
    const parsed = JSON.parse(raw) as Partial<StoredLocationSnapshot>;
    const snap: StoredLocationSnapshot = {
      status: parsed.status ?? "unknown",
      source: parsed.source ?? "default",
      coords:
        parsed.coords &&
        typeof parsed.coords.lat === "number" &&
        typeof parsed.coords.lng === "number"
          ? parsed.coords
          : null,
      accuracyMeters:
        typeof parsed.accuracyMeters === "number" ? parsed.accuracyMeters : null,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : null,
      selectedTown: parsed.selectedTown ?? null,
      promptDismissed: Boolean(parsed.promptDismissed),
      errorReason: parsed.errorReason ?? null,
    };

    if (isLocationStale(snap, now)) {
      return {
        ...snap,
        status: "stale",
        coords: null,
        accuracyMeters: null,
        source: snap.selectedTown ? "town" : "default",
      };
    }

    return snap;
  } catch {
    return createEmptyLocationSnapshot();
  }
}

export function writeSessionLocation(
  snapshot: StoredLocationSnapshot,
  storage?: StorageLike | null
): void {
  const s =
    storage ??
    (typeof window !== "undefined" ? window.sessionStorage : null);
  if (!s) return;
  try {
    s.setItem(LOCATION_SESSION_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore private-mode storage quota errors gracefully
  }
}

export function clearSessionLocation(storage?: StorageLike | null): void {
  const s =
    storage ??
    (typeof window !== "undefined" ? window.sessionStorage : null);
  if (!s) return;
  try {
    s.removeItem(LOCATION_SESSION_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Checks whether browser context allows Geolocation API securely.
 */
export function isGeolocationContextAllowed(env?: {
  isSecureContext?: boolean;
  hostname?: string;
}): boolean {
  if (env) {
    if (env.isSecureContext === true) return true;
    const host = env.hostname ?? "";
    if (host === "localhost" || host === "127.0.0.1") return true;
    return false;
  }
  if (typeof window === "undefined") return false;
  if (window.isSecureContext) return true;
  return (
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
  );
}

/**
 * Queries Permissions API safely without throwing on browsers lacking 'geolocation' query support.
 */
export async function checkGeolocationPermissionState(
  permissions?: PermissionsApiLike | null
): Promise<"granted" | "denied" | "prompt" | "unsupported"> {
  const api =
    permissions ??
    (typeof navigator !== "undefined"
      ? (navigator.permissions as unknown as PermissionsApiLike | undefined)
      : undefined);
  if (!api?.query) return "unsupported";
  try {
    const res = await api.query({ name: "geolocation" });
    return res.state;
  } catch {
    return "unsupported";
  }
}

export interface RequestLocationDeps {
  geolocation?: GeolocationApiLike | null;
  permissions?: PermissionsApiLike | null;
  isSecure?: boolean;
  hostname?: string;
  now?: () => number;
  timeoutMs?: number;
}

export interface RequestLocationOutcome {
  status: "granted" | "denied" | "unavailable";
  coords: Coordinates | null;
  accuracyMeters: number | null;
  updatedAt: number | null;
  errorReason: string | null;
}

/**
 * Pure, mockable browser geolocation requester:
 * 1. Verifies secure context & navigator.geolocation presence.
 * 2. Checks Permissions API so already-denied users are NEVER re-prompted.
 * 3. Uses fast low-accuracy request first with 10s timeout.
 */
export async function acquireDeviceLocation(
  deps: RequestLocationDeps = {}
): Promise<RequestLocationOutcome> {
  const secure = isGeolocationContextAllowed(
    deps.isSecure !== undefined || deps.hostname !== undefined
      ? { isSecureContext: deps.isSecure, hostname: deps.hostname }
      : undefined
  );
  if (!secure) {
    return {
      status: "unavailable",
      coords: null,
      accuracyMeters: null,
      updatedAt: null,
      errorReason: "insecure_context",
    };
  }

  const geo =
    deps.geolocation !== undefined
      ? deps.geolocation
      : typeof navigator !== "undefined"
      ? (navigator.geolocation as GeolocationApiLike | undefined)
      : undefined;

  if (!geo) {
    return {
      status: "unavailable",
      coords: null,
      accuracyMeters: null,
      updatedAt: null,
      errorReason: "geolocation_unsupported",
    };
  }

  const permState = await checkGeolocationPermissionState(deps.permissions);
  if (permState === "denied") {
    return {
      status: "denied",
      coords: null,
      accuracyMeters: null,
      updatedAt: null,
      errorReason: "permission_denied",
    };
  }

  const timeoutMs = deps.timeoutMs ?? 10_000;
  const nowFn = deps.now ?? (() => Date.now());

  return new Promise<RequestLocationOutcome>((resolve) => {
    try {
      geo.getCurrentPosition(
        (pos) => {
          resolve({
            status: "granted",
            coords: {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            },
            accuracyMeters:
              typeof pos.coords.accuracy === "number"
                ? Math.round(pos.coords.accuracy)
                : null,
            updatedAt: nowFn(),
            errorReason: null,
          });
        },
        (err) => {
          if (err.code === 1) {
            resolve({
              status: "denied",
              coords: null,
              accuracyMeters: null,
              updatedAt: null,
              errorReason: "permission_denied",
            });
          } else if (err.code === 3) {
            resolve({
              status: "unavailable",
              coords: null,
              accuracyMeters: null,
              updatedAt: null,
              errorReason: "timeout",
            });
          } else {
            resolve({
              status: "unavailable",
              coords: null,
              accuracyMeters: null,
              updatedAt: null,
              errorReason: "position_unavailable",
            });
          }
        },
        {
          enableHighAccuracy: false,
          timeout: timeoutMs,
          maximumAge: 60_000,
        }
      );
    } catch {
      resolve({
        status: "unavailable",
        coords: null,
        accuracyMeters: null,
        updatedAt: null,
        errorReason: "position_unavailable",
      });
    }
  });
}

/**
 * Resolves effective coordinates & display metadata for UI pages.
 */
export function resolveEffectiveLocation(snap: StoredLocationSnapshot): {
  hasExplicitLocation: boolean;
  coords: Coordinates;
  cityBucket: City;
  labelEn: string;
  labelHi: string;
} {
  if (snap.status === "granted" && snap.coords) {
    const accLabel =
      snap.accuracyMeters && snap.accuracyMeters > 0
        ? snap.accuracyMeters >= 1000
          ? ` (±${(snap.accuracyMeters / 1000).toFixed(1)} km)`
          : ` (±${snap.accuracyMeters} m)`
        : "";
    return {
      hasExplicitLocation: true,
      coords: snap.coords,
      cityBucket: getNearestCity(snap.coords),
      labelEn: `Using your location${accLabel}`,
      labelHi: `आपकी लोकेशन सक्रिय${accLabel}`,
    };
  }
  if (snap.selectedTown) {
    const tc: Coordinates = {
      lat: snap.selectedTown.lat,
      lng: snap.selectedTown.lng,
    };
    return {
      hasExplicitLocation: true,
      coords: tc,
      cityBucket: getNearestCity(tc),
      labelEn: `Near ${snap.selectedTown.name}`,
      labelHi: `${snap.selectedTown.name} के पास`,
    };
  }
  return {
    hasExplicitLocation: false,
    coords: CITY_CENTERS.Bhopal,
    cityBucket: "Bhopal",
    labelEn: "Bhopal (default)",
    labelHi: "भोपाल (डिफ़ॉल्ट)",
  };
}
