"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  acquireDeviceLocation,
  checkGeolocationPermissionState,
  clearSessionLocation,
  createEmptyLocationSnapshot,
  isLocationStale,
  readSessionLocation,
  resolveEffectiveLocation,
  writeSessionLocation,
  type LocationStatus,
  type SelectedTown,
  type StoredLocationSnapshot,
} from "./location";
import type { Coordinates } from "./geo";
import type { City } from "./types";

const LOCATION_FIRST_ROUTES = [
  "/hospitals",
  "/doctors",
  "/compare",
  "/report",
  "/emergency",
];

interface LocationContextValue {
  status: LocationStatus;
  source: "gps" | "town" | "default";
  hasExplicitLocation: boolean;
  coords: Coordinates;
  accuracyMeters: number | null;
  cityBucket: City;
  selectedTown: SelectedTown | null;
  errorReason: string | null;
  labelEn: string;
  labelHi: string;
  sheetOpen: boolean;
  openSheet: () => void;
  closeSheet: () => void;
  requestLocation: () => Promise<void>;
  selectTown: (town: SelectedTown) => void;
  dismissPrompt: () => void;
  clearLocation: () => void;
}

const DEFAULT_VALUE: LocationContextValue = {
  status: "unknown",
  source: "default",
  hasExplicitLocation: false,
  coords: { lat: 23.2599, lng: 77.4126 },
  accuracyMeters: null,
  cityBucket: "Bhopal",
  selectedTown: null,
  errorReason: null,
  labelEn: "Bhopal (default)",
  labelHi: "भोपाल (डिफ़ॉल्ट)",
  sheetOpen: false,
  openSheet: () => {},
  closeSheet: () => {},
  requestLocation: async () => {},
  selectTown: () => {},
  dismissPrompt: () => {},
  clearLocation: () => {},
};

const LocationContext = createContext<LocationContextValue>(DEFAULT_VALUE);

export function LocationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [snap, setSnap] = useState<StoredLocationSnapshot>(
    createEmptyLocationSnapshot
  );
  const [hydrated, setHydrated] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Hydrate from sessionStorage only (expires after 30 min) & check Permissions API
  useEffect(() => {
    let active = true;
    const loaded = readSessionLocation();
    setSnap(loaded);
    setHydrated(true);

    checkGeolocationPermissionState().then((permState) => {
      if (!active) return;
      if (permState === "denied" && loaded.status !== "denied") {
        setSnap((prev) => {
          const next: StoredLocationSnapshot = {
            ...prev,
            status: "denied",
            coords: null,
            accuracyMeters: null,
            source: prev.selectedTown ? "town" : "default",
            errorReason: "permission_denied",
          };
          writeSessionLocation(next);
          return next;
        });
      }
    });

    return () => {
      active = false;
    };
  }, []);

  // Expire GPS coordinates automatically at 30-minute boundary
  useEffect(() => {
    if (!hydrated || snap.source !== "gps") return;
    const timer = window.setInterval(() => {
      setSnap((prev) => {
        if (!isLocationStale(prev)) return prev;
        const next: StoredLocationSnapshot = {
          ...prev,
          status: "stale",
          coords: null,
          accuracyMeters: null,
          source: prev.selectedTown ? "town" : "default",
        };
        writeSessionLocation(next);
        return next;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [hydrated, snap.source]);

  // Pre-permission sheet on first visit to location-enabled routes
  useEffect(() => {
    if (!hydrated) return;
    const isTargetRoute = LOCATION_FIRST_ROUTES.some(
      (r) => pathname === r || pathname.startsWith(`${r}/`)
    );
    if (!isTargetRoute) return;
    if (
      snap.status === "unknown" &&
      !snap.promptDismissed &&
      !snap.selectedTown &&
      !snap.coords
    ) {
      setSheetOpen(true);
    }
  }, [hydrated, pathname, snap.status, snap.promptDismissed, snap.selectedTown, snap.coords]);

  const requestLocation = useCallback(async () => {
    // Remember denial: never re-prompt OS if already known denied
    const perm = await checkGeolocationPermissionState();
    if (perm === "denied" || snap.status === "denied") {
      setSnap((prev) => {
        const next: StoredLocationSnapshot = {
          ...prev,
          status: "denied",
          coords: null,
          accuracyMeters: null,
          source: prev.selectedTown ? "town" : "default",
          errorReason: "permission_denied",
        };
        writeSessionLocation(next);
        return next;
      });
      setSheetOpen(true);
      return;
    }

    setSnap((prev) => ({
      ...prev,
      status: "prompting",
      errorReason: null,
    }));

    const outcome = await acquireDeviceLocation({ timeoutMs: 10_000 });
    if (outcome.status === "granted" && outcome.coords) {
      setSnap((prev) => {
        const next: StoredLocationSnapshot = {
          ...prev,
          status: "granted",
          source: "gps",
          coords: outcome.coords,
          accuracyMeters: outcome.accuracyMeters,
          updatedAt: outcome.updatedAt,
          promptDismissed: true,
          errorReason: null,
        };
        writeSessionLocation(next);
        return next;
      });
      setSheetOpen(false);

      // Background refinement if coarse initial fix (> 500 m)
      if (
        typeof navigator !== "undefined" &&
        navigator.geolocation &&
        (outcome.accuracyMeters ?? 9999) > 500
      ) {
        navigator.geolocation.getCurrentPosition(
          (hiPos) => {
            setSnap((prev) => {
              if (prev.status !== "granted") return prev;
              const refined: StoredLocationSnapshot = {
                ...prev,
                coords: {
                  lat: hiPos.coords.latitude,
                  lng: hiPos.coords.longitude,
                },
                accuracyMeters:
                  typeof hiPos.coords.accuracy === "number"
                    ? Math.round(hiPos.coords.accuracy)
                    : prev.accuracyMeters,
                updatedAt: Date.now(),
              };
              writeSessionLocation(refined);
              return refined;
            });
          },
          () => {},
          { enableHighAccuracy: true, timeout: 8_000, maximumAge: 0 }
        );
      }
      return;
    }

    setSnap((prev) => {
      const next: StoredLocationSnapshot = {
        ...prev,
        status: outcome.status,
        coords: null,
        accuracyMeters: null,
        source: prev.selectedTown ? "town" : "default",
        errorReason: outcome.errorReason,
      };
      writeSessionLocation(next);
      return next;
    });
  }, [snap.status]);

  const selectTown = useCallback((town: SelectedTown) => {
    setSnap((prev) => {
      const next: StoredLocationSnapshot = {
        ...prev,
        status: prev.status === "denied" ? "denied" : "unknown",
        source: "town",
        coords: null,
        accuracyMeters: null,
        selectedTown: town,
        promptDismissed: true,
        errorReason: null,
      };
      writeSessionLocation(next);
      return next;
    });
    setSheetOpen(false);
  }, []);

  const dismissPrompt = useCallback(() => {
    setSnap((prev) => {
      const next: StoredLocationSnapshot = {
        ...prev,
        promptDismissed: true,
      };
      writeSessionLocation(next);
      return next;
    });
    setSheetOpen(false);
  }, []);

  const clearLocation = useCallback(() => {
    clearSessionLocation();
    setSnap(createEmptyLocationSnapshot());
  }, []);

  const resolved = useMemo(() => resolveEffectiveLocation(snap), [snap]);

  const value = useMemo<LocationContextValue>(
    () => ({
      status: snap.status,
      source: snap.source,
      hasExplicitLocation: resolved.hasExplicitLocation,
      coords: resolved.coords,
      accuracyMeters: snap.accuracyMeters,
      cityBucket: resolved.cityBucket,
      selectedTown: snap.selectedTown,
      errorReason: snap.errorReason,
      labelEn: resolved.labelEn,
      labelHi: resolved.labelHi,
      sheetOpen,
      openSheet: () => setSheetOpen(true),
      closeSheet: () => setSheetOpen(false),
      requestLocation,
      selectTown,
      dismissPrompt,
      clearLocation,
    }),
    [
      snap,
      resolved,
      sheetOpen,
      requestLocation,
      selectTown,
      dismissPrompt,
      clearLocation,
    ]
  );

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation(): LocationContextValue {
  return useContext(LocationContext);
}
