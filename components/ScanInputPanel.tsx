"use client";

import React from "react";
import { FileText, Lock, Sparkles, Upload } from "lucide-react";
import type { OcrLanguage } from "@/lib/ocr";
import { useLang } from "@/lib/i18n";

export interface ScanSampleOption {
  id: string;
  label: string;
  sublabel?: string;
}

interface ScanInputPanelProps {
  inputMode: "upload" | "paste";
  onInputModeChange: (m: "upload" | "paste") => void;
  ocrLang: OcrLanguage;
  onOcrLangChange: (l: OcrLanguage) => void;
  ocrProgress: number | null;
  ocrConfidence?: number | null;
  ocrStatusText: string;
  ocrError: string | null;
  rawText: string;
  onRawTextChange: (txt: string) => void;
  onParseText: (txt: string) => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  samples: ScanSampleOption[];
  onLoadSample: (id: string) => void;
  pastePlaceholder: string;
  parseButtonLabel: string;
}

/**
 * Shared client-only OCR / Upload / Paste / Synthetic Sample panel
 * used across both Medical Report and Hospital Bill modes on /scan.
 */
export function ScanInputPanel({
  inputMode,
  onInputModeChange,
  ocrLang,
  onOcrLangChange,
  ocrProgress,
  ocrConfidence,
  ocrStatusText,
  ocrError,
  rawText,
  onRawTextChange,
  onParseText,
  onFileChange,
  samples,
  onLoadSample,
  pastePlaceholder,
  parseButtonLabel,
}: ScanInputPanelProps) {
  const { lang } = useLang();

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
          <button
            type="button"
            onClick={() => onInputModeChange("upload")}
            className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold ${
              inputMode === "upload"
                ? "bg-brand-700 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>
              {lang === "hi" ? "फ़ोटो या PDF" : "Photo or PDF"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onInputModeChange("paste")}
            className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold ${
              inputMode === "paste"
                ? "bg-brand-700 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{lang === "hi" ? "टेक्स्ट पेस्ट करें" : "Paste text"}</span>
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 max-sm:hidden">
          <Lock className="h-4 w-4" />
          <span>
            {lang === "hi"
              ? "100% ब्राउज़र OCR (कोई सर्वर अपलोड नहीं)"
              : "Read on your device, nothing is uploaded"}
          </span>
        </span>
      </div>

      {/* Synthetic Samples Row */}
      <div>
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Sparkles className="h-4 w-4 text-brand-700" />
          <span>
            {lang === "hi"
              ? "नमूना आज़माएँ"
              : "Try a sample"}
          </span>
        </div>
        <div className="grid gap-2.5 sm:flex sm:flex-wrap">
          {samples.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onLoadSample(s.id)}
              className="min-h-[46px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-left text-sm font-medium text-slate-800 hover:border-brand-700 hover:bg-brand-50"
            >
              <div>{s.label}</div>
              {s.sublabel && (
                <div className="text-2xs font-normal text-slate-500">
                  {s.sublabel}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Input Area */}
      {inputMode === "upload" ? (
        <div className="flex flex-col-reverse gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <label className="font-medium text-slate-700">
              {lang === "hi" ? "रिपोर्ट की भाषा" : "Language on the paper"}
            </label>
            <select
              value={ocrLang}
              onChange={(e) => onOcrLangChange(e.target.value as OcrLanguage)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            >
              <option value="eng+hin">English + Hindi</option>
              <option value="eng">English only</option>
              <option value="hin">Hindi only</option>
            </select>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center transition hover:border-brand-700 hover:bg-brand-50/30">
            <Upload className="h-8 w-8 text-brand-700" />
            <span className="mt-3 text-base font-bold text-slate-800">
              {lang === "hi"
                ? "फ़ोटो (PNG/JPG) या PDF चुनें"
                : "Choose a photo or PDF"}
            </span>
            <span className="mt-1 text-sm text-slate-600">
              {lang === "hi"
                ? "फ़ाइल आपके ब्राउज़र के बाहर नहीं जाती"
                : "It is read on your device"}
            </span>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={onFileChange}
              className="hidden"
            />
          </label>

          {ocrProgress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold text-brand-800">
                <span>{ocrStatusText || "Running browser OCR..."}</span>
                <span>{ocrProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-brand-700 transition-all"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            </div>
          )}

          {ocrConfidence !== null && ocrConfidence !== undefined && (
            <p className="text-2xs font-medium text-slate-500">
              OCR Confidence: ~{Math.round(ocrConfidence)}% — review values in the editable table below.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <textarea
            rows={6}
            value={rawText}
            onChange={(e) => onRawTextChange(e.target.value)}
            placeholder={pastePlaceholder}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onParseText(rawText)}
            className="min-h-[48px] rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800"
          >
            {parseButtonLabel}
          </button>
        </div>
      )}

      {ocrError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {ocrError}
        </div>
      )}
    </section>
  );
}
