"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RealCostResult } from "@/lib/realCost";
import { formatInr } from "./CostCharts";

interface WaterfallLabels {
  sticker: string;
  scheme: string;
  insurance: string;
  generics: string;
  indirect: string;
  real: string;
}

export function RealCostWaterfallChart({
  result,
  worstCase,
  labels,
}: {
  result: RealCostResult;
  worstCase: boolean;
  labels: WaterfallLabels;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="h-64 w-full animate-pulse rounded-2xl bg-slate-100" />;
  }

  const sticker = worstCase
    ? result.stickerPrice.p90
    : result.stickerPrice.expected;
  const scheme = worstCase
    ? result.schemeCoverage.p90
    : result.schemeCoverage.expected;
  const insurance = worstCase
    ? result.insuranceCoverage.p90
    : result.insuranceCoverage.expected;
  const generics = worstCase
    ? result.medicinesSaving.p90
    : result.medicinesSaving.expected;
  const indirect = result.indirectCosts.total;
  const realTotal = worstCase
    ? result.realOutOfPocket.p90
    : result.realOutOfPocket.expected;

  // Compute waterfall floating offsets using an invisible base bar + visible delta bar
  let running = sticker;
  const afterScheme = Math.max(0, running - scheme);
  const schemeBarBase = afterScheme;
  running = afterScheme;

  const afterInsurance = Math.max(0, running - insurance);
  const insBarBase = afterInsurance;
  running = afterInsurance;

  const afterGenerics = Math.max(0, running - generics);
  const genBarBase = afterGenerics;
  running = afterGenerics;

  const indirectBarBase = running;

  const data = [
    {
      name: labels.sticker,
      base: 0,
      value: sticker,
      signedValue: sticker,
      color: "#475569", // Slate 600
    },
    {
      name: labels.scheme,
      base: schemeBarBase,
      value: scheme,
      signedValue: -scheme,
      color: "#10B981", // Emerald 500
    },
    {
      name: labels.insurance,
      base: insBarBase,
      value: insurance,
      signedValue: -insurance,
      color: "#0284C7", // Sky 600
    },
    {
      name: labels.generics,
      base: genBarBase,
      value: generics,
      signedValue: -generics,
      color: "#14B8A6", // Teal 500
    },
    {
      name: labels.indirect,
      base: indirectBarBase,
      value: indirect,
      signedValue: indirect,
      color: "#F59E0B", // Amber 500
    },
    {
      name: labels.real,
      base: 0,
      value: realTotal,
      signedValue: realTotal,
      color: "#0F766E", // Brand Teal
    },
  ];

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 12, left: 4, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
            interval={0}
          />
          <YAxis
            tickFormatter={(v) =>
              v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`
            }
            tick={{ fontSize: 11, fill: "#64748B" }}
            axisLine={false}
            tickLine={false}
            width={54}
          />
          <Tooltip
            formatter={(_, __, item) => {
              const signed = Number(item?.payload?.signedValue ?? 0);
              const prefix = signed < 0 ? "− " : "";
              return [
                `${prefix}${formatInr(Math.abs(signed))}`,
                item?.payload?.name ?? "",
              ];
            }}
            contentStyle={{
              borderRadius: "12px",
              borderColor: "#E2E8F0",
              fontSize: "12px",
            }}
          />
          {/* Transparent stacking base */}
          <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
          {/* Visible waterfall step */}
          <Bar dataKey="value" stackId="wf" radius={[8, 8, 8, 8]} maxBarSize={48}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
