"use client";

import React, { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { ExpenseCategory } from "@/lib/planStore";
import { formatInr } from "./CostCharts";

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  consultation: "#0F766E",
  diagnostics: "#0284C7",
  procedure: "#10B981",
  medicines: "#F59E0B",
  travel: "#6366F1",
  other: "#64748B",
};

interface ExpenseChartItem {
  category: ExpenseCategory;
  label: string;
  amount: number;
}

export function ExpenseCategoryDonut({
  data,
  emptyLabel,
}: {
  data: ExpenseChartItem[];
  emptyLabel: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const nonZero = data.filter((d) => d.amount > 0);

  if (!mounted) {
    return <div className="h-52 w-full animate-pulse rounded-2xl bg-slate-100" />;
  }

  if (nonZero.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="h-48 w-48 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={nonZero}
              dataKey="amount"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={44}
              outerRadius={72}
              paddingAngle={3}
            >
              {nonZero.map((entry) => (
                <Cell
                  key={entry.category}
                  fill={CATEGORY_COLORS[entry.category]}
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

      <div className="grid w-full gap-1.5 text-xs">
        {nonZero.map((item) => (
          <div
            key={item.category}
            className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: CATEGORY_COLORS[item.category] }}
              />
              <span className="truncate font-medium text-slate-700">
                {item.label}
              </span>
            </div>
            <span className="shrink-0 font-bold text-slate-900">
              {formatInr(item.amount)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
