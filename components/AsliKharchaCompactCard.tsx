"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { formatInr } from "./CostCharts";

interface AsliKharchaCompactCardProps {
  treatmentId?: string;
  hospitalId?: string;
  stickerSample?: number;
  realSample?: number;
}

/**
 * Compact cross-module card embedded on /cost and /compare inviting the user
 * to inspect their full "Asli Kharcha" (Real Out-of-Pocket Cost).
 */
export function AsliKharchaCompactCard({
  treatmentId,
  hospitalId,
  stickerSample,
  realSample,
}: AsliKharchaCompactCardProps) {
  const { t } = useLang();
  const ak = t.asliKharchaPage;

  const params = new URLSearchParams();
  if (treatmentId) params.set("treatment", treatmentId);
  if (hospitalId) params.set("hospital", hospitalId);
  const href = params.toString()
    ? `/asli-kharcha?${params.toString()}`
    : "/asli-kharcha";

  return (
    <section className="rounded-2xl border-2 border-[#0F766E]/30 bg-gradient-to-r from-teal-50/90 via-white to-emerald-50/60 p-5 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E] px-2.5 py-0.5 text-[11px] font-bold text-white">
            <Sparkles className="h-3 w-3" />
            <span>Asli Kharcha</span>
          </div>
          <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
            {ak.compactTitle}
          </h3>
          <p className="text-xs text-slate-600 sm:text-sm">{ak.compactSub}</p>
          {stickerSample !== undefined && realSample !== undefined && (
            <p className="pt-1 text-xs font-bold text-[#0F766E]">
              {ak.heroStickerLabel}: {formatInr(stickerSample)} →{" "}
              {ak.heroRealLabel}: {formatInr(realSample)}
            </p>
          )}
        </div>

        <Link
          href={href}
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#115E59] sm:text-sm"
        >
          <span>{ak.compactCta}</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
