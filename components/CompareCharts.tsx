"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Scatter,
  ScatterChart,
  ZAxis,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RankedHospital } from "@/lib/recommend";
import { formatInr } from "./CostCharts";

export const HOSPITAL_COLORS = ["#275636", "#0284C7", "#EA580C", "#7C3AED", "#DB2777", "#CA8A04", "#475569", "#16A34A"];

function shortHospitalName(name: string): string {
  return name.length > 18 ? `${name.slice(0, 16)}…` : name;
}

export function CompareCostBarChart({
  ranked,
  costLabel,
}: {
  ranked: RankedHospital[];
  costLabel: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="h-64 w-full animate-pulse rounded-2xl bg-slate-100" />;
  }

  const data = ranked.map((r, idx) => ({
    name: shortHospitalName(r.candidate.hospital.name),
    fullName: r.candidate.hospital.name,
    cost: r.candidate.estimatedCost,
    color: HOSPITAL_COLORS[idx % HOSPITAL_COLORS.length],
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) =>
              v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`
            }
            tick={{ fontSize: 11, fill: "#64748B" }}
            axisLine={false}
            tickLine={false}
            width={52}
          />
          <Tooltip
            formatter={(value) => [formatInr(Number(value ?? 0)), costLabel]}
            labelFormatter={(_, payload) =>
              payload?.[0]?.payload?.fullName ?? ""
            }
            contentStyle={{
              borderRadius: "12px",
              borderColor: "#E2E8F0",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="cost" radius={[10, 10, 0, 0]} maxBarSize={54}>
            {data.map((entry) => (
              <Cell key={entry.fullName} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CompareCriteriaRadarChart({
  ranked,
  axisLabels,
}: {
  ranked: RankedHospital[];
  axisLabels: {
    cost: string;
    distance: string;
    rating: string;
    facilities: string;
    emergency: string;
    specialty: string;
  };
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="h-72 w-full animate-pulse rounded-2xl bg-slate-100" />;
  }

  // Build 6-axis radar rows where each hospital series is keyed h0, h1, h2 (0-100)
  const axes: Array<{
    key: keyof RankedHospital["normalized"];
    label: string;
  }> = [
    { key: "cost", label: axisLabels.cost },
    { key: "distance", label: axisLabels.distance },
    { key: "rating", label: axisLabels.rating },
    { key: "facilitiesMatch", label: axisLabels.facilities },
    { key: "emergency", label: axisLabels.emergency },
    { key: "specialty", label: axisLabels.specialty },
  ];

  // More than 4 overlapping shapes is unreadable: the radar shows the top 4.
  ranked = ranked.slice(0, 4);
  const data = axes.map((ax) => {
    const row: Record<string, string | number> = { axis: ax.label };
    ranked.forEach((r, idx) => {
      row[`h${idx}`] = Math.round(r.normalized[ax.key] * 100);
    });
    return row;
  });

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="70%">
          <PolarGrid stroke="#CBD5E1" />
          <PolarAngleAxis
            dataKey="axis"
            tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
          />
          <PolarRadiusAxis
            angle={30}
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: "#94A3B8" }}
          />
          {ranked.map((r, idx) => (
            <Radar
              key={r.candidate.hospital.id}
              name={`#${r.rank} ${shortHospitalName(r.candidate.hospital.name)}`}
              dataKey={`h${idx}`}
              stroke={HOSPITAL_COLORS[idx % HOSPITAL_COLORS.length]}
              fill={HOSPITAL_COLORS[idx % HOSPITAL_COLORS.length]}
              fillOpacity={idx === 0 ? 0.25 : 0.12}
              strokeWidth={2}
            />
          ))}
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Tooltip
            formatter={(value) => `${Number(value ?? 0)} / 100`}
            contentStyle={{
              borderRadius: "12px",
              borderColor: "#E2E8F0",
              fontSize: "12px",
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}


const tooltipStyle = { borderRadius: "12px", borderColor: "#E2E8F0", fontSize: "12px" };

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/** Overall score, best first (horizontal bars). */
export function CompareScoreChart({ ranked, label }: { ranked: RankedHospital[]; label: string }) {
  const mounted = useMounted();
  const data = ranked.map((r, idx) => ({
    name: `#${r.rank} ${shortHospitalName(r.candidate.hospital.name)}`,
    fullName: r.candidate.hospital.name,
    score: r.totalScore,
    color: HOSPITAL_COLORS[idx % HOSPITAL_COLORS.length],
  }));
  const h = Math.max(180, data.length * 40 + 30);
  if (!mounted) return <div style={{ height: h }} className="w-full animate-pulse rounded-2xl bg-slate-100" />;
  return (
    <div style={{ height: h }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v) => [`${Number(v ?? 0)} / 100`, label]} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} contentStyle={tooltipStyle} />
          <Bar dataKey="score" radius={[0, 8, 8, 0]} maxBarSize={22} animationDuration={900}>
            {data.map((d) => (
              <Cell key={d.fullName} fill={d.color} />
            ))}
            <LabelList dataKey="score" position="right" style={{ fontSize: 11, fontWeight: 700, fill: "#0F172A" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Real cost vs distance: the best options sit bottom-left. */
export function CompareCostDistanceChart({
  ranked,
  costLabel,
  distanceLabel,
}: {
  ranked: RankedHospital[];
  costLabel: string;
  distanceLabel: string;
}) {
  const mounted = useMounted();
  if (!mounted) return <div className="h-72 w-full animate-pulse rounded-2xl bg-slate-100" />;
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 12, right: 16, left: 4, bottom: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            type="number"
            dataKey="km"
            name={distanceLabel}
            unit=" km"
            tick={{ fontSize: 11, fill: "#64748B" }}
            label={{ value: distanceLabel, position: "insideBottom", offset: -8, fontSize: 11, fill: "#64748B" }}
          />
          <YAxis
            type="number"
            dataKey="cost"
            name={costLabel}
            width={56}
            tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
            tick={{ fontSize: 11, fill: "#64748B" }}
          />
          <ZAxis type="number" dataKey="z" range={[90, 260]} />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            contentStyle={tooltipStyle}
            formatter={(v, n) => (n === costLabel ? formatInr(Number(v ?? 0)) : `${Number(v ?? 0).toFixed(1)} km`)}
            labelFormatter={() => ""}
          />
          {ranked.map((r, idx) => (
            <Scatter
              key={r.candidate.hospital.id}
              name={`#${r.rank} ${shortHospitalName(r.candidate.hospital.name)}`}
              data={[
                {
                  km: Number(r.candidate.distanceKm.toFixed(1)),
                  cost: r.candidate.realOutOfPocket ?? r.candidate.estimatedCost,
                  z: r.totalScore,
                },
              ]}
              fill={HOSPITAL_COLORS[idx % HOSPITAL_COLORS.length]}
              animationDuration={900}
            />
          ))}
          <Legend wrapperStyle={{ fontSize: "11px", paddingTop: 8 }} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Where the hospital bill goes: stacked itemised cost per hospital. */
export function CompareBreakdownChart({
  ranked,
  labels,
}: {
  ranked: RankedHospital[];
  labels: { consultation: string; diagnostics: string; procedure: string; medicines: string; followUp: string };
}) {
  const mounted = useMounted();
  const data = ranked.map((r) => ({
    name: `#${r.rank} ${shortHospitalName(r.candidate.hospital.name)}`,
    fullName: r.candidate.hospital.name,
    ...r.candidate.itemized,
  }));
  const h = Math.max(200, data.length * 40 + 60);
  if (!mounted) return <div style={{ height: h }} className="w-full animate-pulse rounded-2xl bg-slate-100" />;
  const parts: Array<{ key: keyof typeof labels; color: string }> = [
    { key: "procedure", color: "#275636" },
    { key: "diagnostics", color: "#0284C7" },
    { key: "medicines", color: "#F59E0B" },
    { key: "consultation", color: "#7C3AED" },
    { key: "followUp", color: "#DB2777" },
  ];
  return (
    <div style={{ height: h }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
          <XAxis type="number" tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v, n) => [formatInr(Number(v ?? 0)), n]} labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ""} contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          {parts.map((p, i) => (
            <Bar
              key={p.key}
              dataKey={p.key}
              name={labels[p.key]}
              stackId="bill"
              fill={p.color}
              maxBarSize={22}
              radius={i === parts.length - 1 ? [0, 6, 6, 0] : 0}
              animationDuration={900}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
