"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Database,
  Eye,
  HardDrive,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { getAssistantExtraStrings } from "@/lib/assistant/assistantI18n";
import type { MemoryInspection } from "@/lib/assistant/memoryStore";
import type { AssistantConsentPrefs } from "@/lib/assistant/types";

interface AssistantMemoryDrawerProps {
  lang: Lang;
  prefs: AssistantConsentPrefs;
  storageAvailable: boolean;
  inspection: MemoryInspection;
  onToggleLocalMemory: (enabled: boolean) => void;
  onToggleCloudAi: (enabled: boolean) => void;
  onToggleShareHistory: (enabled: boolean) => void;
  onDeleteMemoryOnly: () => void;
  onDisableAndWipeAll: () => void;
  onRefreshInspection: () => void;
}

export default function AssistantMemoryDrawer({
  lang,
  prefs,
  storageAvailable,
  inspection,
  onToggleLocalMemory,
  onToggleCloudAi,
  onToggleShareHistory,
  onDeleteMemoryOnly,
  onDisableAndWipeAll,
  onRefreshInspection,
}: AssistantMemoryDrawerProps) {
  const copy = getAssistantExtraStrings(lang);
  const [expanded, setExpanded] = useState(false);
  const [showInspect, setShowInspect] = useState(false);

  return (
    <section
      aria-label={copy.privacyBarTitle}
      className="rounded-2xl border border-slate-200/80 bg-white"
    >
      {/* Compact Header Summary Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-5 sm:py-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex min-h-[44px] flex-1 items-center gap-2.5 text-left text-sm font-semibold text-slate-800 sm:flex-none"
        >
          <ShieldCheck className="h-4 w-4 shrink-0 text-brand-700" />
          <span className="max-sm:hidden">{copy.privacyBarTitle}</span>
          <span className="flex-1 sm:hidden">{lang === "hi" ? "गोपनीयता" : "Privacy"}</span>
          <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-semibold text-slate-600">
            {prefs.localMemoryConsent
              ? lang === "hi"
                ? "मेमोरी चालू"
                : "Memory On"
              : lang === "hi"
              ? "मेमोरी बंद"
              : "Memory Off"}
          </span>
          <span
            className={`whitespace-nowrap rounded-full px-2 py-0.5 text-2xs font-semibold ${
              prefs.cloudAiConsent
                ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {prefs.cloudAiConsent ? "Gemini On" : "Rules Only"}
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>

        <div className={`flex-wrap items-center gap-2 pb-2 sm:flex sm:pb-0 ${expanded || inspection.hasStoredData || prefs.localMemoryConsent ? "flex" : "hidden"}`}>
          <button
            type="button"
            onClick={() => {
              onRefreshInspection();
              setShowInspect((v) => !v);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5 text-brand-700" />
            <span>{copy.inspectMemoryBtn}</span>
          </button>

          {(inspection.hasStoredData || prefs.localMemoryConsent) && (
            <button
              type="button"
              onClick={onDeleteMemoryOnly}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{copy.deleteMemoryBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Consent Switches + Privacy Disclosure */}
      {expanded && (
        <div className="space-y-4 border-t border-slate-100 px-4 py-4 sm:px-5">
          {!storageAvailable && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
            >
              {copy.storageUnavailableNotice}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {/* Control 1: Local Device Memory */}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:border-brand-300">
              <input
                type="checkbox"
                checked={prefs.localMemoryConsent}
                disabled={!storageAvailable}
                onChange={(e) => onToggleLocalMemory(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-700"
              />
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <HardDrive className="h-3.5 w-3.5 text-brand-700" />
                  <span>{copy.localMemoryToggleLabel}</span>
                </div>
                <p className="leading-relaxed text-slate-600">
                  {copy.localMemoryToggleHint}
                </p>
              </div>
            </label>

            {/* Control 2: Cloud Gemini Phrasing (Explicit Separate Consent) */}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:border-brand-300">
              <input
                type="checkbox"
                checked={prefs.cloudAiConsent}
                onChange={(e) => onToggleCloudAi(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-700"
              />
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-900">
                  <Sparkles className="h-3.5 w-3.5 text-brand-700" />
                  <span>{copy.cloudAiToggleLabel}</span>
                </div>
                <p className="leading-relaxed text-slate-600">
                  {copy.cloudAiDisclosure}
                </p>
              </div>
            </label>
          </div>

          {/* Control 3: Explicit permission to include bounded history when Cloud AI is on */}
          {prefs.cloudAiConsent && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-brand-200 bg-brand-50/50 p-3.5">
              <input
                type="checkbox"
                checked={prefs.sendHistoryToCloudConsent}
                onChange={(e) => onToggleShareHistory(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-700"
              />
              <div className="space-y-0.5 text-xs">
                <div className="font-bold text-slate-900">
                  {copy.shareHistoryToggleLabel}
                </div>
                <p className="leading-relaxed text-slate-700">
                  {copy.shareHistoryDisclosure}
                </p>
              </div>
            </label>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onDisableAndWipeAll}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{copy.disableAndClearBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* Inspect Stored Memory Panel */}
      {showInspect && (
        <div className="border-t border-slate-200 bg-slate-50/90 px-4 py-4 sm:px-5">
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Database className="h-4 w-4 text-brand-700" />
              <span>{copy.memoryDrawerTitle}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowInspect(false)}
              aria-label={copy.closeLabel}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!inspection.hasStoredData ? (
            <p className="text-xs text-slate-600">{copy.memoryEmptyText}</p>
          ) : (
            <div className="space-y-2 text-xs text-slate-700">
              <div className="flex flex-wrap gap-3">
                <span>
                  <strong>{copy.memoryTurnCountLabel}:</strong>{" "}
                  {inspection.turnCount}
                </span>
                {inspection.symptoms.length > 0 && (
                  <span>
                    <strong>{copy.memorySymptomsLabel}:</strong>{" "}
                    {inspection.symptoms.join(", ")}
                  </span>
                )}
                {inspection.duration && (
                  <span>
                    <strong>{copy.memoryDurationLabel}:</strong>{" "}
                    {inspection.duration}
                  </span>
                )}
              </div>
              {inspection.turnsPreview.length > 0 && (
                <ul className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 text-2xs">
                  {inspection.turnsPreview.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      <strong className="uppercase text-slate-500">
                        {item.role}:
                      </strong>{" "}
                      <span>{item.originalText}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
