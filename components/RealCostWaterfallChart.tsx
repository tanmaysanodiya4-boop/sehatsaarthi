"use client";

import React, { useEffect, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart2, TrendingDown, TrendingUp } from "lucide-react";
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

interface ProgressionPoint {
  key: string;
  shortLabel: string;
  fullLabel: string;
  balance: number;
  prevBalance: number;
  signedDelta: number;
  lowBound: number;
  highBound: number;
  kind: "base" | "drop" | "rise" | "final";
}

interface CandleShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: ProgressionPoint;
  yMin?: number;
  yMax?: number;
}

function CostCandleShape({
  x = 0,
  y = 0,
  width = 24,
  height = 0,
  payload,
  yMin = 0,
  yMax = 1,
}: CandleShapeProps) {
  if (!payload || yMax <= yMin || height <= 0) return null;
  const { prevBalance, balance, kind } = payload;

  const scale = (val: number) => {
    const ratio = (val - yMin) / (yMax - yMin);
    return y + height * (1 - ratio);
  };

  const cx = x + width / 2;
  const topY = scale(Math.max(prevBalance, balance));
  const botY = scale(Math.min(prevBalance, balance));
  const bodyHeight = Math.max(4, botY - topY);
  const bodyWidth = Math.max(12, Math.min(30, width * 0.62));

  const fill =
    kind === "base"
      ? "#475569"
      : kind === "drop"
      ? "#10B981"
      : kind === "rise"
      ? "#F59E0B"
      : "#275636";

  const finalTop = kind === "base" || kind === "final" ? scale(balance) : topY;
  const finalHeight =
    kind === "base" || kind === "final"
      ? Math.max(4, scale(0) - scale(balance))
      : bodyHeight;

  return (
    <g>
      <line
        x1={cx}
        x2={cx}
        y1={Math.min(finalTop, topY) - 4}
        y2={Math.max(finalTop + finalHeight, botY) + 4}
        stroke={fill}
        strokeOpacity={0.35}
        strokeWidth={1.5}
      />
      <rect
        x={cx - bodyWidth / 2}
        y={finalTop}
        width={bodyWidth}
        height={finalHeight}
        rx={4}
        fill={fill}
        fillOpacity={0.92}
      />
    </g>
  );
}

/**
 * Stock-market-style real-cost progression chart showing how deductions (PM-JAY,
 * insurance, Jan Aushadhi generics) and indirect costs (travel, stay, wages)
 * move the bill from Sticker Price to Real Out-of-Pocket Cost.
 */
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
  const [chartStyle, setChartStyle] = useState<"trend" | "candles">("trend");
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="h-72 w-full animate-pulse rounded-2xl bg-slate-100" />;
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

  const afterScheme = Math.max(0, sticker - scheme);
  const afterInsurance = Math.max(0, afterScheme - insurance);
  const afterGenerics = Math.max(0, afterInsurance - generics);
  const netDelta = realTotal - sticker;
  const netPct = sticker > 0 ? Math.round((netDelta / sticker) * 100) : 0;
  const isNetSaving = realTotal <= sticker;
  const lineColor = isNetSaving ? "#059669" : "#D97706";

  const points: ProgressionPoint[] = [
    {
      key: "sticker",
      shortLabel: "Sticker",
      fullLabel: labels.sticker,
      prevBalance: 0,
      balance: sticker,
      signedDelta: sticker,
      lowBound: 0,
      highBound: sticker,
      kind: "base",
    },
    {
      key: "scheme",
      shortLabel: "PM-JAY",
      fullLabel: labels.scheme,
      prevBalance: sticker,
      balance: afterScheme,
      signedDelta: -scheme,
      lowBound: afterScheme,
      highBound: sticker,
      kind: "drop",
    },
    {
      key: "insurance",
      shortLabel: "Insur.",
      fullLabel: labels.insurance,
      prevBalance: afterScheme,
      balance: afterInsurance,
      signedDelta: -insurance,
      lowBound: afterInsurance,
      highBound: afterScheme,
      kind: "drop",
    },
    {
      key: "generics",
      shortLabel: "Generics",
      fullLabel: labels.generics,
      prevBalance: afterInsurance,
      balance: afterGenerics,
      signedDelta: -generics,
      lowBound: afterGenerics,
      highBound: afterInsurance,
      kind: "drop",
    },
    {
      key: "indirect",
      shortLabel: "+Travel",
      fullLabel: labels.indirect,
      prevBalance: afterGenerics,
      balance: realTotal,
      signedDelta: indirect,
      lowBound: afterGenerics,
      highBound: realTotal,
      kind: "rise",
    },
    {
      key: "real",
      shortLabel: "Real",
      fullLabel: labels.real,
      prevBalance: 0,
      balance: realTotal,
      signedDelta: realTotal,
      lowBound: 0,
      highBound: realTotal,
      kind: "final",
    },
  ];

  const allVals = points.flatMap((p) => [p.balance, p.prevBalance]);
  const yMin = 0;
  const yMax = Math.max(1000, Math.ceil(Math.max(...allVals, sticker) * 1.15));

  const candleData = points.map((p) => ({
    ...p,
    rangeBand: [yMin, yMax] as [number, number],
  }));

  return (
    <div className="space-y-4">
      {/* Stock Ticker Summary Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {labels.sticker}
            </span>
            <div className="font-bold text-slate-800">{formatInr(sticker)}</div>
          </div>
          <span className="text-slate-300" aria-hidden="true">
            →
          </span>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-700">
              {labels.real}
            </span>
            <div className="font-extrabold text-brand-700">
              {formatInr(realTotal)}
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
              isNetSaving
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {isNetSaving ? (
              <TrendingDown className="h-3 w-3" />
            ) : (
              <TrendingUp className="h-3 w-3" />
            )}
            <span>
              {netDelta <= 0 ? "" : "+"}
              {formatInr(netDelta)} ({netPct > 0 ? `+${netPct}` : netPct}%)
            </span>
          </span>
        </div>

        <div
          role="group"
          aria-label="Chart display mode"
          className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold"
        >
          <button
            type="button"
            onClick={() => setChartStyle("trend")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              chartStyle === "trend"
                ? "bg-brand-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <TrendingDown className="h-3 w-3" />
            <span>Curve</span>
          </button>
          <button
            type="button"
            onClick={() => setChartStyle("candles")}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              chartStyle === "candles"
                ? "bg-brand-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BarChart2 className="h-3 w-3" />
            <span>Candles</span>
          </button>
        </div>
      </div>

      {/* Main Stock-Market Progression Chart */}
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartStyle === "trend" ? (
            <ComposedChart
              data={points}
              margin={{ top: 14, right: 14, left: 2, bottom: 4 }}
            >
              <defs>
                <linearGradient id="realCostAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={lineColor} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={lineColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#E2E8F0"
                vertical={false}
              />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 10.5, fill: "#475569", fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                domain={[yMin, yMax]}
                tickFormatter={(v) =>
                  v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`
                }
                tick={{ fontSize: 10.5, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                width={50}
              />
              <ReferenceLine
                y={sticker}
                stroke="#94A3B8"
                strokeDasharray="4 4"
              />
              <Tooltip
                cursor={{ stroke: "#275636", strokeDasharray: "3 3", strokeOpacity: 0.45 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0]?.payload as ProgressionPoint | undefined;
                  if (!pt) return null;
                  const signPrefix =
                    pt.kind === "base" || pt.kind === "final"
                      ? ""
                      : pt.signedDelta < 0
                      ? "−"
                      : "+";
                  return (
                    <div className="rounded-xl border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-xl">
                      <div className="font-bold text-brand-200">{pt.fullLabel}</div>
                      <div className="mt-1 flex items-center justify-between gap-4">
                        <span className="text-slate-300">
                          {pt.kind === "base" || pt.kind === "final"
                            ? "Total"
                            : "Step change"}
                        </span>
                        <span
                          className={`font-extrabold ${
                            pt.kind === "drop"
                              ? "text-emerald-300"
                              : pt.kind === "rise"
                              ? "text-amber-300"
                              : "text-white"
                          }`}
                        >
                          {signPrefix}
                          {formatInr(Math.abs(pt.signedDelta))}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-4 border-t border-slate-700/80 pt-1 text-[11px]">
                        <span className="text-slate-400">Running cost</span>
                        <span className="font-bold text-white">
                          {formatInr(pt.balance)}
                        </span>
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="balance"
                stroke="none"
                fill="url(#realCostAreaGrad)"
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="balance"
                stroke={lineColor}
                strokeWidth={2.75}
                dot={(dotProps) => {
                  const pt = dotProps.payload as ProgressionPoint;
                  const fill =
                    pt.kind === "drop"
                      ? "#10B981"
                      : pt.kind === "rise"
                      ? "#F59E0B"
                      : pt.kind === "final"
                      ? "#275636"
                      : "#475569";
                  return (
                    <circle
                      key={pt.key}
                      cx={dotProps.cx}
                      cy={dotProps.cy}
                      r={pt.kind === "final" ? 5.5 : 4}
                      fill={fill}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                  );
                }}
                activeDot={{ r: 6.5, stroke: "#FFFFFF", strokeWidth: 2 }}
              />
            </ComposedChart>
          ) : (
            <ComposedChart
              data={candleData}
              margin={{ top: 14, right: 14, left: 2, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#E2E8F0"
                vertical={false}
              />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 10.5, fill: "#475569", fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                domain={[yMin, yMax]}
                tickFormatter={(v) =>
                  v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`
                }
                tick={{ fontSize: 10.5, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                width={50}
              />
              <ReferenceLine
                y={sticker}
                stroke="#94A3B8"
                strokeDasharray="4 4"
              />
              <Tooltip
                cursor={{ fill: "#F1F5F9", fillOpacity: 0.55 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0]?.payload as ProgressionPoint | undefined;
                  if (!pt) return null;
                  return (
                    <div className="rounded-xl border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-xl">
                      <div className="font-bold text-brand-200">{pt.fullLabel}</div>
                      <div className="mt-1 font-extrabold">
                        {pt.kind === "drop" ? "−" : pt.kind === "rise" ? "+" : ""}
                        {formatInr(Math.abs(pt.signedDelta))}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Running cost: {formatInr(pt.balance)}
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="rangeBand"
                isAnimationActive={false}
                shape={(shapeProps: unknown) => {
                  const s = shapeProps as CandleShapeProps;
                  return <CostCandleShape {...s} yMin={yMin} yMax={yMax} />;
                }}
              />
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Crisp Non-Overlapping Step Breakdown Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {points.map((pt) => {
          const isDrop = pt.kind === "drop";
          const isRise = pt.kind === "rise";
          const isFinal = pt.kind === "final";
          return (
            <div
              key={pt.key}
              className={`rounded-xl border px-3 py-2 text-xs ${
                isFinal
                  ? "border-brand-300 bg-brand-50/80"
                  : isDrop
                  ? "border-emerald-200/80 bg-emerald-50/40"
                  : isRise
                  ? "border-amber-200/80 bg-amber-50/50"
                  : "border-slate-200 bg-slate-50/60"
              }`}
            >
              <div className="truncate text-[11px] font-medium text-slate-600">
                {pt.fullLabel}
              </div>
              <div
                className={`mt-0.5 font-extrabold ${
                  isFinal
                    ? "text-brand-700"
                    : isDrop
                    ? "text-emerald-700"
                    : isRise
                    ? "text-amber-700"
                    : "text-slate-900"
                }`}
              >
                {isDrop ? "−" : isRise ? "+" : ""}
                {formatInr(Math.abs(pt.signedDelta))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
