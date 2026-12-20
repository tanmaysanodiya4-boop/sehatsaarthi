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
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RankedHospital } from "@/lib/recommend";
import { formatInr } from "./CostCharts";

const HOSPITAL_COLORS = ["#0F766E", "#0284C7", "#EA580C"];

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
