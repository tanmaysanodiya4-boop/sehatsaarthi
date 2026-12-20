"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  HelpCircle,
  Lock,
  Plus,
  ReceiptText,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { getAllTreatments } from "@/lib/data";
import { useLang } from "@/lib/i18n";
import { extractTextFromFile, type OcrLanguage } from "@/lib/ocr";
import {
  parseBillText,
  SYNTHETIC_SAMPLE_BILLS,
  type BillCategory,
  type ParsedLineItem,
  type SyntheticBillSample,
} from "@/lib/billParser";
import { analyzeBill, type LineFlagSeverity } from "@/lib/billAnalyzer";
import type { City, HospitalType, RoomType } from "@/lib/types";
import { TreatmentPicker } from "@/components/TreatmentPicker";
import { FairPriceGauge } from "@/components/FairPriceGauge";
import { formatInr } from "@/components/CostCharts";

const CITIES: City[] = ["Bhopal", "Indore", "Jabalpur"];
const HOSPITAL_TYPES: HospitalType[] = ["government", "trust", "private"];
const ROOM_TYPES: RoomType[] = ["general", "semi-private", "private"];
const BILL_CATEGORIES: BillCategory[] = [
  "consultation",
  "diagnostics",
  "room",
  "procedure",
  "medicines",
  "followUp",
  "misc",
];

const STATUS_BADGE_CLASSES: Record<LineFlagSeverity, string> = {
  ok: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-900 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
};

function BillCheckContent() {
  const { lang, t } = useLang();
  const bc = t.billCheckPage;
  const cp = t.costPage;
  const searchParams = useSearchParams();
  const sampleParam = searchParams.get("sample");

  const treatments = useMemo(() => getAllTreatments(), []);

  // Benchmark context
  const [treatmentId, setTreatmentId] = useState<string>("trt-04");
  const [city, setCity] = useState<City>("Bhopal");
  const [hospitalType, setHospitalType] = useState<HospitalType>("private");
  const [roomType, setRoomType] = useState<RoomType>("semi-private");

  // Input mode & OCR state
  const [inputMode, setInputMode] = useState<"upload" | "paste">("upload");
  const [ocrLang, setOcrLang] = useState<OcrLanguage>("eng+hin");
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrStatusText, setOcrStatusText] = useState<string>("");
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string>("");

  // Editable parsed items
  const [items, setItems] = useState<ParsedLineItem[]>([]);
  const [statedTotal, setStatedTotal] = useState<number | undefined>(undefined);

  // Optional Gemini summary rewrite
  const [polishedSummary, setPolishedSummary] = useState<string | null>(null);
  const [polishing, setPolishing] = useState(false);

  const analysis = useMemo(() => {
    if (items.length === 0) return null;
    return analyzeBill({
      items,
      treatmentId,
      city,
      hospitalType,
      roomType,
      statedTotal,
    });
  }, [items, treatmentId, city, hospitalType, roomType, statedTotal]);

  useEffect(() => {
    setPolishedSummary(null);
  }, [analysis?.fairPriceScore, analysis?.totalBilled, lang]);

  useEffect(() => {
    if (!sampleParam) return;
    const match = SYNTHETIC_SAMPLE_BILLS.find((s) => s.id === sampleParam);
    if (match) {
      setOcrError(null);
      setTreatmentId(match.treatmentId);
      setCity(match.city);
      setHospitalType(match.hospitalType);
      setRoomType(match.roomType);
      setRawText(match.rawText);
      const parsed = parseBillText(match.rawText);
      setItems(parsed.items);
      setStatedTotal(parsed.statedTotal);
    }
  }, [sampleParam]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setOcrError(null);
    setOcrProgress(0);
    setOcrStatusText(bc.ocrProgressLabel);

    try {
      const res = await extractTextFromFile(file, {
        lang: ocrLang,
        onProgress: (pct, status) => {
          setOcrProgress(pct);
          setOcrStatusText(`${bc.ocrProgressLabel} (${status})`);
        },
      });

      if (!res.text) {
        setOcrError(
          "No readable text found in that file. You can paste lines manually below."
        );
      } else {
        setRawText(res.text);
        const parsed = parseBillText(res.text);
        setItems(parsed.items);
        setStatedTotal(parsed.statedTotal);
        if (parsed.items.length === 0) {
          setInputMode("paste");
          setOcrError(
            "OCR extracted text, but no amount lines matched automatically. Review or add lines manually."
          );
        }
      }
    } catch (err) {
      setOcrError(
        err instanceof Error ? err.message : "Unable to read uploaded file."
      );
    } finally {
      setOcrProgress(null);
      e.target.value = "";
    }
  };

  const handleParsePaste = () => {
    setOcrError(null);
    const parsed = parseBillText(rawText);
    setItems(parsed.items);
    setStatedTotal(parsed.statedTotal);
    if (parsed.items.length === 0) {
      setOcrError(
        "No priced line items detected. Format lines like 'Room Rent - Rs 18,000' or add rows directly."
      );
    }
  };

  const handleLoadSample = (sample: SyntheticBillSample) => {
    setOcrError(null);
    setTreatmentId(sample.treatmentId);
    setCity(sample.city);
    setHospitalType(sample.hospitalType);
    setRoomType(sample.roomType);
    setRawText(sample.rawText);
    const parsed = parseBillText(sample.rawText);
    setItems(parsed.items);
    setStatedTotal(parsed.statedTotal);
  };

  const updateItem = (
    id: string,
    patch: Partial<Omit<ParsedLineItem, "id">>
  ) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const addEmptyItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `line-custom-${Date.now()}`,
        description: "New Bill Item",
        quantity: 1,
        amount: 1000,
        category: "misc",
      },
    ]);
  };

  const handlePolishSummary = async () => {
    if (!analysis || polishing) return;
    setPolishing(true);
    const fallback = lang === "hi" ? analysis.summaryHi : analysis.summaryEn;
    try {
      const res = await fetch("/api/bill-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          fallbackSummary: fallback,
          metrics: {
            fairPriceScore: analysis.fairPriceScore,
            totalBilled: analysis.totalBilled,
            expectedBenchmarkHigh: analysis.expectedBenchmarkHigh,
            overchargeLow: analysis.estimatedOvercharge.low,
            overchargeHigh: analysis.estimatedOvercharge.high,
            redFlags: analysis.flagCounts.red,
            amberFlags: analysis.flagCounts.amber,
            duplicates: analysis.flagCounts.duplicates,
            miscExcess: analysis.flagCounts.miscExcess,
            medicinesExcess: analysis.flagCounts.medicinesExcess,
          },
        }),
      });
      const json = (await res.json()) as { summary?: string };
      setPolishedSummary(json.summary || fallback);
    } catch {
      setPolishedSummary(fallback);
    } finally {
      setPolishing(false);
    }
  };

  const scoreTierLabel = !analysis
    ? ""
    : analysis.fairPriceScore >= 75
    ? bc.scoreTiers.good
    : analysis.fairPriceScore >= 45
    ? bc.scoreTiers.moderate
    : bc.scoreTiers.flagged;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header + Privacy Badge */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200">
          <Lock className="h-3.5 w-3.5" />
          <span>{bc.badge}</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {bc.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
          {bc.subtitle}
        </p>

        <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200/70">
          <Lock className="h-4 w-4 shrink-0 text-[#0F766E]" />
          <span>{bc.privacyNote}</span>
        </div>
      </div>

      {/* Benchmark Context + Sample Bills + Input Area */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Benchmark Context */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900">
            {bc.contextTitle}
          </h2>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              {cp.treatmentLabel}
            </label>
            <TreatmentPicker
              treatments={treatments}
              value={treatmentId}
              onChange={setTreatmentId}
              searchPlaceholder={cp.treatmentSearchPlaceholder}
              emptyLabel={cp.noTreatmentMatch}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCity(c)}
                className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold ${
                  city === c
                    ? "border-[#0F766E] bg-[#0F766E] text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {cp.cities[c]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {HOSPITAL_TYPES.map((ht) => (
              <button
                key={ht}
                type="button"
                onClick={() => setHospitalType(ht)}
                className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold ${
                  hospitalType === ht
                    ? "border-[#0F766E] bg-[#0F766E] text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {cp.hospitalTypes[ht]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {ROOM_TYPES.map((rt) => (
              <button
                key={rt}
                type="button"
                onClick={() => setRoomType(rt)}
                className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold ${
                  roomType === rt
                    ? "border-[#0F766E] bg-teal-50 text-[#0F766E] ring-1 ring-[#0F766E]"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                {cp.roomTypes[rt]}
              </button>
            ))}
          </div>

          {/* 1-Click Synthetic Sample Bills */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {bc.loadSampleLabel}
            </p>
            <div className="grid gap-2">
              {SYNTHETIC_SAMPLE_BILLS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleLoadSample(sample)}
                  className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-bold transition-colors ${
                    sample.id === "fair"
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100"
                      : "border-red-200 bg-red-50/70 text-red-900 hover:bg-red-100"
                  }`}
                >
                  <span>{lang === "hi" ? sample.labelHi : sample.labelEn}</span>
                  <FileText className="h-4 w-4 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Upload (Tesseract.js) or Paste Input */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setInputMode("upload")}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors ${
                  inputMode === "upload"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                {bc.uploadTab}
              </button>
              <button
                type="button"
                onClick={() => setInputMode("paste")}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors ${
                  inputMode === "paste"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                {bc.pasteTab}
              </button>
            </div>

            {inputMode === "upload" && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-500">
                  {bc.ocrLangLabel}:
                </span>
                <select
                  value={ocrLang}
                  onChange={(e) => setOcrLang(e.target.value as OcrLanguage)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                >
                  <option value="eng+hin">EN + हिंदी</option>
                  <option value="eng">English</option>
                  <option value="hin">हिंदी</option>
                </select>
              </div>
            )}
          </div>

          {inputMode === "upload" ? (
            <label className="flex min-h-[180px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-teal-300 bg-teal-50/40 p-6 text-center transition-colors hover:bg-teal-50">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E] text-white">
                <Upload className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">{bc.dropHint}</p>
              <input
                type="file"
                accept="image/*,.pdf,.txt"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="space-y-3">
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={bc.pastePlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none sm:text-sm"
              />
              <button
                type="button"
                onClick={handleParsePaste}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
              >
                <ReceiptText className="h-4 w-4" />
                <span>{bc.parseBtn}</span>
              </button>
            </div>
          )}

          {ocrProgress !== null && (
            <div className="space-y-1.5 rounded-xl bg-teal-50 p-3.5">
              <div className="flex justify-between text-xs font-semibold text-[#0F766E]">
                <span>{ocrStatusText}</span>
                <span>{ocrProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-teal-100">
                <div
                  className="h-full rounded-full bg-[#0F766E] transition-all"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            </div>
          )}

          {ocrError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
              {ocrError}
            </div>
          )}
        </section>
      </div>

      {/* Editable Parsed Line Items Table */}
      {items.length > 0 ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {bc.editableTitle}
              </h2>
              <p className="text-xs text-slate-500">{bc.editableSub}</p>
            </div>
            <button
              type="button"
              onClick={addEmptyItem}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0F766E] bg-teal-50 px-3.5 py-1.5 text-xs font-bold text-[#0F766E] hover:bg-teal-100"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{bc.addLineBtn}</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">{bc.descCol}</th>
                  <th className="w-40 px-2 py-2.5">{bc.catCol}</th>
                  <th className="w-20 px-2 py-2.5">{bc.qtyCol}</th>
                  <th className="w-32 px-2 py-2.5">{bc.amtCol}</th>
                  <th className="w-12 px-2 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={it.description}
                        onChange={(e) =>
                          updateItem(it.id, { description: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0F766E] focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={it.category}
                        onChange={(e) =>
                          updateItem(it.id, {
                            category: e.target.value as BillCategory,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800"
                      >
                        {BILL_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {bc.categories[cat]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) =>
                          updateItem(it.id, {
                            quantity: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-900"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={0}
                        value={it.amount}
                        onChange={(e) =>
                          updateItem(it.id, {
                            amount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeItem(it.id)}
                        aria-label="Remove line"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-medium text-slate-600">
          {bc.emptyItemsTitle}
        </div>
      )}

      {/* Analysis Output */}
      {analysis && (
        <div className="space-y-6">
          {/* Top Summary Grid: Gauge + Overcharge Range + Summary */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-4">
              <FairPriceGauge
                score={analysis.fairPriceScore}
                label={bc.scoreLabel}
                tierLabel={scoreTierLabel}
              />
            </section>

            <section className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-8">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {bc.overchargeTitle}
                  </p>
                  <p
                    className={`mt-1.5 text-2xl font-black ${
                      analysis.estimatedOvercharge.high > 0
                        ? "text-red-700"
                        : "text-[#0F766E]"
                    }`}
                  >
                    {analysis.estimatedOvercharge.high > 0
                      ? `${formatInr(analysis.estimatedOvercharge.low)} – ${formatInr(
                          analysis.estimatedOvercharge.high
                        )}`
                      : bc.noOvercharge}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {bc.billedVsBenchmark}
                  </p>
                  <p className="mt-1.5 text-xl font-extrabold text-slate-900">
                    {formatInr(analysis.totalBilled)}{" "}
                    <span className="text-xs font-semibold text-slate-500">
                      vs {formatInr(analysis.expectedBenchmarkHigh)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-teal-200/80 bg-teal-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                    {bc.summaryTitle}
                  </h3>
                  <button
                    type="button"
                    disabled={polishing}
                    onClick={handlePolishSummary}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F766E] ring-1 ring-teal-200 hover:bg-teal-50 disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{polishing ? bc.polishing : bc.polishBtn}</span>
                  </button>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-800">
                  {polishedSummary ??
                    (lang === "hi" ? analysis.summaryHi : analysis.summaryEn)}
                </p>
              </div>
            </section>
          </div>

          {/* Per-Line Status Table */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              {bc.statusCol} — {bc.editableTitle}
            </h2>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {analysis.lineStatuses.map((ls) => {
                const reasons = lang === "hi" ? ls.reasonsHi : ls.reasonsEn;
                return (
                  <div
                    key={ls.item.id}
                    className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                            STATUS_BADGE_CLASSES[ls.status]
                          }`}
                        >
                          {ls.status === "ok" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <ShieldAlert className="h-3 w-3" />
                          )}
                          {bc.statusBadges[ls.status]}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {bc.categories[ls.item.category]}
                        </span>
                      </div>

                      <p className="text-sm font-bold text-slate-900">
                        {ls.item.description}
                      </p>

                      {reasons.length > 0 && (
                        <ul className="list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                          {reasons.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="shrink-0 text-left sm:text-right">
                      <span className="text-base font-extrabold text-slate-900">
                        {formatInr(ls.item.amount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 5 Questions to Ask the Hospital */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-[#0F766E]" />
              <h2 className="text-base font-bold text-slate-900">
                {bc.questionsTitle}
              </h2>
            </div>

            <ol className="mt-4 space-y-2.5">
              {analysis.questionsToAsk.map((q, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-800"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-xs font-bold text-white">
                    {idx + 1}
                  </span>
                  <span>{lang === "hi" ? q.hi : q.en}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      {/* Disclaimers */}
      <div
        role="note"
        className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs font-medium text-amber-900"
      >
        <div className="flex items-center gap-2 font-bold">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>INDICATIVE AUDIT NOTICE</span>
        </div>
        <ul className="list-disc space-y-1 pl-5">
          {bc.disclaimers.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function BillCheckPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
      }
    >
      <BillCheckContent />
    </Suspense>
  );
}
