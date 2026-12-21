"use client";

import React from "react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { CityDeepFacilityRow } from "@/lib/insightsServer";

export default function CityFacilityMap({
  centerLat,
  centerLng,
  facilities,
}: {
  centerLat: number;
  centerLng: number;
  facilities: CityDeepFacilityRow[];
}) {
  return (
    <div className="relative h-[320px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={12}
        scrollWheelZoom={false}
        className="h-full w-full z-10"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {facilities.slice(0, 120).map((f) => {
          const isPublic = [
            "medical_college",
            "district_hospital",
            "chc",
            "phc",
          ].includes(f.facility_type);
          const color = isPublic
            ? "#2563EB"
            : f.facility_type === "trust_hospital"
            ? "#D97706"
            : "#275636";
          return (
            <CircleMarker
              key={f.id}
              center={[f.lat, f.lng]}
              radius={6}
              pathOptions={{
                color: "#ffffff",
                weight: 1.5,
                fillColor: color,
                fillOpacity: 0.85,
              }}
            >
              <Popup>
                <div className="min-w-[170px] space-y-1 text-xs">
                  <div className="font-bold text-slate-900">{f.name}</div>
                  <div className="capitalize text-slate-600">
                    {f.facility_type.replace(/_/g, " ")} · Level {f.care_level}
                  </div>
                  {f.quality_index !== null && (
                    <div className="text-brand-700">
                      Quality Index (modeled): {f.quality_index}/100
                    </div>
                  )}
                  <div className="text-slate-500">
                    PM-JAY:{" "}
                    {f.pmjay_empanelled === true
                      ? "Empanelled"
                      : f.pmjay_empanelled === false
                      ? "Not empanelled"
                      : "Unknown (unverified)"}
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
