"use client";

import React, { useEffect, useState } from "react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { Table } from "lucide-react";
import { useLang } from "@/lib/i18n";

const SLICE_COLORS = [
  "#275636", // Consultation - Deep Teal
  "#0284C7", // Diagnostics - Rich Blue
  "#059669", // Procedure - Emerald
  "#D97706", // Medicines - Amber
  "#6366F1", // Follow-up - Indigo
];

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Short axis label that keeps the half thousands: 1500 is "₹1.5k", not "₹2k". */
export function formatInrAxis(value: number): string {
  const v = Number(value);
  if (Math.abs(v) >= 100_000) return `₹${Number((v / 100_000).toFixed(2))}L`;
  if (Math.abs(v) >= 1000) return `₹${Number((v / 1000).toFixed(1))}k`;
  return `₹${Math.round(v)}`;
}

export interface BreakdownDatum {
  key?: string;
  name: string;
  value: number;
  pct: number;
}

/**
 * Interactive, zero-overlap Cost Share Donut:
 * - Zero labels directly on slices
 * - Centered total INR label inside ring
 * - Responsive custom legend beside chart on desktop, below on mobile
 * - Bidirectional hover / tap highlighting between slices and legend rows
 * - Accessible "View as table" toggle
 */
export function CostBreakdownDonut({ data }: { data: BreakdownDatum[] }) {
  const { lang } = useLang();
  const [mounted, setMounted] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  useEffect(() => setMounted(true), []);

  // Preserve exact itemized table ordering
  const filtered = data.filter((d) => d.value > 0);
  const totalAmount = filtered.reduce((acc, item) => acc + item.value, 0);

  if (!mounted) {
    return <div className="h-64 w-full animate-pulse rounded-2xl bg-slate-100" />;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end">
        <button
          type="button"
          aria-pressed={asTable}
          onClick={() => setAsTable((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
            asTable
              ? "border-brand-700 bg-brand-50 text-brand-700"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Table className="h-3.5 w-3.5" />
          <span>
            {asTable
              ? lang === "hi"
                ? "चार्ट के रूप में देखें"
                : "View as chart"
              : lang === "hi"
              ? "तालिका के रूप में देखें"
              : "View as table"}
          </span>
        </button>
      </div>

      {asTable ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table
            aria-label={lang === "hi" ? "लागत हिस्सेदारी तालिका" : "Cost share breakdown table"}
            className="w-full text-left text-xs sm:text-sm"
          >
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">
                  {lang === "hi" ? "श्रेणी" : "Category"}
                </th>
                <th className="px-3.5 py-2.5 text-right font-semibold">
                  {lang === "hi" ? "राशि" : "Amount"}
                </th>
                <th className="px-3.5 py-2.5 text-right font-semibold">
                  {lang === "hi" ? "हिस्सा" : "Share"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row, idx) => (
                <tr key={row.name}>
                  <td className="flex items-center gap-2 px-3.5 py-2.5 font-medium text-slate-900">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length],
                      }}
                    />
                    <span>{row.name}</span>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-bold text-slate-900">
                    {formatInr(row.value)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-slate-600">
                    {row.pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-12">
          {/* Donut SVG with center total label & zero slice labels */}
          <div className="relative mx-auto h-60 w-full max-w-[260px] md:col-span-5">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={filtered}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={86}
                  paddingAngle={2}
                  label={false}
                  labelLine={false}
                  isAnimationActive={false}
                  onMouseEnter={(_, index) => setActiveIndex(index)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onClick={(_, index) =>
                    setActiveIndex((prev) => (prev === index ? null : index))
                  }
                >
                  {filtered.map((entry, idx) => {
                    const isHighlighted =
                      activeIndex === null || activeIndex === idx;
                    return (
                      <Cell
                        key={entry.name}
                        fill={SLICE_COLORS[idx % SLICE_COLORS.length]}
                        fillOpacity={isHighlighted ? 1 : 0.35}
                        stroke={activeIndex === idx ? "#0F172A" : "#FFFFFF"}
                        strokeWidth={activeIndex === idx ? 2 : 1.5}
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  formatter={(value) => [
                    formatInr(Number(value ?? 0)),
                    lang === "hi" ? "अनुमानित राशि" : "Expected cost",
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#E2E8F0",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Centered Total Label */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-sm font-extrabold text-slate-900 sm:text-base">
                {formatInr(totalAmount)}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {lang === "hi" ? "कुल" : "total"}
              </span>
            </div>
          </div>

          {/* Custom Responsive Legend beside chart on desktop, below on mobile */}
          <div className="grid min-w-0 grid-cols-1 gap-2 md:col-span-7">
            {filtered.map((item, idx) => {
              const isSelected = activeIndex === idx;
              return (
                <button
                  key={item.name}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onClick={() =>
                    setActiveIndex((prev) => (prev === idx ? null : idx))
                  }
                  className={`flex min-w-0 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                    isSelected
                      ? "border-slate-900 bg-brand-50/70 shadow-xs"
                      : "border-slate-200/80 bg-slate-50/80 hover:border-brand-300 hover:bg-brand-50/40"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          SLICE_COLORS[idx % SLICE_COLORS.length],
                      }}
                    />
                    <span className="truncate font-semibold text-slate-800">
                      {item.name}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="font-bold text-slate-900">
                      {formatInr(item.value)}
                    </span>
                    <span className="min-w-[40px] rounded-md bg-white px-1.5 py-0.5 text-center font-bold text-brand-700 ring-1 ring-slate-200">
                      {item.pct}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
