"use client";

import React from "react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";

export interface DistrictMapRow {
  district_id: string;
  district_name: string;
  hq_city_name: string;
  lat: number;
  lng: number;
  facility_count: number;
  medical_college_count: number;
  icu_count: number;
  mri_or_ct_count: number;
  avg_quality_index: number;
  nearest_medical_college_km: number | null;
  nearest_mri_km: number | null;
}

export default function InsightsMap({
  districts,
}: {
  districts: DistrictMapRow[];
}) {
  return (
    <div className="relative h-[360px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm sm:h-[420px]">
      <MapContainer
        center={[23.5, 78.4]}
        zoom={6}
        scrollWheelZoom={true}
        className="h-full w-full z-10"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {districts.map((d) => {
          const hasTertiary = d.medical_college_count > 0;
          const color = hasTertiary
            ? "#275636"
            : d.icu_count >= 5 && d.mri_or_ct_count >= 2
            ? "#2563EB"
            : "#EA580C";
          const radius = Math.min(18, Math.max(7, Math.sqrt(d.facility_count) * 0.7));

          return (
            <CircleMarker
              key={d.district_id}
              center={[d.lat, d.lng]}
              radius={radius}
              pathOptions={{
                color: "#ffffff",
                weight: 1.5,
                fillColor: color,
                fillOpacity: 0.78,
              }}
            >
              <Popup>
                <div className="min-w-[180px] space-y-1 text-xs">
                  <div className="font-bold text-slate-900">
                    {d.district_name} ({d.hq_city_name})
                  </div>
                  <div>Facilities: {d.facility_count} · Avg QI: {d.avg_quality_index}/100</div>
                  <div>ICU: {d.icu_count} · MRI/CT: {d.mri_or_ct_count}</div>
                  {d.nearest_medical_college_km !== null && (
                    <div className="font-semibold text-brand-700">
                      Nearest Medical College: {d.nearest_medical_college_km} km
                    </div>
                  )}
                  {d.nearest_mri_km !== null && (
                    <div className="text-slate-600">
                      Nearest MRI: {d.nearest_mri_km} km
                    </div>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>

      <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-wrap gap-2 rounded-xl bg-white/95 px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-sm ring-1 ring-slate-200">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-brand-700" /> Has Medical College
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" /> ICU + MRI/CT Ready
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" /> Tertiary Care Gap
        </span>
      </div>
    </div>
  );
}
