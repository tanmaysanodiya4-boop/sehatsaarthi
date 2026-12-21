"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type {
  CityPriceIndexRow,
  CityServiceDistanceRow,
  CityStatsRow,
} from "@/lib/insights";
import { buildCapabilityRadarData, toNormalizedShares } from "@/lib/insights";

const PALETTE = [
  "#0F766E",
  "#2563EB",
  "#D97706",
  "#7C3AED",
  "#DC2626",
  "#059669",
];

interface CityInsightsChartsProps {
  cities: CityStatsRow[];
  distancesByCityId: Map<string, CityServiceDistanceRow>;
  specialtyCountsByCity: Map<string, number>;
  priceRows: CityPriceIndexRow[];
  selectedProcedureIds: string[];
  normalized: boolean;
  lang: "en" | "hi";
  chartRefs?: {
    facilitiesRef?: React.RefObject<HTMLDivElement | null>;
    servicesRef?: React.RefObject<HTMLDivElement | null>;
    radarRef?: React.RefObject<HTMLDivElement | null>;
    priceRef?: React.RefObject<HTMLDivElement | null>;
    scatterRef?: React.RefObject<HTMLDivElement | null>;
  };
}

export default function CityInsightsCharts({
  cities,
  distancesByCityId,
  specialtyCountsByCity,
  priceRows,
  selectedProcedureIds,
  normalized,
  lang,
  chartRefs,
}: CityInsightsChartsProps) {
  // 1. Grouped bars: facilities by type
  const facilityBarData = cities.map((c) => {
    if (!normalized) {
      return {
        name: c.city_name,
        publicHosp:
          c.medical_college_count +
          c.district_hospital_count +
          c.chc_count +
          c.phc_count,
        privateTrust:
          c.private_multispecialty_count +
          c.trust_hospital_count +
          c.nursing_home_count,
        clinicsDiag: c.clinic_count + c.diagnostic_center_count,
      };
    }
    const norm = toNormalizedShares(c);
    return {
      name: c.city_name,
      publicHosp: norm.publicHospitalsPct,
      privateTrust: norm.privateTrustPct,
      clinicsDiag: norm.clinicsDiagnosticsPct,
    };
  });

  // 2. Stacked bars: service availability
  const serviceStackData = cities.map((c) => {
    if (!normalized) {
      return {
        name: c.city_name,
        emergency: c.emergency_count,
        icu: c.icu_count,
        dialysis: c.dialysis_count,
        diagnostics: c.ct_count + c.mri_count,
        bloodBank: c.blood_bank_count,
        maternity: c.maternity_count,
      };
    }
    const norm = toNormalizedShares(c);
    return {
      name: c.city_name,
      emergency: norm.emergencyPct,
      icu: norm.icuPct,
      dialysis: norm.dialysisPct,
      diagnostics: norm.diagnosticsPct,
      bloodBank: norm.bloodBankPct,
      maternity: norm.maternityPct,
    };
  });

  // 3. Capability radar data
  const radarData = buildCapabilityRadarData(cities, specialtyCountsByCity);

  // 4. Modeled Price vs HBP tier reference chart for selected procedures (up to 5)
  const trackedProcs = Array.from(
    new Map(
      priceRows
        .filter((r) => selectedProcedureIds.includes(r.procedure_id))
        .map((r) => [r.procedure_id, r.procedure_name])
    ).entries()
  );

  const priceChartData = trackedProcs.map(([procId, procName]) => {
    const rowObj: Record<string, string | number> = {
      procedure: procName.length > 22 ? `${procName.slice(0, 20)}…` : procName,
    };
    let hbpRef = 0;
    for (const c of cities) {
      const match = priceRows.find(
        (p) => p.city_id === c.city_id && p.procedure_id === procId
      );
      if (match) {
        rowObj[c.slug] = match.modeled_mid;
        if (!hbpRef && match.hbp_reference > 0) hbpRef = match.hbp_reference;
      }
    }
    if (hbpRef > 0) rowObj["hbp_ref"] = hbpRef;
    return rowObj;
  });

  // 5. Scatter: distance to nearest medical college vs avg Quality Index
  const scatterData = cities
    .map((c) => {
      const dist = distancesByCityId.get(c.city_id);
      return {
        city: c.city_name,
        distanceKm: dist?.nearest_medical_college_km ?? 0,
        qualityIndex: c.avg_quality_index ?? 50,
        facilities: c.total_facilities,
      };
    })
    .filter((d) => d.qualityIndex > 0);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* 1. Grouped Bars: Facilities by Type */}
      <div
        ref={chartRefs?.facilitiesRef}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <h3 className="text-sm font-bold text-slate-900">
          {lang === "hi"
            ? `सुविधा प्रकार तुलना (${normalized ? "% हिस्सा" : "कुल संख्या"})`
            : `Facilities by Type (${normalized ? "% Share" : "Mapped Counts"})`}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {lang === "hi"
            ? "सरकारी (मेडिकल कॉलेज/जिला अस्पताल/CHC/PHC), निजी/ट्रस्ट व क्लीनिक"
            : "Public (Medical College, DH, CHC, PHC), Private/Trust hospitals, and Clinics/Labs"}
        </p>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={facilityBarData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit={normalized ? "%" : ""} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="publicHosp"
                name={lang === "hi" ? "सरकारी अस्पताल" : "Public Facilities"}
                fill="#0F766E"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="privateTrust"
                name={lang === "hi" ? "निजी / ट्रस्ट" : "Private & Trust"}
                fill="#2563EB"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="clinicsDiag"
                name={lang === "hi" ? "क्लीनिक / डायग्नोस्टिक" : "Clinics & Labs"}
                fill="#D97706"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Stacked Bars: Service Availability */}
      <div
        ref={chartRefs?.servicesRef}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <h3 className="text-sm font-bold text-slate-900">
          {lang === "hi"
            ? `प्रमुख सेवा उपलब्धता (${normalized ? "% सुविधाएं" : "सुविधा संख्या"})`
            : `Service Availability (${normalized ? "% of Facilities" : "Facility Counts"})`}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {lang === "hi"
            ? "इमरजेंसी, आईसीयू, डायलिसिस, सीटी/एमआरआई, ब्लड बैंक व मातृत्व"
            : "Emergency 24x7, ICU, Dialysis, CT/MRI, Blood Bank & Maternity recorded flags"}
        </p>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={serviceStackData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit={normalized ? "%" : ""} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="emergency"
                stackId="a"
                name="24x7 ER"
                fill="#DC2626"
              />
              <Bar dataKey="icu" stackId="a" name="ICU" fill="#0F766E" />
              <Bar
                dataKey="maternity"
                stackId="a"
                name={lang === "hi" ? "मातृत्व" : "Maternity"}
                fill="#2563EB"
              />
              <Bar
                dataKey="dialysis"
                stackId="a"
                name={lang === "hi" ? "डायलिसिस" : "Dialysis"}
                fill="#D97706"
              />
              <Bar
                dataKey="bloodBank"
                stackId="a"
                name={lang === "hi" ? "ब्लड बैंक" : "Blood Bank"}
                fill="#7C3AED"
              />
              <Bar
                dataKey="diagnostics"
                stackId="a"
                name="CT / MRI"
                fill="#0284C7"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 3. Capability Profile Radar */}
      <div
        ref={chartRefs?.radarRef}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <h3 className="text-sm font-bold text-slate-900">
          {lang === "hi"
            ? "शहर क्षमता प्रोफ़ाइल (0–100 सूचकांक)"
            : "City Capability Profile (0–100 Normalized)"}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {lang === "hi"
            ? "प्रत्येक सेवा की हिस्सेदारी व विशेषज्ञ विविधता की तुलना"
            : "Share of mapped facilities with each capability plus specialist breadth"}
        </p>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart
              data={radarData.map((r) => ({
                ...r,
                label: lang === "hi" ? r.axisHi : r.axis,
              }))}
            >
              <PolarGrid stroke="#CBD5E1" />
              <PolarAngleAxis dataKey="label" tick={{ fontSize: 10 }} />
              <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {cities.map((c, idx) => (
                <Radar
                  key={c.city_id}
                  name={c.city_name}
                  dataKey={c.slug}
                  stroke={PALETTE[idx % PALETTE.length]}
                  fill={PALETTE[idx % PALETTE.length]}
                  fillOpacity={0.18}
                />
              ))}
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Modeled Price vs HBP Reference */}
      <div
        ref={chartRefs?.priceRef}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <h3 className="text-sm font-bold text-slate-900">
          {lang === "hi"
            ? "मॉडल अनुमानित मूल्य बनाम HBP संदर्भ दर (₹)"
            : "Modeled Procedure Cost vs HBP Reference (INR)"}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {lang === "hi"
            ? "मॉडल किए गए मध्य शुल्क (अनुमानित) बनाम सरकारी HBP पैकेज दर"
            : "General ward modeled mid prices per city alongside official HBP reference"}
        </p>
        <div className="mt-4 h-72 w-full">
          {priceChartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              {lang === "hi"
                ? "तुलना के लिए ऊपर 1–5 प्रक्रियाएं चुनें।"
                : "Select 1–5 procedures above to compare prices."}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priceChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="procedure" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip
                  formatter={(value) => `₹${Number(value).toLocaleString("en-IN")}`}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="hbp_ref"
                  name={lang === "hi" ? "HBP संदर्भ दर" : "HBP Reference"}
                  fill="#0F172A"
                  radius={[4, 4, 0, 0]}
                />
                {cities.map((c, idx) => (
                  <Bar
                    key={c.city_id}
                    dataKey={c.slug}
                    name={c.city_name}
                    fill={PALETTE[idx % PALETTE.length]}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 5. Scatter: Distance to Nearest Medical College vs Quality Index */}
      <div
        ref={chartRefs?.scatterRef}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-2"
      >
        <h3 className="text-sm font-bold text-slate-900">
          {lang === "hi"
            ? "मेडिकल कॉलेज से दूरी (किमी) बनाम औसत गुणवत्ता सूचकांक"
            : "Distance to Nearest Medical College (km) vs Avg Modeled Quality Index"}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {lang === "hi"
            ? "बबल का आकार मैप की गई सुविधाओं की संख्या दर्शाता है।"
            : "Bubble size indicates mapped facility count. Straight-line PostGIS distance from city center."}
        </p>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                type="number"
                dataKey="distanceKm"
                name={lang === "hi" ? "दूरी (किमी)" : "Distance (km)"}
                unit=" km"
                tick={{ fontSize: 11 }}
              />
              <YAxis
                type="number"
                dataKey="qualityIndex"
                name={lang === "hi" ? "गुणवत्ता सूचकांक" : "Quality Index"}
                domain={[0, 100]}
                tick={{ fontSize: 11 }}
              />
              <ZAxis type="number" dataKey="facilities" range={[90, 500]} />
              <Tooltip
                cursor={{ strokeDasharray: "3 3" }}
                formatter={(val, name) => [
                  String(val),
                  String(name),
                ]}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as {
                    city: string;
                    distanceKm: number;
                    qualityIndex: number;
                    facilities: number;
                  };
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                      <div className="font-bold text-slate-900">{pt.city}</div>
                      <div className="text-slate-600">
                        Nearest Medical College: {pt.distanceKm} km
                      </div>
                      <div className="text-slate-600">
                        Avg Quality Index: {pt.qualityIndex}/100
                      </div>
                      <div className="text-slate-500">
                        Mapped facilities: {pt.facilities}
                      </div>
                    </div>
                  );
                }}
              />
              <Scatter
                name={lang === "hi" ? "चयनित शहर" : "Compared Cities"}
                data={scatterData}
                fill="#0F766E"
              />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
