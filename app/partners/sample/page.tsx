"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HospitalDashboard } from "@/components/hospital/HospitalDashboard";
import type { DashTab } from "@/components/hospital/types";
import { primaryBtn } from "@/components/hospital/ui";
import { hospitalSample } from "@/lib/hospitalSample";
import { useLang } from "@/lib/i18n";

/** What a hospital gets, shown before it signs up. Nothing here is real or can be changed. */
export default function SampleDashboardPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [tab, setTab] = useState<DashTab>("home");
  const [sample, setSample] = useState<ReturnType<typeof hospitalSample> | null>(null);
  useEffect(() => setSample(hospitalSample()), []); // times are relative to now, so only in the browser

  if (!sample) return <div className="h-96 animate-pulse rounded-2xl bg-slate-100" />;
  const nothing = async () => false;
  return (
    <HospitalDashboard
      {...sample}
      tab={tab}
      mode="sample"
      hi={hi}
      busy={false}
      go={setTab}
      savePortal={nothing}
      saveBusiness={nothing}
      tools={
        <Link href="/hospital/register" className={primaryBtn}>
          {hi ? "अपना डैशबोर्ड पाएँ" : "Get yours free"} <ArrowRight className="h-4 w-4" />
        </Link>
      }
      notice={
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">
          {hi ? "यह नमूना है। अस्पताल, मरीज़ और सारे आँकड़े बनाए हुए हैं।" : "This is a sample. The hospital, the patients and all numbers are made up."}
        </p>
      }
    />
  );
}
