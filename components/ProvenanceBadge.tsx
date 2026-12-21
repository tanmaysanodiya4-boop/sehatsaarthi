"use client";

import React from "react";
import { useLang } from "@/lib/i18n";
import type { ProvenanceKind } from "@/lib/insights";

const BADGE_STYLES: Record<
  ProvenanceKind,
  { cls: string; en: string; hi: string }
> = {
  official: {
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
    en: "Official HBP / Registry",
    hi: "आधिकारिक HBP / रजिस्ट्री",
  },
  osm: {
    cls: "bg-sky-50 text-sky-800 border-sky-200",
    en: "OSM Mapped",
    hi: "OSM मैप डेटा",
  },
  derived: {
    cls: "bg-brand-50 text-brand-800 border-brand-200",
    en: "Derived Metrics",
    hi: "व्युत्पन्न आंकड़े",
  },
  modeled: {
    cls: "bg-amber-50 text-amber-800 border-amber-200",
    en: "Modeled Estimate",
    hi: "मॉडल अनुमान",
  },
  demo: {
    cls: "bg-purple-50 text-purple-800 border-purple-200",
    en: "Demo Profile",
    hi: "डेमो प्रोफ़ाइल",
  },
  hospital_verified: {
    cls: "bg-emerald-100 text-emerald-900 border-emerald-300",
    en: "Hospital-verified",
    hi: "अस्पताल-सत्यापित",
  },
  hospital_reported: {
    cls: "bg-indigo-50 text-indigo-800 border-indigo-200",
    en: "Hospital-reported",
    hi: "अस्पताल-रिपोर्टेड",
  },
};

export default function ProvenanceBadge({
  provenance,
  compact = false,
}: {
  provenance: ProvenanceKind | string;
  compact?: boolean;
}) {
  const { lang } = useLang();
  const key = (provenance in BADGE_STYLES ? provenance : "derived") as ProvenanceKind;
  const meta = BADGE_STYLES[key];
  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium whitespace-nowrap ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
      } ${meta.cls}`}
      title={lang === "hi" ? meta.hi : meta.en}
    >
      {lang === "hi" ? meta.hi : meta.en}
    </span>
  );
}
