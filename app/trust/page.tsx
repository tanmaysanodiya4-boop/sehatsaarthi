"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { formatInr } from "@/components/CostCharts";

interface MetricsJson {
  modelType: string;
  targetTransform: string;
  hyperparameters: {
    n_estimators: number;
    max_depth: number;
    learning_rate: number;
    subsample: number;
    random_state: number;
  };
  totalRows: number;
  trainRows: number;
  testRows: number;
  maeInr: number;
  rmseInr: number;
  r2Inr: number;
  r2Log: number;
  holdoutResidualStd: number;
  intervalCalibration?: {
    q10: number;
    q90: number;
    rawGaussianCoverage80: number;
    calibratedCoverage80: number;
    avgIntervalWidthInr: number;
    method: string;
  };
  baselineComparison: {
    formula: string;
    baselineMaeInr: number;
    baselineRmseInr: number;
    baselineR2Inr: number;
    mlMaeInr: number;
    maeImprovementPct: number;
  };
  segmentComparison?: Array<{
    segment: string;
    count: number;
    baselineMaeInr: number;
    mlMaeInr: number;
    winner: string;
  }>;
  topFeatureImportances: Array<{
    feature: string;
    importance: number;
  }>;
  simulationAssumptions?: string[];
  syntheticNote: string;
}

export default function TrustPage() {
  const { lang, t } = useLang();
  const tp = t.trustPage;

  const [metrics, setMetrics] = useState<MetricsJson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/model/metrics.json")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load metrics.json");
        return res.json();
      })
      .then((data: MetricsJson) => {
        if (active) {
          setMetrics(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Synthetic Dataset Banner */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-semibold text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <span>{tp.syntheticBanner}</span>
      </div>

      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200">
          <ShieldCheck className="h-4 w-4" />
          <span>{tp.badge}</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {tp.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
          {tp.subtitle}
        </p>
      </div>

      {/* Model Card Section */}
      <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-[#0F766E]" />
            <h2 className="text-xl font-bold text-slate-900">
              {tp.modelCardTitle}
            </h2>
          </div>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
            {tp.syntheticBanner}
          </span>
        </div>

        {loading && (
          <div className="grid gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-slate-100"
              />
            ))}
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700">
            Unable to load /model/metrics.json.
          </p>
        )}

        {metrics && (
          <>
            {/* Headline Metrics Grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
                <p className="text-xs font-semibold text-[#0F766E]">
                  {tp.maeLabel}
                </p>
                <p className="mt-1.5 text-2xl font-black text-slate-900">
                  {formatInr(metrics.maeInr)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-600">
                  {tp.rmseLabel}
                </p>
                <p className="mt-1.5 text-2xl font-black text-slate-900">
                  {formatInr(metrics.rmseInr)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-600">
                  {tp.r2InrLabel}
                </p>
                <p className="mt-1.5 text-2xl font-black text-[#0F766E]">
                  {metrics.r2Inr.toFixed(4)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-600">
                  {tp.r2LogLabel}
                </p>
                <p className="mt-1.5 text-2xl font-black text-[#0F766E]">
                  {metrics.r2Log.toFixed(4)}
                </p>
              </div>
            </div>

            {/* Architecture, Split & Baseline Comparison */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Architecture & Split */}
              <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Database className="h-4 w-4 text-[#0F766E]" />
                  <span>
                    {tp.modelTypeLabel} & {tp.datasetSplitLabel}
                  </span>
                </div>

                <dl className="space-y-2.5 text-xs sm:text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">{tp.modelTypeLabel}</dt>
                    <dd className="font-bold text-slate-900">
                      {metrics.modelType} ({metrics.targetTransform})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">{tp.trainRowsLabel}</dt>
                    <dd className="font-bold text-slate-900">
                      {metrics.trainRows.toLocaleString("en-IN")}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-600">{tp.testRowsLabel}</dt>
                    <dd className="font-bold text-slate-900">
                      {metrics.testRows.toLocaleString("en-IN")}
                    </dd>
                  </div>
                  <div className="border-t border-slate-200 pt-2">
                    <dt className="text-slate-600 font-semibold mb-1.5">
                      {tp.hyperparamsLabel}
                    </dt>
                    <dd className="flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                        n_estimators={metrics.hyperparameters.n_estimators}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                        max_depth={metrics.hyperparameters.max_depth}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                        lr={metrics.hyperparameters.learning_rate}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 font-mono font-semibold text-slate-800 ring-1 ring-slate-200">
                        subsample={metrics.hyperparameters.subsample}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Baseline vs ML Comparison */}
              <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Scale className="h-4 w-4 text-[#0F766E]" />
                  <span>{tp.baselineTitle}</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      {tp.baselineFormulaLabel}
                    </span>
                    <span className="mt-1 block text-lg font-extrabold text-slate-900">
                      {formatInr(metrics.baselineComparison.baselineMaeInr)}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      R² {metrics.baselineComparison.baselineR2Inr.toFixed(4)}
                    </span>
                  </div>

                  <div className="rounded-xl bg-white p-3.5 ring-1 ring-teal-200">
                    <span className="block text-[11px] font-semibold text-[#0F766E]">
                      {tp.mlModelMaeLabel}
                    </span>
                    <span className="mt-1 block text-lg font-extrabold text-[#0F766E]">
                      {formatInr(metrics.baselineComparison.mlMaeInr)}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      R² {metrics.r2Inr.toFixed(4)}
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-600">
                  {tp.baselineExplain}
                </p>

                {metrics.intervalCalibration && (
                  <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        {tp.intervalCoverageLabel} (P10–P90)
                      </span>
                      <span className="mt-0.5 block text-base font-extrabold text-[#0F766E]">
                        {(
                          metrics.intervalCalibration.calibratedCoverage80 * 100
                        ).toFixed(1)}
                        %
                      </span>
                    </div>
                    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        {tp.intervalWidthLabel}
                      </span>
                      <span className="mt-0.5 block text-base font-extrabold text-slate-900">
                        {formatInr(
                          metrics.intervalCalibration.avgIntervalWidthInr
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Segment Comparison Table */}
            {metrics.segmentComparison &&
              metrics.segmentComparison.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-base font-bold text-slate-900">
                    {tp.segmentsTitle}
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5">Segment</th>
                          <th className="px-3 py-2.5 text-right">n</th>
                          <th className="px-3 py-2.5 text-right">
                            {tp.baselineFormulaLabel}
                          </th>
                          <th className="px-3 py-2.5 text-right">
                            {tp.mlModelMaeLabel}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {metrics.segmentComparison.map((seg) => (
                          <tr key={seg.segment}>
                            <td className="px-4 py-2.5 font-semibold text-slate-800">
                              {seg.segment}
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-500">
                              {seg.count}
                            </td>
                            <td className="px-3 py-2.5 text-right font-medium text-slate-700">
                              {formatInr(seg.baselineMaeInr)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-[#0F766E]">
                              {formatInr(seg.mlMaeInr)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            {/* Simulation Assumptions List */}
            <div className="space-y-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-5">
              <h3 className="text-sm font-bold text-slate-900">
                {tp.assumptionsTitle}
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700">
                {(lang === "hi"
                  ? tp.assumptionsHiFallback
                  : metrics.simulationAssumptions ?? tp.assumptionsHiFallback
                ).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            {/* Top 8 Feature Importances */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#0F766E]" />
                <h3 className="text-base font-bold text-slate-900">
                  {tp.topFeaturesTitle}
                </h3>
              </div>
              <p className="text-xs text-slate-600">{tp.topFeaturesSub}</p>

              <div className="grid gap-3 sm:grid-cols-2">
                {metrics.topFeatureImportances.slice(0, 8).map((item) => {
                  const pct = Math.round(item.importance * 1000) / 10;
                  return (
                    <div
                      key={item.feature}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-slate-800">
                          {item.feature}
                        </span>
                        <span className="font-bold text-[#0F766E]">
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-[#0F766E]"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      {/* Responsible AI & Privacy Safeguards */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {tp.safeguardsTitle}
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {tp.safeguards.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
