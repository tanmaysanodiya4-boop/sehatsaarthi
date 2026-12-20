"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { Hospital, HospitalType } from "@/lib/types";
import type { Coordinates } from "@/lib/geo";

if (typeof window !== "undefined") {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "",
    iconUrl: "",
    shadowUrl: "",
  });
}

export interface MapHospitalItem extends Hospital {
  distanceKm: number;
  estimatedCost?: number;
}

interface HospitalMapProps {
  hospitals: MapHospitalItem[];
  center: Coordinates;
  selectedId: string | null;
  panTrigger: number;
  emergencyMode: boolean;
  userHasGps: boolean;
  onSelectHospital: (id: string) => void;
  labels: {
    youLabel: string;
    kmAway: string;
    estCost: string;
    call: string;
    directions: string;
    types: Record<HospitalType, string>;
  };
}

const PIN_COLORS: Record<HospitalType | "emergency", string> = {
  private: "#0F766E",
  government: "#2563EB",
  trust: "#EA580C",
  emergency: "#DC2626",
};

function createPinIcon(
  type: HospitalType,
  emergencyMode: boolean,
  isSelected: boolean
): L.DivIcon {
  const color = emergencyMode ? PIN_COLORS.emergency : PIN_COLORS[type];
  const scale = isSelected ? 1.22 : 1;
  const ring = isSelected
    ? `<circle cx="16" cy="14" r="13" fill="none" stroke="${color}" stroke-width="2.5" opacity="0.45" />`
    : "";

  return L.divIcon({
    className: "sehat-custom-pin",
    html: `
      <div style="transform: scale(${scale}); transform-origin: bottom center; transition: transform 150ms ease;">
        <svg width="32" height="40" viewBox="0 0 32 40" xmlns="http://www.w3.org/2000/svg">
          ${ring}
          <path d="M16 2C9.373 2 4 7.373 4 14c0 8.6 12 22 12 22s12-13.4 12-22c0-6.627-5.373-12-12-12z"
                fill="${color}" stroke="#ffffff" stroke-width="2.2" />
          <circle cx="16" cy="14" r="4.5" fill="#ffffff" />
        </svg>
      </div>
    `,
    iconSize: [32, 40],
    iconAnchor: [16, 38],
    popupAnchor: [0, -34],
  });
}

function createClusterIcon(count: number, emergencyMode: boolean): L.DivIcon {
  const bg = emergencyMode ? "#DC2626" : "#0F766E";
  return L.divIcon({
    className: "sehat-cluster-pin",
    html: `
      <div style="width:36px;height:36px;border-radius:9999px;background:${bg};color:#fff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.28);">
        ${count}
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

const USER_LOCATION_ICON = L.divIcon({
  className: "sehat-user-dot",
  html: `
    <div style="position:relative;width:20px;height:20px;display:flex;align-items:center;justify-content:center;">
      <span style="position:absolute;width:20px;height:20px;border-radius:9999px;background:rgba(15,118,110,0.28);"></span>
      <span style="width:11px;height:11px;border-radius:9999px;background:#0F766E;border:2.5px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.3);"></span>
    </div>
  `,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

function formatInr(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

function MapSyncController({
  center,
  selectedHospital,
  panTrigger,
  markerRefs,
  onZoomChange,
}: {
  center: Coordinates;
  selectedHospital: MapHospitalItem | undefined;
  panTrigger: number;
  markerRefs: React.MutableRefObject<Record<string, L.Marker | null>>;
  onZoomChange: (zoom: number) => void;
}) {
  const map = useMap();
  const prevCenterRef = useRef<string>("");

  useMapEvents({
    zoomend: () => {
      onZoomChange(map.getZoom());
    },
  });

  useEffect(() => {
    const key = `${center.lat.toFixed(4)},${center.lng.toFixed(4)}`;
    if (prevCenterRef.current !== key) {
      prevCenterRef.current = key;
      map.flyTo([center.lat, center.lng], 12, { duration: 0.6 });
    }
  }, [center, map]);

  useEffect(() => {
    if (!selectedHospital || panTrigger === 0) return;
    map.flyTo(
      [selectedHospital.lat, selectedHospital.lng],
      Math.max(map.getZoom(), 14),
      { duration: 0.55 }
    );
    const marker = markerRefs.current[selectedHospital.id];
    if (marker) {
      setTimeout(() => {
        marker.openPopup();
      }, 220);
    }
  }, [selectedHospital, panTrigger, map, markerRefs]);

  return null;
}

export default function HospitalMap({
  hospitals,
  center,
  selectedId,
  panTrigger,
  emergencyMode,
  userHasGps,
  onSelectHospital,
  labels,
}: HospitalMapProps) {
  const markerRefs = useRef<Record<string, L.Marker | null>>({});
  const [zoom, setZoom] = useState(12);
  const selectedHospital = hospitals.find((h) => h.id === selectedId);

  // Spatial grid clustering when rendering large datasets so Leaflet stays fast
  const clustered = useMemo(() => {
    const capped = hospitals.slice(0, 600);
    if (capped.length <= 45 || zoom >= 14) {
      return {
        clusters: [] as Array<{ key: string; lat: number; lng: number; count: number; items: MapHospitalItem[] }>,
        singles: capped,
      };
    }

    const cellDeg = zoom <= 8 ? 0.4 : zoom <= 10 ? 0.14 : zoom <= 12 ? 0.045 : 0.015;
    const buckets = new Map<string, MapHospitalItem[]>();
    for (const h of capped) {
      if (h.id === selectedId) continue; // Keep selected pin always unclustered
      const gx = Math.floor(h.lat / cellDeg);
      const gy = Math.floor(h.lng / cellDeg);
      const k = `${gx}:${gy}`;
      const arr = buckets.get(k) ?? [];
      arr.push(h);
      buckets.set(k, arr);
    }

    const clusters: Array<{ key: string; lat: number; lng: number; count: number; items: MapHospitalItem[] }> = [];
    const singles: MapHospitalItem[] = [];
    if (selectedHospital) singles.push(selectedHospital);

    for (const [key, items] of buckets.entries()) {
      if (items.length === 1) {
        singles.push(items[0]);
      } else {
        const lat = items.reduce((s, x) => s + x.lat, 0) / items.length;
        const lng = items.reduce((s, x) => s + x.lng, 0) / items.length;
        clusters.push({ key, lat, lng, count: items.length, items });
      }
    }

    return { clusters, singles };
  }, [hospitals, zoom, selectedId, selectedHospital]);

  return (
    <div className="relative h-[340px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm sm:h-[420px] lg:h-[600px]">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={12}
        scrollWheelZoom={true}
        className="h-full w-full z-10"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapSyncController
          center={center}
          selectedHospital={selectedHospital}
          panTrigger={panTrigger}
          markerRefs={markerRefs}
          onZoomChange={setZoom}
        />

        {/* User / City Centre Reference Pin */}
        <Marker position={[center.lat, center.lng]} icon={USER_LOCATION_ICON}>
          <Popup>
            <div className="text-xs font-semibold text-slate-800">
              {userHasGps ? "GPS " : ""}
              {labels.youLabel}
            </div>
          </Popup>
        </Marker>

        {/* Clustered Markers */}
        {clustered.clusters.map((cl) => (
          <ClusterMarker
            key={cl.key}
            cluster={cl}
            emergencyMode={emergencyMode}
            onPickFirst={() => onSelectHospital(cl.items[0].id)}
          />
        ))}

        {/* Individual Hospital Pins */}
        {clustered.singles.map((hospital) => {
          const isSelected = hospital.id === selectedId;
          return (
            <Marker
              key={hospital.id}
              position={[hospital.lat, hospital.lng]}
              icon={createPinIcon(hospital.type, emergencyMode, isSelected)}
              ref={(ref) => {
                markerRefs.current[hospital.id] = ref;
              }}
              eventHandlers={{
                click: () => onSelectHospital(hospital.id),
              }}
            >
              <Popup>
                <div className="min-w-[190px] space-y-1.5 text-xs">
                  <div className="font-bold text-slate-900">{hospital.name}</div>
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>{labels.types[hospital.type]}</span>
                    <span className="font-semibold text-[#0F766E]">
                      {hospital.distanceKm} {labels.kmAway}
                    </span>
                  </div>
                  {hospital.qualityIndex !== undefined && (
                    <div className="text-[11px] font-semibold text-emerald-700">
                      Quality Index: {hospital.qualityIndex}/100 (Modeled)
                    </div>
                  )}
                  {hospital.estimatedCost !== undefined && (
                    <div className="rounded-lg bg-teal-50 px-2 py-1 font-semibold text-[#0F766E]">
                      {labels.estCost}: {formatInr(hospital.estimatedCost)}
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <a
                      href={`tel:${hospital.phone}`}
                      className="flex-1 rounded-lg bg-[#0F766E] px-2 py-1.5 text-center font-semibold text-white"
                    >
                      {labels.call}
                    </a>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${hospital.lat},${hospital.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center font-semibold text-slate-800"
                    >
                      {labels.directions}
                    </a>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Pin Legend Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-wrap gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-sm ring-1 ring-slate-200">
        {emergencyMode ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            Emergency 24x7
          </span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
              {labels.types.private}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
              {labels.types.government}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
              {labels.types.trust}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function ClusterMarker({
  cluster,
  emergencyMode,
  onPickFirst,
}: {
  cluster: { lat: number; lng: number; count: number; items: MapHospitalItem[] };
  emergencyMode: boolean;
  onPickFirst: () => void;
}) {
  const map = useMap();
  return (
    <Marker
      position={[cluster.lat, cluster.lng]}
      icon={createClusterIcon(cluster.count, emergencyMode)}
      eventHandlers={{
        click: () => {
          map.flyTo([cluster.lat, cluster.lng], Math.min(15, map.getZoom() + 2), {
            duration: 0.45,
          });
          onPickFirst();
        },
      }}
    />
  );
}
