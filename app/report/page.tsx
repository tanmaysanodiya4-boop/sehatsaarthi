"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Ambulance,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Building2,
  CalendarClock,
  CheckCircle2,
  FileText,
  HelpCircle,
  IndianRupee,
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
  parseReportTextDetailed,
  SYNTHETIC_REPORT_SAMPLES,
  type ParsedReportItem,
  type SyntheticReportSample,
  type ValueStatus,
} from "@/lib/reportParser";
import { usePlans } from "@/lib/planStore";
import { getAllTreatments } from "@/lib/data";
import { useLocation } from "@/lib/locationProvider";
import { LocationChip } from "@/components/LocationChip";

interface DoctorSuggestion {
  doctorId: string;
  displayName: string;
  specialty: string;
  qualification: string;
  experienceYears: number;
  languages: string[];
  feeMin: number;
  feeMax: number;
  isDemo: boolean;
  facilityId: string;
  facilityName: string;
  cityName: string;
  distanceKm: number;
  hasPortal: boolean;
}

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

export default function ReportAnalyzerPage() {
  const { lang, t } = useLang();
  const rp = t.reportPage;
  const bc = t.billCheckPage;

  const { plans, addCheckpoint, createPlan } = usePlans();

  const [inputMode, setInputMode] = useState<"upload" | "paste">("upload");
  const [ocrLang, setOcrLang] = useState<OcrLanguage>("eng+hin");
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrStatusText, setOcrStatusText] = useState<string>("");
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string>("");

  const [items, setItems] = useState<ParsedReportItem[]>([]);
  const [unreadableLines, setUnreadableLines] = useState<string[]>([]);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [simplifying, setSimplifying] = useState(false);
  const [planSaved, setPlanSaved] = useState(false);

  // Doctor suggestions & appointment booking
  const sharedLoc = useLocation();
  const [city, setCity] = useState("Bhopal");
  const [doctors, setDoctors] = useState<DoctorSuggestion[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);

  useEffect(() => {
    if (sharedLoc.hasExplicitLocation) {
      setCity(sharedLoc.cityBucket);
    }
  }, [sharedLoc.hasExplicitLocation, sharedLoc.cityBucket]);
  const [bookingFac, setBookingFac] = useState<DoctorSuggestion | null>(null);
  const [bookName, setBookName] = useState("");
  const [bookPhone, setBookPhone] = useState("");
  const [bookTime, setBookTime] = useState("Tomorrow 10:30 AM");
  const [bookStatus, setBookStatus] = useState<string | null>(null);

  // Authenticated patient opt-in record saving (guests save nothing)
  const [authUser, setAuthUser] = useState<{
    id: string;
    fullName: string;
    phone: string | null;
  } | null>(null);
  const [saveConsent, setSaveConsent] = useState(false);
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null);
  const [recordMsg, setRecordMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((json) => {
        if (json?.authenticated && json.user) {
          setAuthUser(json.user);
          setBookName(json.user.fullName || "");
          setBookPhone(json.user.phone || "");
        }
      })
      .catch(() => {});
  }, []);

  const analysis = useMemo(() => {
    if (items.length === 0) return null;
    return analyzeReport(items, lang);
  }, [items, lang]);

  useEffect(() => {
    setAiSummary(null);
    setPlanSaved(false);
    setSavedRecordId(null);
    setRecordMsg(null);
  }, [items, lang]);

  const loadDoctorSuggestions = useCallback(
    async (spec: string, targetCity: string, lat?: number, lng?: number) => {
      setLoadingDocs(true);
      try {
        const coordsQs =
          lat !== undefined && lng !== undefined ? `&lat=${lat}&lng=${lng}` : "";
        const res = await fetch(
          `/api/report/doctors?specialty=${encodeURIComponent(
            spec
          )}&city=${encodeURIComponent(targetCity)}${coordsQs}`
        );
        const json = await res.json();
        setDoctors(json.doctors ?? []);
      } catch {
        setDoctors([]);
      } finally {
        setLoadingDocs(false);
      }
    },
    []
  );

  useEffect(() => {
    if (analysis?.suggestedSpecialty) {
      loadDoctorSuggestions(
        analysis.suggestedSpecialty,
        city,
        sharedLoc.hasExplicitLocation ? sharedLoc.coords.lat : undefined,
        sharedLoc.hasExplicitLocation ? sharedLoc.coords.lng : undefined
      );
    }
  }, [
    analysis?.suggestedSpecialty,
    city,
    sharedLoc.hasExplicitLocation,
    sharedLoc.coords.lat,
    sharedLoc.coords.lng,
    loadDoctorSuggestions,
  ]);

  const applyParsedFromText = (text: string) => {
    const detailed = parseReportTextDetailed(text);
    setItems(detailed.items);
    setUnreadableLines(detailed.unreadableLines);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      applyParsedFromText(res.text);
    } catch (err) {
      setOcrError(
        err instanceof Error ? err.message : "Could not read file locally."
      );
    } finally {
      setOcrProgress(null);
    }
  };

  const handleLoadSample = (sample: SyntheticReportSample) => {
    setOcrError(null);
    setOcrConfidence(null);
    setRawText(sample.rawText);
    applyParsedFromText(sample.rawText);
    setInputMode("paste");
  };

  const updateRow = (
    id: string,
    patch: Partial<Pick<ParsedReportItem, "normalizedName" | "value" | "unit" | "rangeLow" | "rangeHigh">>
  ) => {
    setItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleAddRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        rawName: "New Test",
        normalizedName: "Hemoglobin (Hb)",
        value: 11.2,
        unit: "g/dL",
        rangeLow: 12.0,
        rangeHigh: 16.5,
        rangeSource: "indicative-adult",
      },
    ]);
  };

  const handleDeleteRow = (id: string) => {
    setItems((prev) => prev.filter((r) => r.id !== id));
  };

  const handleGeminiSimplify = async () => {
    if (!analysis) return;
    setSimplifying(true);
    try {
      const res = await fetch("/api/report-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          specialty: analysis.suggestedSpecialty,
          fallbackSummary:
            lang === "hi" ? analysis.staticSummaryHi : analysis.staticSummaryEn,
          // Strictly pass test names & status labels only — zero personal IDs or numbers
          items: analysis.items.map((it) => ({
            name: it.normalizedName,
            status: it.status,
          })),
        }),
      });
      const json = (await res.json()) as { summary?: string };
      setAiSummary(
        json.summary ||
          (lang === "hi" ? analysis.staticSummaryHi : analysis.staticSummaryEn)
      );
    } catch {
      setAiSummary(
        lang === "hi" ? analysis.staticSummaryHi : analysis.staticSummaryEn
      );
    } finally {
      setSimplifying(false);
    }
  };

  const handleSaveFollowUpPlan = () => {
    if (!analysis) return;
    const due90 = addDaysIso(90);
    const due7 = addDaysIso(7);
    const targetPlan = plans[0];

    if (targetPlan) {
      addCheckpoint(targetPlan.id, {
        title:
          lang === "hi"
            ? `${analysis.suggestedSpecialty} डॉक्टर से रिपोर्ट दिखाएं`
            : `Review lab report with ${analysis.suggestedSpecialty} doctor`,
        dueDate: due7,
        reminderTime: "10:00",
        estimatedCost: 600,
      });
      addCheckpoint(targetPlan.id, {
        title:
          lang === "hi"
            ? "3 महीने बाद फॉलो-अप लैब टेस्ट दोहराएं"
            : "Repeat follow-up lab test (3 months)",
        dueDate: due90,
        reminderTime: "08:30",
        estimatedCost: 1200,
      });
    } else {
      const treatments = getAllTreatments();
      const trt =
        treatments.find((x) => x.id === analysis.suggestedTreatmentId) ??
        treatments[0];
      const created = createPlan({
        treatmentId: trt.id,
        treatmentName: trt.name,
        city: city === "Indore" || city === "Jabalpur" ? city : "Bhopal",
        roomType: "general",
        budget: 5000,
        targetDate: due90,
        checkpoints: [],
        expenses: [],
      });
      addCheckpoint(created.id, {
        title:
          lang === "hi"
            ? "3 महीने बाद फॉलो-अप लैब टेस्ट दोहराएं"
            : "Repeat follow-up lab test (3 months)",
        dueDate: due90,
        reminderTime: "08:30",
        estimatedCost: 1200,
      });
    }
    setPlanSaved(true);
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingFac) return;
    setBookStatus(null);
    const res = await fetch("/api/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        facilityId: bookingFac.facilityId,
        patientName: bookName,
        phone: bookPhone,
        specialty: bookingFac.specialty,
        preferredTime: bookTime,
        notes: "Requested via SehatSaarthi Report Analyzer",
      }),
    });
    const json = await res.json();
    if (res.ok && json.ok) {
      setBookStatus(
        lang === "hi"
          ? `${bookingFac.facilityName} में अपॉइंटमेंट अनुरोध भेजा गया!`
          : `Appointment request submitted to ${bookingFac.facilityName}!`
      );
      setBookingFac(null);
    } else {
      setBookStatus(json.error || "Could not submit appointment request.");
    }
  };

  const handleSaveToAccountRecords = async () => {
    if (!analysis || !authUser || !saveConsent) return;
    setRecordMsg(null);
    const res = await fetch("/api/patient-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        consentSave: true,
        title: `${analysis.suggestedSpecialty} Lab Review`,
        parsedItems: analysis.items.map((it) => ({
          normalizedName: it.normalizedName,
          value: it.value,
          unit: it.unit,
          rangeLow: it.rangeLow,
          rangeHigh: it.rangeHigh,
          status: it.status,
        })),
        counts: analysis.counts,
        topSpecialty: analysis.suggestedSpecialty,
        hasCritical: analysis.hasCritical,
      }),
    });
    const json = await res.json();
    if (res.ok && json.ok) {
      setSavedRecordId(json.reportId);
      setRecordMsg(
        lang === "hi"
          ? "केवल पार्स किए गए मान आपके /account रिकॉर्ड में सहेजे गए।"
          : "Parsed values saved to your /account records (no raw file stored)."
      );
    } else {
      setRecordMsg(json.error || "Unable to save record.");
    }
  };

  const handleDeleteSavedRecord = async () => {
    if (!savedRecordId) return;
    const res = await fetch(
      `/api/patient-reports?id=${encodeURIComponent(savedRecordId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setSavedRecordId(null);
      setRecordMsg(lang === "hi" ? "सहेजा गया रिकॉर्ड हटाया गया।" : "Saved record deleted.");
    }
  };

  const assistantQuestion = analysis
    ? lang === "hi"
      ? `मेरी लैब रिपोर्ट में ${analysis.attentionList
          .slice(0, 2)
          .map((a) => a.normalizedName)
          .join(", ")} असामान्य है, मुझे किस डॉक्टर से मिलना चाहिए?`
      : `My lab report flagged ${analysis.attentionList
          .slice(0, 2)
          .map((a) => `${a.normalizedName} (${a.status})`)
          .join(", ")}. Which specialist should I consult?`
    : "";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Honest Demo Banner */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950 sm:text-sm"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <span>
          {lang === "hi"
            ? "डेमो: कृपया केवल नमूना रिपोर्ट का उपयोग करें। वास्तविक मेडिकल रिकॉर्ड अपलोड न करें।"
            : "Demo: use the sample reports. Do not upload real medical records."}
        </span>
      </div>

      {/* Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200">
            <Lock className="h-3.5 w-3.5" />
            <span>{rp.badge}</span>
          </div>
          <span className="text-xs text-slate-500">
            {authUser
              ? lang === "hi"
                ? "लॉगिन सक्रिय: केवल सहमति पर मान सहेजे जाएंगे"
                : "Signed in: saves parsed values only if you opt in"
              : lang === "hi"
              ? "गेस्ट मोड: ब्राउज़र से कुछ भी बाहर सहेजा नहीं जाता"
              : "Guest mode: browser-only, nothing stored server-side"}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {lang === "hi" ? "मेडिकल रिपोर्ट विश्लेषक" : "Medical Report Analyzer"}
            </h1>
            <p className="text-sm text-slate-600">{rp.subtitle}</p>
          </div>
          <LocationChip />
        </div>
      </section>

      {/* Input Card: Upload / Paste / 3 Sample Reports */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setInputMode("upload")}
              className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold ${
                inputMode === "upload"
                  ? "bg-[#0F766E] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <Upload className="mr-1.5 inline h-3.5 w-3.5" />
              {rp.uploadTab}
            </button>
            <button
              type="button"
              onClick={() => setInputMode("paste")}
              className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold ${
                inputMode === "paste"
                  ? "bg-[#0F766E] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <FileText className="mr-1.5 inline h-3.5 w-3.5" />
              {rp.pasteTab}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {SYNTHETIC_REPORT_SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleLoadSample(sample)}
                className="min-h-[40px] rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-bold text-[#0F766E] hover:bg-teal-100"
              >
                {lang === "hi" ? sample.labelHi : sample.labelEn}
              </button>
            ))}
          </div>
        </div>

        {inputMode === "upload" ? (
          <div className="space-y-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600">
              <span>{bc.ocrLangLabel}:</span>
              {(["eng+hin", "eng", "hin"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setOcrLang(code)}
                  className={`rounded-lg px-2.5 py-1 font-semibold ${
                    ocrLang === code
                      ? "bg-[#0F766E] text-white"
                      : "border border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {code === "eng+hin"
                    ? "EN + हिंदी"
                    : code === "eng"
                    ? "English"
                    : "हिंदी"}
                </button>
              ))}
            </div>

            <label className="mx-auto inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115E59]">
              <Upload className="h-4 w-4" />
              <span>{rp.dropHint}</span>
              <input
                type="file"
                accept="image/*,application/pdf,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <p className="text-xs text-slate-500">
              {lang === "hi"
                ? "डिवाइस पर ही Tesseract.js / PDF.js से पढ़ा जाता है (हिंदी व अंग्रेज़ी अंक समर्थित)"
                : "Runs locally via Tesseract.js / PDF.js (supports EN & Hindi digits; zero server upload)"}
            </p>

            {ocrProgress !== null && (
              <div className="mx-auto max-w-md space-y-1.5 pt-2">
                <div className="flex justify-between text-xs font-semibold text-[#0F766E]">
                  <span>{ocrStatusText}</span>
                  <span>{ocrProgress}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#0F766E] transition-all"
                    style={{ width: `${ocrProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <textarea
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={rp.dropHint}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-mono text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={() => applyParsedFromText(rawText)}
              disabled={!rawText.trim()}
              className="min-h-[44px] rounded-xl bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              {rp.parseBtn}
            </button>
          </div>
        )}

        {ocrConfidence !== null && (
          <p className="text-xs font-semibold text-slate-600">
            OCR Confidence: <span className="text-[#0F766E]">{ocrConfidence}%</span>{" "}
            {ocrConfidence < 75
              ? lang === "hi"
                ? "(धुंधली छवि हो सकती है — कृपया नीचे तालिका में मान जांचें)"
                : "(Verify parsed numbers below)"
              : ""}
          </p>
        )}

        {ocrError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
            {ocrError}
          </div>
        )}

        {unreadableLines.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950">
            <p className="font-bold">
              {lang === "hi"
                ? `पढ़ी न जा सकीं पंक्तियां (${unreadableLines.length}) — जरूरत हो तो नीचे जोड़ें:`
                : `Lines that could not be parsed (${unreadableLines.length}) — add or correct below:`}
            </p>
            <ul className="mt-1 list-disc pl-4 text-[11px] text-amber-900">
              {unreadableLines.slice(0, 6).map((line, i) => (
                <li key={i} className="truncate font-mono">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Critical Alert Banner */}
      {analysis?.hasCritical && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border-2 border-red-500 bg-red-600 p-5 text-white shadow-md sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" />
            <div>
              <h2 className="text-base font-extrabold">{rp.criticalBannerTitle}</h2>
              <p className="text-xs text-red-100 sm:text-sm">{rp.criticalBannerDesc}</p>
            </div>
          </div>
          <Link
            href="/hospitals?mode=emergency"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-red-700"
          >
            <Ambulance className="h-4 w-4" />
            <span>{lang === "hi" ? "आपातकालीन अस्पताल" : "Find Emergency Hospitals"}</span>
          </Link>
        </div>
      )}

      {/* Results & Editable Table + Ranked Specialties + Honest Guidance */}
      {analysis && (
        <>
          {/* Color-coded Editable Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{rp.editableTitle}</h2>
                <p className="text-xs text-slate-500">{rp.editableSub}</p>
              </div>
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>{rp.addRowBtn}</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-2.5 py-2.5">{rp.testCol}</th>
                    <th className="px-2 py-2.5">{rp.valueCol}</th>
                    <th className="px-2 py-2.5">{rp.unitCol}</th>
                    <th className="px-2 py-2.5">{rp.rangeCol}</th>
                    <th className="px-2 py-2.5">{rp.statusCol}</th>
                    <th className="px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analysis.items.map((row) => (
                    <tr key={row.id} className={ROW_BG_CLASSES[row.status]}>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={row.normalizedName}
                          onChange={(e) =>
                            updateRow(row.id, { normalizedName: e.target.value })
                          }
                          className="w-full min-w-[160px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-900"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="0.01"
                          value={row.value}
                          onChange={(e) =>
                            updateRow(row.id, {
                              value: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-900"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={row.unit}
                          onChange={(e) => updateRow(row.id, { unit: e.target.value })}
                          className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-700"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.1"
                            value={row.rangeLow ?? ""}
                            onChange={(e) =>
                              updateRow(row.id, {
                                rangeLow:
                                  e.target.value === "" ? undefined : Number(e.target.value),
                              })
                            }
                            placeholder="min"
                            className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-700"
                          />
                          <span className="text-slate-400">–</span>
                          <input
                            type="number"
                            step="0.1"
                            value={row.rangeHigh ?? ""}
                            onChange={(e) =>
                              updateRow(row.id, {
                                rangeHigh:
                                  e.target.value === "" ? undefined : Number(e.target.value),
                              })
                            }
                            placeholder="max"
                            className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-700"
                          />
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ring-1 ${
                            STATUS_BADGE_CLASSES[row.status]
                          }`}
                        >
                          {rp.statusLabels[row.status]}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          aria-label="Remove test row"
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

            {/* Optional Opt-In Account Save for Authenticated Patients */}
            {authUser && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-slate-800">
                  <input
                    type="checkbox"
                    checked={saveConsent}
                    onChange={(e) => setSaveConsent(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                  />
                  <span>
                    {lang === "hi"
                      ? "सहमति: केवल ये पार्स किए गए मान मेरे /account रिकॉर्ड में सहेजें (फ़ाइल अपलोड नहीं होगी)।"
                      : "Consent: Save ONLY these parsed lab numbers to my /account records (raw file is never uploaded)."}
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!saveConsent || Boolean(savedRecordId)}
                    onClick={handleSaveToAccountRecords}
                    className="rounded-xl bg-[#0F766E] px-3.5 py-1.5 font-bold text-white disabled:opacity-40"
                  >
                    {lang === "hi" ? "मेरे रिकॉर्ड में सहेजें" : "Save to my records"}
                  </button>
                  {savedRecordId && (
                    <button
                      type="button"
                      onClick={handleDeleteSavedRecord}
                      className="rounded-xl border border-red-200 bg-white px-3 py-1.5 font-bold text-red-700"
                    >
                      {lang === "hi" ? "हटाएं" : "Delete"}
                    </button>
                  )}
                </div>
                {recordMsg && (
                  <p className="w-full font-semibold text-[#0F766E]">{recordMsg}</p>
                )}
              </div>
            )}
          </section>

          {/* Ranked Specialties + Honest Guidance Panel */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900">{rp.attentionTitle}</h2>

              {/* Ranked Specialty List */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === "hi" ? "प्राथमिकता के अनुसार सुझाए गए विभाग" : "Ranked Specialties by Severity"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {analysis.rankedSpecialties.map((rs, idx) => (
                    <span
                      key={rs.clinicalLabel}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${
                        idx === 0
                          ? "bg-[#0F766E] text-white ring-[#0F766E]"
                          : "bg-slate-50 text-slate-700 ring-slate-200"
                      }`}
                    >
                      <span>#{idx + 1} {rs.clinicalLabel}</span>
                    </span>
                  ))}
                </div>
              </div>

              {analysis.attentionList.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  <span>{rp.allNormalMsg}</span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {analysis.attentionList.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {item.normalizedName}: {item.value} {item.unit}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${
                            STATUS_BADGE_CLASSES[item.status]
                          }`}
                        >
                          {rp.statusLabels[item.status]}
                        </span>
                      </div>
                      <p className="leading-relaxed text-slate-700">
                        {lang === "hi" ? item.explanationHi : item.explanationEn}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Plain-Language Overview + Optional PII-free Gemini Rewrite */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                    {lang === "hi" ? "सारांश" : "Plain-Language Overview"}
                  </span>
                  <button
                    type="button"
                    onClick={handleGeminiSimplify}
                    disabled={simplifying}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F766E] hover:bg-teal-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{simplifying ? rp.simplifying : rp.simplifyBtn}</span>
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-slate-800 sm:text-sm">
                  {aiSummary ||
                    (lang === "hi" ? analysis.staticSummaryHi : analysis.staticSummaryEn)}
                </p>
              </div>
            </section>

            {/* Honest 7-Part Clinical Guidance Panel */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <HelpCircle className="h-5 w-5 text-[#0F766E]" />
                <span>
                  {lang === "hi"
                    ? "ईमानदार और पारदर्शी मार्गदर्शन"
                    : "Honest Guidance (Not a Diagnosis)"}
                </span>
              </h2>

              <div className="space-y-3 text-xs text-slate-700">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="font-bold text-slate-900">
                    {lang === "hi" ? "आपके परिणामों का संभावित अर्थ" : "What your results may mean"}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {analysis.honestGuidance.whatItMayMean.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="font-bold text-slate-900">
                    {lang === "hi"
                      ? "उपचार की श्रेणियाँ जो डॉक्टर सामान्यतः समझाते हैं"
                      : "Treatment categories doctors commonly discuss"}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {analysis.honestGuidance.treatmentCategories.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl bg-teal-50/70 p-3 ring-1 ring-teal-200">
                  <p className="font-bold text-[#0F766E]">
                    {lang === "hi" ? "अपने डॉक्टर से पूछने योग्य प्रश्न" : "Questions to ask your doctor"}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {analysis.honestGuidance.questionsToAsk.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="font-bold text-slate-900">
                      {lang === "hi" ? "अगली संभावित जांच" : "Tests commonly done next"}
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {analysis.honestGuidance.nextTests.map((tItem, i) => (
                        <li key={i}>{tItem}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-200">
                    <p className="font-bold text-amber-950">
                      {lang === "hi" ? "यह टूल क्या नहीं जान सकता" : "What this tool cannot know"}
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-900">
                      {analysis.honestGuidance.whatToolCannotKnow.map((cItem, i) => (
                        <li key={i}>{cItem}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-red-900">
                  <p className="font-bold">
                    {lang === "hi" ? "कब तुरंत अस्पताल जाएं" : "When to seek urgent care"}
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {analysis.honestGuidance.whenToSeekUrgentCare.map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 font-medium text-emerald-950">
                  {analysis.honestGuidance.genericsNote}
                </div>
              </div>
            </section>
          </div>

          {/* Doctor Suggestions near City + Book Request */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <Stethoscope className="h-5 w-5 text-[#0F766E]" />
                  <span>
                    {lang === "hi"
                      ? `${analysis.suggestedSpecialty} के लिए नज़दीकी डॉक्टर (डेमो)`
                      : `Suggested ${analysis.suggestedSpecialty} Doctors Near You`}
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  Approximate fees, verify with the hospital. All profiles below are synthetic Demo profiles.
                </p>
              </div>

              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="Select city for doctor suggestions"
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800"
              >
                <option value="Bhopal">Bhopal</option>
                <option value="Indore">Indore</option>
                <option value="Jabalpur">Jabalpur</option>
                <option value="Vidisha">Vidisha (Tier 3)</option>
              </select>
            </div>

            {bookStatus && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
                {bookStatus}
              </div>
            )}

            {loadingDocs ? (
              <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {doctors.map((d) => (
                  <div
                    key={`${d.doctorId}-${d.facilityId}`}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-sm font-bold text-slate-900">
                          {d.displayName}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          Demo profile
                        </span>
                      </div>
                      <p className="font-medium text-slate-700">
                        {d.specialty} · {d.qualification}
                      </p>
                      <p className="text-slate-600">
                        {d.facilityName} · {d.distanceKm} km (~{Math.round(d.distanceKm * 1.3 * 10) / 10} km road approx.)
                      </p>
                      <p className="text-slate-600">
                        Languages: {d.languages.join(", ")} · Est. OPD Fee:{" "}
                        <strong className="text-[#0F766E]">
                          INR {d.feeMin}–{d.feeMax}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                      <span className="text-[11px] text-slate-500">
                        Modeled fee (verify with hospital)
                      </span>
                      {d.hasPortal ? (
                        <button
                          type="button"
                          onClick={() => setBookingFac(d)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1.5 font-bold text-white hover:bg-[#115E59]"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          <span>Book request</span>
                        </button>
                      ) : (
                        <Link
                          href={`/doctors?specialty=${encodeURIComponent(d.specialty)}`}
                          className="font-bold text-[#0F766E] hover:underline"
                        >
                          {lang === "hi" ? "सभी डॉक्टर देखें →" : "Browse All Doctors →"}
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Inline Booking Modal/Form for Portal-enabled Hospital */}
            {bookingFac && (
              <form
                onSubmit={handleBookAppointment}
                className="rounded-xl border-2 border-[#0F766E] bg-teal-50/50 p-4 space-y-3 text-xs"
              >
                <p className="font-bold text-slate-900">
                  Request Appointment at {bookingFac.facilityName} ({bookingFac.specialty})
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={bookName}
                    onChange={(e) => setBookName(e.target.value)}
                    placeholder="Patient name"
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3"
                  />
                  <input
                    type="tel"
                    required
                    value={bookPhone}
                    onChange={(e) => setBookPhone(e.target.value)}
                    placeholder="Phone number"
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3"
                  />
                  <input
                    type="text"
                    required
                    value={bookTime}
                    onChange={(e) => setBookTime(e.target.value)}
                    placeholder="Preferred slot"
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-xl bg-[#0F766E] px-4 font-bold text-white"
                  >
                    Confirm Request
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingFac(null)}
                    className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Action Links Bar */}
          <section className="flex flex-wrap gap-2.5">
            <Link
              href={`/hospitals?specialty=${encodeURIComponent(
                analysis.suggestedSpecialty
              )}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#115E59]"
            >
              <Building2 className="h-4 w-4" />
              <span>{lang === "hi" ? "डॉक्टर / अस्पताल खोजें" : "Find doctors"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <Link
              href={`/cost?treatment=${encodeURIComponent(
                analysis.suggestedTreatmentId || "trt-01"
              )}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:border-[#0F766E]"
            >
              <IndianRupee className="h-4 w-4 text-[#0F766E]" />
              <span>
                {lang === "hi"
                  ? "परामर्श + जांच खर्च अनुमान"
                  : "Estimate cost of consultation + tests"}
              </span>
            </Link>

            <button
              type="button"
              onClick={handleSaveFollowUpPlan}
              disabled={planSaved}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:border-[#0F766E] disabled:opacity-60"
            >
              {planSaved ? (
                <BookmarkCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <BookmarkPlus className="h-4 w-4 text-[#0F766E]" />
              )}
              <span>{planSaved ? rp.savedPlanMsg : rp.savePlanBtn}</span>
            </button>

            <Link
              href={`/assistant?q=${encodeURIComponent(assistantQuestion)}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:border-[#0F766E]"
            >
              <Stethoscope className="h-4 w-4 text-[#0F766E]" />
              <span>{rp.askAssistantBtn}</span>
            </Link>
          </section>
        </>
      )}

      {/* Disclaimers */}
      <div className="space-y-1 text-center text-xs font-medium text-slate-500">
        {rp.disclaimers.map((d, idx) => (
          <p key={idx}>{d}</p>
        ))}
      </div>
    </div>
  );
}
