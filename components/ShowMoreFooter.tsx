"use client";

import React from "react";
import { ChevronDown, Loader2 } from "lucide-react";

export const INITIAL_PAGE_SIZE = 3;
export const PAGE_SIZE = 5;
export const HOSPITAL_OVERFLOW_THRESHOLD = 12;
export const HOSPITAL_INITIAL_SIZE = 6;
export const HOSPITAL_PAGE_SIZE = 6;

interface ShowMoreFooterProps {
  shownCount: number;
  totalCount: number;
  hasMore: boolean;
  loadingMore: boolean;
  onShowMore: () => void;
  nounEn: string;
  nounHi: string;
  lang: "en" | "hi";
  announcement?: string;
}

/**
 * Shared accessible pagination footer ("Showing X of Y ..." + "Show more" button
 * with spinner and aria-live announcements). Used across Doctors & Hospitals lists.
 */
export const ShowMoreFooter = React.memo(function ShowMoreFooter({
  shownCount,
  totalCount,
  hasMore,
  loadingMore,
  onShowMore,
  nounEn,
  nounHi,
  lang,
  announcement,
}: ShowMoreFooterProps) {
  if (totalCount === 0 && !loadingMore) return null;

  return (
    <div className="flex flex-col items-center gap-3 pt-2 text-center">
      <p className="text-xs font-semibold text-slate-600">
        {lang === "hi"
          ? `${totalCount} में से ${shownCount} ${nounHi} दिख रहे हैं`
          : `Showing ${shownCount} of ${totalCount} ${nounEn}`}
      </p>

      {hasMore && (
        <button
          type="button"
          onClick={onShowMore}
          disabled={loadingMore}
          aria-busy={loadingMore}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-800 shadow-xs transition hover:border-[#0F766E] hover:text-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loadingMore ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
              <span>{lang === "hi" ? "लोड हो रहा है..." : "Loading..."}</span>
            </>
          ) : (
            <>
              <span>{lang === "hi" ? "और दिखाएँ" : "Show more"}</span>
              <ChevronDown className="h-4 w-4 text-[#0F766E]" />
            </>
          )}
        </button>
      )}

      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement ||
          (lang === "hi"
            ? `${totalCount} में से ${shownCount} ${nounHi} दिख रहे हैं`
            : `Showing ${shownCount} of ${totalCount} ${nounEn}`)}
      </span>
    </div>
  );
});
