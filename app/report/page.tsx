"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Building2,
  CheckCircle2,
  FileHeart,
  FileText,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { extractTextFromFile, type OcrLanguage } from "@/lib/ocr";
import {
  analyzeReport,
  parseReportText,
  SYNTHETIC_REPORT_SAMPLES,
  type ParsedReportItem,
  type SyntheticReportSample,
  type ValueStatus,
} from "@/lib/reportParser";
import { usePlans } from "@/lib/planStore";
import { getAllTreatments } from "@/lib/data";

const STATUS_BADGE_CLASSES: Record<ValueStatus, string> = {
  normal: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  borderline: "bg-amber-50 text-amber-900 ring-amber-200",
  high: "bg-orange-50 text-orange-800 ring-orange-200",
  low: "bg-orange-50 text-orange-800 ring-orange-200",
  critical: "bg-red-100 text-red-800 ring-red-300",
};

const ROW_BG_CLASSES: Record<ValueStatus, string> = {
  normal: "",
  borderline: "bg-amber-50/40",
  high: "bg-orange-50/40",
  low: "bg-orange-50/40",
  critical: "bg-red-50/70",
};

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function ReportSummarizerPage() {
  const { lang, t } = useLang();
  const rp = t.reportPage;
  const bc = t.billCheckPage;

  const { plans, addCheckpoint, createPlan } = usePlans();

  const [inputMode, setInputMode] = useState<"upload" | "paste">("upload");
  const [ocrLang, setOcrLang] = useState<OcrLanguage>("eng+hin");
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrStatusText, setOcrStatusText] = useState<string>("");
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string>("");

  const [items, setItems] = useState<ParsedReportItem[]>([]);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [simplifying, setSimplifying] = useState(false);
  const [planSaved, setPlanSaved] = useState(false);

  const analysis = useMemo(() => {
    if (items.length === 0) return null;
    return analyzeReport(items, lang);
  }, [items, lang]);

  useEffect(() => {
    setAiSummary(null);
    setPlanSaved(false);
  }, [items, lang]);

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
          "No readable text extracted. Try pasting the report values below."
        );
      } else {
        setRawText(res.text);
        const parsed = parseReportText(res.text);
        setItems(parsed);
        if (parsed.length === 0) {
          setInputMode("paste");
          setOcrError(
            "Text extracted, but no numeric lab lines matched automatically. Adjust text or add rows manually."
          );
        }
      }
    } catch (err) {
      setOcrError(
        err instanceof Error ? err.message : "Failed to read report file."
      );
    } finally {
      setOcrProgress(null);
      e.target.value = "";
    }
  };

  const handleParsePaste = () => {
    setOcrError(null);
    const parsed = parseReportText(rawText);
    setItems(parsed);
    if (parsed.length === 0) {
      setOcrError(
        "No lab test lines recognized. Format lines like 'Hemoglobin (Hb): 10.4 g/dL (12.0 - 16.5)' or add rows below."
      );
    }
  };

  const handleLoadSample = (sample: SyntheticReportSample) => {
    setOcrError(null);
    setRawText(sample.rawText);
    setItems(parseReportText(sample.rawText));
  };

  const updateItem = (
    id: string,
    patch: Partial<Omit<ParsedReportItem, "id">>
  ) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const addEmptyTest = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `rep-custom-${Date.now()}`,
        rawName: "Custom Test",
        normalizedName: "Custom Test",
        value: 0,
        unit: "",
        rangeLow: 0,
        rangeHigh: 100,
        rangeSource: "report",
      },
    ]);
  };

  const handleSimplifyWithAi = async () => {
    if (!analysis || simplifying) return;
    setSimplifying(true);
    const fallback =
      lang === "hi" ? analysis.staticSummaryHi : analysis.staticSummaryEn;

    try {
      const res = await fetch("/api/report-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          fallbackSummary: fallback,
          specialty: analysis.suggestedSpecialty,
          items: analysis.items.map((it) => ({
            name: it.normalizedName,
            status: it.status,
          })),
        }),
      });
      const json = (await res.json()) as { summary?: string };
      setAiSummary(json.summary || fallback);
    } catch {
      setAiSummary(fallback);
    } finally {
      setSimplifying(false);
    }
  };

  const handleSaveFollowUpToPlan = () => {
    if (!analysis) return;

    const flagged = analysis.attentionList
      .slice(0, 3)
      .map((a) => a.normalizedName)
      .join(", ");

    const reviewTitle =
      lang === "hi"
        ? `${analysis.suggestedSpecialty} डॉक्टर से रिपोर्ट समीक्षा`
        : `Doctor review with ${analysis.suggestedSpecialty} for lab report`;

    const repeatTitle =
      lang === "hi"
        ? `3 महीने में दोहराव जांच (${flagged || "फॉलो-अप पैनल"})`
        : `Repeat lab test in 3 months (${flagged || "Follow-up panel"})`;

    if (plans.length > 0) {
      const targetPlan = plans[0];
      addCheckpoint(targetPlan.id, {
        title: reviewTitle,
        dueDate: addDaysIso(3),
        reminderTime: "10:00",
        estimatedCost: 600,
      });
      addCheckpoint(targetPlan.id, {
        title: repeatTitle,
        dueDate: addDaysIso(90),
        reminderTime: "08:30",
        estimatedCost: 1200,
      });
    } else {
      const treatments = getAllTreatments();
      const consultTrt =
        treatments.find(
          (tr) =>
            tr.specialty.toLowerCase() ===
            analysis.suggestedSpecialty.toLowerCase()
        ) ?? treatments[0];

      createPlan({
        treatmentId: consultTrt.id,
        treatmentName: `${consultTrt.name} (Report Follow-up)`,
        city: "Bhopal",
        roomType: "general",
        budget: 2500,
        targetDate: addDaysIso(3),
        checkpoints: [
          {
            id: `chk-${Date.now()}-1`,
            title: reviewTitle,
            dueDate: addDaysIso(3),
            reminderTime: "10:00",
            estimatedCost: 600,
            done: false,
          },
          {
            id: `chk-${Date.now()}-2`,
            title: repeatTitle,
            dueDate: addDaysIso(90),
            reminderTime: "08:30",
            estimatedCost: 1200,
            done: false,
          },
        ],
        expenses: [],
      });
    }

    setPlanSaved(true);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header + Privacy Note */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3.5 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200">
          <Lock className="h-3.5 w-3.5" />
          <span>{rp.badge}</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {rp.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
          {rp.subtitle}
        </p>
        <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200/70">
          <Lock className="h-4 w-4 shrink-0 text-[#0F766E]" />
          <span>{rp.privacyNote}</span>
        </div>
      </div>

      {/* Input Grid: 3 Sample Reports + Upload / Paste */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FileHeart className="h-4 w-4 text-[#0F766E]" />
            <span>{rp.loadSampleLabel}</span>
          </div>

          <div className="space-y-2.5">
            {SYNTHETIC_REPORT_SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleLoadSample(sample)}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-teal-200/80 bg-teal-50/40 px-4 py-2.5 text-left text-xs font-bold text-slate-800 transition-colors hover:bg-teal-50"
              >
                <span>{lang === "hi" ? sample.labelHi : sample.labelEn}</span>
                <FileText className="h-4 w-4 shrink-0 text-[#0F766E]" />
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setInputMode("upload")}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold ${
                  inputMode === "upload"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                {rp.uploadTab}
              </button>
              <button
                type="button"
                onClick={() => setInputMode("paste")}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold ${
                  inputMode === "paste"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                {rp.pasteTab}
              </button>
            </div>

            {inputMode === "upload" && (
              <select
                value={ocrLang}
                onChange={(e) => setOcrLang(e.target.value as OcrLanguage)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="eng+hin">OCR: EN + हिंदी</option>
                <option value="eng">OCR: English</option>
                <option value="hin">OCR: हिंदी</option>
              </select>
            )}
          </div>

          {inputMode === "upload" ? (
            <label className="flex min-h-[160px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-teal-300 bg-teal-50/40 p-6 text-center hover:bg-teal-50">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E] text-white">
                <Upload className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">{rp.dropHint}</p>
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
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Hemoglobin (Hb): 10.4 g/dL (12.0 - 16.5)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none sm:text-sm"
              />
              <button
                type="button"
                onClick={handleParsePaste}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
              >
                <span>{rp.parseBtn}</span>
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
                  className="h-full rounded-full bg-[#0F766E]"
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

      {/* Critical Value Banner */}
      {analysis?.hasCritical && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border-2 border-red-500 bg-red-600 p-5 text-white shadow-md sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-base font-extrabold sm:text-lg">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <span>{rp.criticalBannerTitle}</span>
            </div>
            <p className="text-xs font-medium text-red-100 sm:text-sm">
              {rp.criticalBannerDesc}
            </p>
          </div>
          <Link
            href={`/hospitals?specialty=${encodeURIComponent(
              analysis.suggestedSpecialty
            )}`}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-red-700 hover:bg-red-50"
          >
            <Building2 className="h-4 w-4" />
            <span>{rp.findHospitalsBtn}</span>
          </Link>
        </div>
      )}

      {/* Editable Color-Coded Results Table */}
      {analysis ? (
        <>
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {rp.editableTitle}
                </h2>
                <p className="text-xs text-slate-500">{rp.editableSub}</p>
              </div>
              <button
                type="button"
                onClick={addEmptyTest}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0F766E] bg-teal-50 px-3.5 py-1.5 text-xs font-bold text-[#0F766E]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{rp.addRowBtn}</span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">{rp.testCol}</th>
                    <th className="w-24 px-2 py-2.5">{rp.valueCol}</th>
                    <th className="w-24 px-2 py-2.5">{rp.unitCol}</th>
                    <th className="w-44 px-2 py-2.5">{rp.rangeCol}</th>
                    <th className="w-32 px-2 py-2.5">{rp.statusCol}</th>
                    <th className="w-10 px-2 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analysis.items.map((row) => (
                    <tr key={row.id} className={ROW_BG_CLASSES[row.status]}>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={row.normalizedName}
                          onChange={(e) =>
                            updateItem(row.id, {
                              normalizedName: e.target.value,
                              rawName: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="any"
                          value={row.value}
                          onChange={(e) =>
                            updateItem(row.id, {
                              value: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold text-slate-900"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={row.unit}
                          onChange={(e) =>
                            updateItem(row.id, { unit: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="any"
                            value={row.rangeLow ?? ""}
                            onChange={(e) =>
                              updateItem(row.id, {
                                rangeLow:
                                  e.target.value === ""
                                    ? undefined
                                    : Number(e.target.value),
                              })
                            }
                            className="w-16 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs"
                          />
                          <span className="text-slate-400">–</span>
                          <input
                            type="number"
                            step="any"
                            value={row.rangeHigh ?? ""}
                            onChange={(e) =>
                              updateItem(row.id, {
                                rangeHigh:
                                  e.target.value === ""
                                    ? undefined
                                    : Number(e.target.value),
                              })
                            }
                            className="w-16 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs"
                          />
                        </div>
                        <span className="mt-0.5 block text-[10px] text-slate-500">
                          {row.rangeSource === "report"
                            ? rp.rangeSourceReport
                            : rp.rangeSourceAdult}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${
                            STATUS_BADGE_CLASSES[row.status]
                          }`}
                        >
                          {row.status === "normal" && (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          {rp.statusLabels[row.status]}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeItem(row.id)}
                          aria-label="Remove test"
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

          {/* Summary, Attention List & Next Actions */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: What Needs Attention (Sorted by Severity) */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
              <h2 className="text-base font-bold text-slate-900">
                {rp.attentionTitle} ({analysis.attentionList.length})
              </h2>

              {analysis.attentionList.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>{rp.allNormalMsg}</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {analysis.attentionList.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                              STATUS_BADGE_CLASSES[item.status]
                            }`}
                          >
                            {rp.statusLabels[item.status]}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {item.normalizedName}
                          </span>
                        </div>
                        <span className="text-sm font-extrabold text-slate-900">
                          {item.value} {item.unit}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-700">
                        {lang === "hi" ? item.explanationHi : item.explanationEn}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Right: Plain-Language Summary + Specialty + Save to My Plan */}
            <div className="space-y-6 lg:col-span-5">
              <section className="space-y-3 rounded-2xl border border-teal-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    {rp.summaryTitle}
                  </h2>
                  <button
                    type="button"
                    disabled={simplifying}
                    onClick={handleSimplifyWithAi}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-[#0F766E] ring-1 ring-teal-200 hover:bg-teal-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{simplifying ? rp.simplifying : rp.simplifyBtn}</span>
                  </button>
                </div>

                <p className="text-sm leading-relaxed text-slate-700">
                  {aiSummary ??
                    (lang === "hi"
                      ? analysis.staticSummaryHi
                      : analysis.staticSummaryEn)}
                </p>

                <div className="border-t border-slate-100 pt-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {rp.specialtyTitle}
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-[#0F766E]">
                    {analysis.suggestedSpecialty}
                  </p>

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Link
                      href={`/hospitals?specialty=${encodeURIComponent(
                        analysis.suggestedSpecialty
                      )}`}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
                    >
                      <Building2 className="h-4 w-4" />
                      <span>{rp.findHospitalsBtn}</span>
                    </Link>
                    <Link
                      href="/assistant"
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                    >
                      <Stethoscope className="h-4 w-4 text-[#0F766E]" />
                      <span>{rp.askAssistantBtn}</span>
                    </Link>
                  </div>
                </div>
              </section>

              <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <button
                  type="button"
                  onClick={handleSaveFollowUpToPlan}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0F766E] bg-teal-50/70 px-4 py-2.5 text-xs font-bold text-[#0F766E] hover:bg-teal-100"
                >
                  {planSaved ? (
                    <BookmarkCheck className="h-4 w-4" />
                  ) : (
                    <BookmarkPlus className="h-4 w-4" />
                  )}
                  <span>{rp.savePlanBtn}</span>
                </button>

                {planSaved && (
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                    <span>{rp.savedPlanMsg}</span>
                    <Link
                      href="/plan"
                      className="inline-flex items-center gap-1 font-bold underline"
                    >
                      <span>{rp.openPlanLink}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-medium text-slate-600">
          {rp.emptyTitle}
        </div>
      )}

      {/* Disclaimers */}
      <div
        role="note"
        className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs font-medium text-amber-900"
      >
        <div className="flex items-center gap-2 font-bold">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>MEDICAL GUIDANCE DISCLAIMER</span>
        </div>
        <ul className="list-disc space-y-1 pl-5">
          {rp.disclaimers.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
