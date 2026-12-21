"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Building2,
  CalendarClock,
  CheckCircle2,
  FileHeart,
  HelpCircle,
  IndianRupee,
  Plus,
  ReceiptText,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { getAllTreatments } from "@/lib/data";
import { extractTextFromFile, type OcrLanguage } from "@/lib/ocr";
import {
  analyzeReport,
  parseReportTextDetailed,
  SYNTHETIC_REPORT_SAMPLES,
  type ParsedReportItem,
  type ValueStatus,
} from "@/lib/reportParser";
import {
  parseBillText,
  SYNTHETIC_SAMPLE_BILLS,
  type BillCategory,
  type ParsedLineItem,
} from "@/lib/billParser";
import { analyzeBill, type LineFlagSeverity } from "@/lib/billAnalyzer";
import { useSituation } from "@/lib/situation";
import { useLocation } from "@/lib/locationProvider";
import { useAppointments } from "@/lib/appointments";
import { SituationBar } from "@/components/SituationBar";
import { ScanInputPanel } from "@/components/ScanInputPanel";
import { FairPriceGauge } from "@/components/FairPriceGauge";
import { formatInr } from "@/components/CostCharts";

type ScanMode = "report" | "bill";

const REPORT_BADGES: Record<ValueStatus, string> = {
  normal: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  borderline: "bg-amber-50 text-amber-900 ring-amber-200",
  high: "bg-orange-50 text-orange-800 ring-orange-200",
  low: "bg-orange-50 text-orange-800 ring-orange-200",
  critical: "bg-red-100 text-red-800 ring-red-300",
};

const BILL_BADGES: Record<LineFlagSeverity, string> = {
  ok: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-900 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
};

const BILL_CATEGORIES: BillCategory[] = [
  "consultation",
  "diagnostics",
  "room",
  "procedure",
  "medicines",
  "followUp",
  "misc",
];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function ScanContent() {
  const { lang, t } = useLang();
  const rp = t.reportPage;
  const bc = t.billCheckPage;
  const router = useRouter();
  const searchParams = useSearchParams();

  const { situation, updateSituation } = useSituation();
  const sharedLoc = useLocation();
  const { addAppointment } = useAppointments();

  const urlMode = searchParams.get("mode");
  const urlSample = searchParams.get("sample");
  const [mode, setMode] = useState<ScanMode>(
    urlMode === "bill" ? "bill" : "report"
  );

  useEffect(() => {
    if (urlMode === "bill" || urlMode === "report") {
      setMode(urlMode);
    }
  }, [urlMode]);

  const switchMode = (next: ScanMode) => {
    setMode(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("mode", next);
    router.replace(`/scan?${params.toString()}`, { scroll: false });
  };

  // Shared OCR / Input states
  const [inputMode, setInputMode] = useState<"upload" | "paste">("upload");
  const [ocrLang, setOcrLang] = useState<OcrLanguage>("eng+hin");
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrStatusText, setOcrStatusText] = useState<string>("");
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string>("");

  // Medical Report mode states
  const [reportItems, setReportItems] = useState<ParsedReportItem[]>([]);
  const [unreadableLines, setUnreadableLines] = useState<string[]>([]);
  const [reportSummary, setReportSummary] = useState<string | null>(null);
  const [simplifyingReport, setSimplifyingReport] = useState(false);
  const [followUpSaved, setFollowUpSaved] = useState(false);
  const [doctors, setDoctors] = useState<
    Array<{
      doctorId: string;
      displayName: string;
      specialty: string;
      qualification: string;
      feeMin: number;
      feeMax: number;
      facilityName: string;
      cityName: string;
      distanceKm: number;
    }>
  >([]);

  // Hospital Bill mode states
  const [billItems, setBillItems] = useState<ParsedLineItem[]>([]);
  const [statedTotal, setStatedTotal] = useState<number | undefined>(undefined);
  const [billSummary, setBillSummary] = useState<string | null>(null);
  const [simplifyingBill, setSimplifyingBill] = useState(false);

  // Support ?mode=bill&sample=inflated deep links cleanly
  useEffect(() => {
    if (mode === "bill" && urlSample) {
      const s = SYNTHETIC_SAMPLE_BILLS.find((x) => x.id === urlSample);
      if (s) {
        updateSituation({
          treatmentId: s.treatmentId,
          city: s.city,
          hospitalType: s.hospitalType,
          roomType: s.roomType,
        });
        setRawText(s.rawText);
        const parsed = parseBillText(s.rawText);
        setBillItems(parsed.items);
        setStatedTotal(parsed.statedTotal);
        setInputMode("paste");
      }
    }
  }, [mode, urlSample, updateSituation]);

  const reportAnalysis = useMemo(() => {
    if (reportItems.length === 0) return null;
    return analyzeReport(reportItems, lang);
  }, [reportItems, lang]);

  const billAnalysis = useMemo(() => {
    if (billItems.length === 0) return null;
    return analyzeBill({
      items: billItems,
      treatmentId: situation.treatmentId,
      city: situation.city,
      hospitalType: situation.hospitalType,
      roomType: situation.roomType,
      statedTotal,
    });
  }, [
    billItems,
    situation.treatmentId,
    situation.city,
    situation.hospitalType,
    situation.roomType,
    statedTotal,
  ]);

  useEffect(() => {
    if (mode !== "report" || !reportAnalysis?.suggestedSpecialty) return;
    const qs = new URLSearchParams({
      specialty: reportAnalysis.suggestedSpecialty,
      city: situation.city,
      lat: String(sharedLoc.coords.lat),
      lng: String(sharedLoc.coords.lng),
    });
    fetch(`/api/report/doctors?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.doctors) setDoctors(json.doctors);
      })
      .catch(() => {});
  }, [mode, reportAnalysis?.suggestedSpecialty, situation.city, sharedLoc.coords]);

  const parseActiveText = (txt: string) => {
    if (mode === "report") {
      const detailed = parseReportTextDetailed(txt);
      setReportItems(detailed.items);
      setUnreadableLines(detailed.unreadableLines);
      setReportSummary(null);
      setFollowUpSaved(false);
    } else {
      const parsed = parseBillText(txt);
      setBillItems(parsed.items);
      setStatedTotal(parsed.statedTotal);
      setBillSummary(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrError(null);
    setOcrProgress(0);
    setOcrConfidence(null);
    setOcrStatusText(bc.ocrProgressLabel);

    try {
      const res = await extractTextFromFile(file, {
        lang: ocrLang,
        onProgress: (pct, status) => {
          setOcrProgress(pct);
          setOcrStatusText(status);
        },
      });
      setRawText(res.text);
      setOcrConfidence(res.confidence);
      parseActiveText(res.text);
    } catch (err) {
      setOcrError(
        err instanceof Error ? err.message : "Could not read file locally."
      );
    } finally {
      setOcrProgress(null);
    }
  };

  const handleLoadSample = (id: string) => {
    setOcrError(null);
    setOcrConfidence(null);
    if (mode === "report") {
      const s = SYNTHETIC_REPORT_SAMPLES.find((x) => x.id === id);
      if (!s) return;
      setRawText(s.rawText);
      parseActiveText(s.rawText);
      setInputMode("paste");
    } else {
      const s = SYNTHETIC_SAMPLE_BILLS.find((x) => x.id === id);
      if (!s) return;
      updateSituation({
        treatmentId: s.treatmentId,
        city: s.city,
        hospitalType: s.hospitalType,
        roomType: s.roomType,
      });
      setRawText(s.rawText);
      const parsed = parseBillText(s.rawText);
      setBillItems(parsed.items);
      setStatedTotal(parsed.statedTotal);
      setBillSummary(null);
      setInputMode("paste");
    }
  };

  const handleSimplifyReport = async () => {
    if (!reportAnalysis || simplifyingReport) return;
    setSimplifyingReport(true);
    const fallback = reportAnalysis.staticSummaryEn;
    try {
      const res = await fetch("/api/report-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          fallbackSummary: fallback,
          findings: reportAnalysis.items.map((it) => ({
            testName: it.normalizedName,
            status: it.status,
          })),
        }),
      });
      const json = (await res.json()) as { summary?: string };
      setReportSummary(json.summary || fallback);
    } catch {
      setReportSummary(fallback);
    } finally {
      setSimplifyingReport(false);
    }
  };

  const handlePolishBillSummary = async () => {
    if (!billAnalysis || simplifyingBill) return;
    setSimplifyingBill(true);
    const fallback =
      lang === "hi" ? billAnalysis.summaryHi : billAnalysis.summaryEn;
    try {
      const res = await fetch("/api/bill-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          fallbackSummary: fallback,
          metrics: {
            fairPriceScore: billAnalysis.fairPriceScore,
            totalBilled: billAnalysis.totalBilled,
            expectedBenchmarkHigh: billAnalysis.expectedBenchmarkHigh,
            overchargeLow: billAnalysis.estimatedOvercharge.low,
            overchargeHigh: billAnalysis.estimatedOvercharge.high,
            redFlags: billAnalysis.flagCounts.red,
            amberFlags: billAnalysis.flagCounts.amber,
            duplicates: billAnalysis.flagCounts.duplicates,
            miscExcess: billAnalysis.flagCounts.miscExcess,
            medicinesExcess: billAnalysis.flagCounts.medicinesExcess,
          },
        }),
      });
      const json = (await res.json()) as { summary?: string };
      setBillSummary(json.summary || fallback);
    } catch {
      setBillSummary(fallback);
    } finally {
      setSimplifyingBill(false);
    }
  };

  const handleSaveFollowUp = async () => {
    if (!reportAnalysis) return;
    const due90 = addDaysIso(90);
    const trt =
      getAllTreatments().find(
        (x) => x.id === reportAnalysis.suggestedTreatmentId
      ) ?? getAllTreatments()[0];

    await addAppointment({
      treatmentId: trt.id,
      treatmentName: `${trt.name} — Repeat lab & doctor review`,
      hospitalId: null,
      hospitalName: `${situation.city} Specialist OPD`,
      city: situation.city,
      department: reportAnalysis.suggestedSpecialty,
      budget: 2500,
      appointmentDate: due90,
      time: "09:30",
      note: "Saved from Scan (Medical Report follow-up reminder)",
    });
    setFollowUpSaved(true);
  };

  const sampleOptions =
    mode === "report"
      ? SYNTHETIC_REPORT_SAMPLES.map((s) => ({
          id: s.id,
          label: lang === "hi" ? s.labelHi : s.labelEn,
        }))
      : SYNTHETIC_SAMPLE_BILLS.map((s) => ({
          id: s.id,
          label: lang === "hi" ? s.labelHi : s.labelEn,
          sublabel: `${s.city} · ${s.hospitalType}`,
        }));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Sample Document Privacy Banner (Preserved Safety Rule) */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950 sm:text-sm"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <span>
          {lang === "hi"
            ? "डेमो: कृपया नमूना दस्तावेज़ों का उपयोग करें। वास्तविक मेडिकल रिकॉर्ड या निजी बिल अपलोड न करें।"
            : "Demo: use the sample documents. Do not upload real medical records or personal bills."}
        </span>
      </div>

      {/* Shared Situation Bar (compact in report mode, full in bill mode) */}
      <SituationBar compact={mode === "report"} />

      {/* Header + 2-Mode Switch */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {lang === "hi"
              ? "स्कैन: मेडिकल रिपोर्ट और अस्पताल बिल जांच"
              : "Scan: Medical Report & Hospital Bill Check"}
          </h1>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            {lang === "hi"
              ? "एक ही गोपनीयता-प्रथम स्कैनर में लैब रिपोर्ट या अस्पताल बिल की जांच करें।"
              : "One privacy-first scanner running entirely in your browser."}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Scan mode"
          className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "report"}
            onClick={() => switchMode("report")}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              mode === "report"
                ? "bg-brand-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-white/70"
            }`}
          >
            <FileHeart className="h-4 w-4" />
            <span>{lang === "hi" ? "मेडिकल रिपोर्ट" : "Medical report"}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "bill"}
            onClick={() => switchMode("bill")}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              mode === "bill"
                ? "bg-brand-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-white/70"
            }`}
          >
            <ReceiptText className="h-4 w-4" />
            <span>{lang === "hi" ? "अस्पताल बिल" : "Hospital bill"}</span>
          </button>
        </div>
      </div>

      {/* Shared Upload / OCR / Paste / Sample Input Step */}
      <ScanInputPanel
        inputMode={inputMode}
        onInputModeChange={setInputMode}
        ocrLang={ocrLang}
        onOcrLangChange={setOcrLang}
        ocrProgress={ocrProgress}
        ocrConfidence={ocrConfidence}
        ocrStatusText={ocrStatusText}
        ocrError={ocrError}
        rawText={rawText}
        onRawTextChange={setRawText}
        onParseText={parseActiveText}
        onFileChange={handleFileChange}
        samples={sampleOptions}
        onLoadSample={handleLoadSample}
        pastePlaceholder={
          mode === "report"
            ? lang === "hi"
              ? "लैब रिपोर्ट का टेक्स्ट यहाँ पेस्ट करें (जैसे Hemoglobin: 10.4 g/dL)..."
              : "Paste lab report lines here (e.g. Hemoglobin: 10.4 g/dL)..."
            : bc.pastePlaceholder
        }
        parseButtonLabel={
          mode === "report" ? rp.parseBtn : bc.parseBtn
        }
      />

      {/* MODE A: MEDICAL REPORT */}
      {mode === "report" && reportItems.length > 0 && reportAnalysis && (
        <div className="space-y-6">
          {reportAnalysis.hasCritical && (
            <div className="flex items-start gap-3 rounded-2xl border-2 border-red-500 bg-red-600 p-4 text-white shadow-md">
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" />
              <div>
                <h2 className="text-base font-extrabold">{rp.criticalBannerTitle}</h2>
                <p className="mt-0.5 text-xs text-red-50 sm:text-sm">
                  {rp.criticalBannerDesc}
                </p>
              </div>
            </div>
          )}

          {/* Editable Report Values Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {rp.editableTitle}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setReportItems((prev) => [
                    ...prev,
                    {
                      id: `custom-${Date.now()}`,
                      rawName: "New Test",
                      normalizedName: "Hemoglobin (Hb)",
                      value: 11.2,
                      unit: "g/dL",
                      rangeLow: 12,
                      rangeHigh: 16.5,
                      rangeSource: "indicative-adult",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </button>
            </div>

            {unreadableLines.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Unparsed lines:</strong>{" "}
                {unreadableLines.slice(0, 3).join(" | ")}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Test</th>
                    <th className="px-3 py-2 font-semibold">Value</th>
                    <th className="px-3 py-2 font-semibold">Unit</th>
                    <th className="px-3 py-2 font-semibold">Ref Range</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportAnalysis.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={item.normalizedName}
                          onChange={(e) =>
                            setReportItems((prev) =>
                              prev.map((r) =>
                                r.id === item.id
                                  ? { ...r, normalizedName: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="any"
                          value={item.value}
                          onChange={(e) =>
                            setReportItems((prev) =>
                              prev.map((r) =>
                                r.id === item.id
                                  ? { ...r, value: Number(e.target.value) || 0 }
                                  : r
                              )
                            )
                          }
                          className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold"
                        />
                      </td>
                      <td className="px-2 py-2 text-xs text-slate-600">
                        {item.unit}
                      </td>
                      <td className="px-2 py-2 text-xs text-slate-600">
                        {item.rangeLow ?? "—"} – {item.rangeHigh ?? "—"}
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ring-1 ${
                            REPORT_BADGES[item.status]
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            setReportItems((prev) =>
                              prev.filter((r) => r.id !== item.id)
                            )
                          }
                          aria-label="Remove row"
                          className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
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

          {/* Plain-language Summary + Attention List (No medicine names/doses) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {rp.attentionTitle}
              </h2>
              <button
                type="button"
                onClick={handleSimplifyReport}
                disabled={simplifyingReport}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{rp.simplifyBtn}</span>
              </button>
            </div>

            <p className="rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-800 sm:text-sm">
              {reportSummary ||
                (lang === "hi"
                  ? reportAnalysis.staticSummaryHi
                  : reportAnalysis.staticSummaryEn)}
            </p>

            {reportAnalysis.attentionList.length > 0 && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {reportAnalysis.attentionList.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-slate-200 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        {f.normalizedName}: {f.value} {f.unit}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${
                          REPORT_BADGES[f.status]
                        }`}
                      >
                        {f.status}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      {lang === "hi" ? f.explanationHi : f.explanationEn}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Next Actions: Find Care, Doctors, Cost, Appointments */}
            <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
              <Link
                href={`/find-care?specialty=${encodeURIComponent(
                  reportAnalysis.suggestedSpecialty
                )}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>Find {reportAnalysis.suggestedSpecialty} Care</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>

              <Link
                href={`/cost?treatment=${encodeURIComponent(
                  reportAnalysis.suggestedTreatmentId || "trt-01"
                )}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <IndianRupee className="h-3.5 w-3.5 text-brand-700" />
                <span>Estimate Consultation + Test Cost</span>
              </Link>

              <button
                type="button"
                onClick={handleSaveFollowUp}
                disabled={followUpSaved}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 disabled:opacity-60"
              >
                {followUpSaved ? (
                  <BookmarkCheck className="h-3.5 w-3.5" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5" />
                )}
                <span>
                  {followUpSaved
                    ? "Saved 90-day reminder → /appointments"
                    : rp.savePlanBtn}
                </span>
              </button>

              <Link
                href={`/assistant?q=${encodeURIComponent(
                  `My lab report flagged abnormal values for ${reportAnalysis.attentionList
                    .slice(0, 2)
                    .map((a) => a.normalizedName)
                    .join(", ")}. Which specialist should I consult?`
                )}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Stethoscope className="h-3.5 w-3.5 text-brand-700" />
                <span>{rp.askAssistantBtn}</span>
              </Link>
            </div>

            {doctors.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <CalendarClock className="h-3.5 w-3.5 text-brand-700" />
                  <span>
                    Nearby {reportAnalysis.suggestedSpecialty} Doctors (Demo profiles):
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {doctors.slice(0, 4).map((d) => (
                    <div
                      key={d.doctorId}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div className="font-bold text-slate-900">
                        {d.displayName} ·{" "}
                        <span className="text-brand-700">Demo</span>
                      </div>
                      <div className="text-slate-600">
                        {d.facilityName} ({d.distanceKm} km) · ~₹{d.feeMin}–₹
                        {d.feeMax}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODE B: HOSPITAL BILL */}
      {mode === "bill" && billItems.length > 0 && billAnalysis && (
        <div className="space-y-6">
          {/* Fair Price Gauge & Summary */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="grid gap-6 md:grid-cols-12 items-center">
              <div className="md:col-span-5">
                <FairPriceGauge
                  score={billAnalysis.fairPriceScore}
                  label={bc.scoreLabel}
                  tierLabel={
                    billAnalysis.fairPriceScore >= 75
                      ? bc.scoreTiers.good
                      : billAnalysis.fairPriceScore >= 45
                      ? bc.scoreTiers.moderate
                      : bc.scoreTiers.flagged
                  }
                />
              </div>
              <div className="space-y-3 md:col-span-7 text-xs sm:text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-xs text-slate-500">Total Billed</div>
                    <div className="text-lg font-extrabold text-slate-900">
                      {formatInr(billAnalysis.totalBilled)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-red-50 p-3">
                    <div className="text-xs text-red-700">Estimated Overcharge</div>
                    <div className="text-lg font-extrabold text-red-700">
                      {billAnalysis.estimatedOvercharge.high > 0
                        ? `${formatInr(billAnalysis.estimatedOvercharge.low)} – ${formatInr(
                            billAnalysis.estimatedOvercharge.high
                          )}`
                        : "₹0 (Within benchmark)"}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-800">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-bold">Plain-Language Audit Summary</span>
                    <button
                      type="button"
                      onClick={handlePolishBillSummary}
                      disabled={simplifyingBill}
                      className="text-xs font-bold text-brand-700 underline"
                    >
                      {simplifyingBill ? "Simplifying..." : bc.polishBtn}
                    </button>
                  </div>
                  <p>
                    {billSummary ||
                      (lang === "hi"
                        ? billAnalysis.summaryHi
                        : billAnalysis.summaryEn)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Editable Line Items Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {bc.editableTitle}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setBillItems((prev) => [
                    ...prev,
                    {
                      id: `line-${Date.now()}`,
                      description: "New Bill Item",
                      quantity: 1,
                      amount: 1000,
                      category: "misc",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Line</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-2 py-2">Item Description</th>
                    <th className="px-2 py-2">Category</th>
                    <th className="px-2 py-2">Qty</th>
                    <th className="px-2 py-2">Amount (₹)</th>
                    <th className="px-2 py-2">Flag</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {billAnalysis.lineStatuses.map((row) => (
                    <tr key={row.item.id}>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={row.item.description}
                          onChange={(e) =>
                            setBillItems((prev) =>
                              prev.map((x) =>
                                x.id === row.item.id
                                  ? { ...x, description: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={row.item.category}
                          onChange={(e) =>
                            setBillItems((prev) =>
                              prev.map((x) =>
                                x.id === row.item.id
                                  ? {
                                      ...x,
                                      category: e.target.value as BillCategory,
                                    }
                                  : x
                              )
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          {BILL_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={1}
                          value={row.item.quantity}
                          onChange={(e) =>
                            setBillItems((prev) =>
                              prev.map((x) =>
                                x.id === row.item.id
                                  ? {
                                      ...x,
                                      quantity: Math.max(
                                        1,
                                        Number(e.target.value) || 1
                                      ),
                                    }
                                  : x
                              )
                            )
                          }
                          className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={0}
                          value={row.item.amount}
                          onChange={(e) =>
                            setBillItems((prev) =>
                              prev.map((x) =>
                                x.id === row.item.id
                                  ? {
                                      ...x,
                                      amount: Math.max(
                                        0,
                                        Number(e.target.value) || 0
                                      ),
                                    }
                                  : x
                              )
                            )
                          }
                          className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${
                            BILL_BADGES[row.status]
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            setBillItems((prev) =>
                              prev.filter((x) => x.id !== row.item.id)
                            )
                          }
                          aria-label="Remove line"
                          className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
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

          {/* 5 Questions to Ask the Hospital */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
              <HelpCircle className="h-4 w-4 text-brand-700" />
              <span>{bc.questionsTitle}</span>
            </div>
            <ul className="space-y-2 text-xs text-slate-700 sm:text-sm">
              {billAnalysis.questionsToAsk.map((q, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                  <span>{lang === "hi" ? q.hi : q.en}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* Disclaimer */}
      <p className="text-center text-xs text-slate-500">
        {mode === "report" ? rp.disclaimers[0] : bc.disclaimers[0]}
      </p>
    </div>
  );
}

export default function ScanPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-72 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      }
    >
      <ScanContent />
    </Suspense>
  );
}
