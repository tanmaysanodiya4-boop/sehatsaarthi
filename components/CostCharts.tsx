"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const SLICE_COLORS = [
  "#0F766E", // Teal 700
  "#0284C7", // Sky 600
  "#10B981", // Emerald 500
  "#F59E0B", // Amber 500
  "#6366F1", // Indigo 500
];

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

interface BreakdownDatum {
  name: string;
  value: number;
  pct: number;
}

export function CostBreakdownDonut({ data }: { data: BreakdownDatum[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const filtered = data.filter((d) => d.value > 0);

  if (!mounted) {
    return <div className="h-64 w-full animate-pulse rounded-2xl bg-slate-100" />;
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="h-56 w-full sm:w-56 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={filtered}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={3}
            >
              {filtered.map((entry, idx) => (
                <Cell
                  key={entry.name}
                  fill={SLICE_COLORS[idx % SLICE_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => formatInr(Number(value ?? 0))}
              contentStyle={{
                borderRadius: "12px",
                borderColor: "#E2E8F0",
                fontSize: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="grid w-full grid-cols-1 gap-2 text-xs">
        {filtered.map((item, idx) => (
          <div
            key={item.name}
            className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{
                  backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length],
                }}
              />
              <span className="truncate font-medium text-slate-700">
                {item.name}
              </span>
            </div>
            <span className="shrink-0 font-semibold text-slate-900">
              {item.pct}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface CityCompareDatum {
  city: string;
  label: string;
  mlEstimate: number;
  isSelected: boolean;
}

export function CityComparisonChart({ data }: { data: CityCompareDatum[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="h-52 w-full animate-pulse rounded-2xl bg-slate-100" />;
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: "#334155", fontWeight: 600 }}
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
            formatter={(value) => formatInr(Number(value ?? 0))}
            contentStyle={{
              borderRadius: "12px",
              borderColor: "#E2E8F0",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="mlEstimate" radius={[10, 10, 0, 0]} maxBarSize={52}>
            {data.map((entry) => (
              <Cell
                key={entry.city}
                fill={entry.isSelected ? "#0F766E" : "#94A3B8"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
