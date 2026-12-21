"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Globe } from "lucide-react";
import { useLang, type Lang } from "@/lib/i18n";

export interface LanguageOption {
  code: Lang;
  label: string;
  short: string;
}

/**
 * Configured languages. When > 2 options exist, the control automatically
 * switches from the flipping medicine-tablet capsule to an accessible popover menu.
 */
export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "en", label: "English", short: "EN" },
  { code: "hi", label: "हिन्दी", short: "हिं" },
];

const FLIP_DURATION_MS = 450;
const MIDPOINT_MS = 225;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : useEffect;

/**
 * Medicine-tablet capsule language toggle for 2 languages (EN <-> हिं) with
 * 3D rotateY(180deg) flip, midpoint switch, prefers-reduced-motion support,
 * rapid-click protection, and automatic popover fallback when > 2 languages exist.
 */
export function LanguageCapsule({
  onBeforeOpenPopover,
}: {
  onBeforeOpenPopover?: () => void;
}) {
  const { lang, setLang } = useLang();

  // Popover fallback state when > 2 languages are configured later
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Capsule state
  const [visualAngle, setVisualAngle] = useState<number>(() =>
    lang === "hi" ? 180 : 0
  );
  const [hasTransition, setHasTransition] = useState(false);
  const [fadePulse, setFadePulse] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const isFlippingRef = useRef(false);
  const queuedFlipRef = useRef(false);
  const midTimerRef = useRef<number | null>(null);
  const endTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Keep tablet face synced on initial load/reload or external lang changes WITHOUT flipping
  useIsomorphicLayoutEffect(() => {
    if (isFlippingRef.current) return;
    const oddHalfTurns = Math.abs(Math.round(visualAngle / 180)) % 2 === 1;
    const currentlyShowingHindi = oddHalfTurns;
    if (currentlyShowingHindi !== (lang === "hi")) {
      setHasTransition(false);
      setVisualAngle(lang === "hi" ? 180 : 0);
    }
  }, [lang, visualAngle]);

  // Outside click / Escape for >2 languages popover fallback
  useEffect(() => {
    if (!popoverOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popoverOpen]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (midTimerRef.current !== null) window.clearTimeout(midTimerRef.current);
      if (endTimerRef.current !== null) window.clearTimeout(endTimerRef.current);
    };
  }, []);

  const runFlip = (fromLang: Lang) => {
    const nextLang: Lang = fromLang === "en" ? "hi" : "en";

    if (prefersReducedMotion) {
      if (endTimerRef.current !== null) window.clearTimeout(endTimerRef.current);
      setHasTransition(false);
      setFadePulse(true);
      setLang(nextLang);
      setVisualAngle(nextLang === "hi" ? 180 : 0);
      setAnnouncement(
        nextLang === "hi"
          ? "Language switched to Hindi. भाषा हिन्दी में बदली गई।"
          : "Language switched to English."
      );
      endTimerRef.current = window.setTimeout(() => {
        setFadePulse(false);
      }, 130);
      return;
    }

    isFlippingRef.current = true;
    setHasTransition(true);
    setVisualAngle((prev) => prev + 180);

    midTimerRef.current = window.setTimeout(() => {
      setLang(nextLang);
    }, MIDPOINT_MS);

    endTimerRef.current = window.setTimeout(() => {
      isFlippingRef.current = false;
      setAnnouncement(
        nextLang === "hi"
          ? "Language switched to Hindi. भाषा हिन्दी में बदली गई।"
          : "Language switched to English."
      );
      if (queuedFlipRef.current) {
        queuedFlipRef.current = false;
        runFlip(nextLang);
      }
    }, FLIP_DURATION_MS);
  };

  const handleToggleClick = () => {
    onBeforeOpenPopover?.();
    if (isFlippingRef.current) {
      // Rapid-click protection: coalesce rapid taps cleanly so angle never sticks half-way
      queuedFlipRef.current = !queuedFlipRef.current;
      return;
    }
    runFlip(lang);
  };

  // Extensibility branch: >2 languages switches seamlessly to a compact popover list
  if (LANGUAGE_OPTIONS.length > 2) {
    const current =
      LANGUAGE_OPTIONS.find((opt) => opt.code === lang) ?? LANGUAGE_OPTIONS[0];
    return (
      <div ref={popoverRef} className="relative">
        <button
          type="button"
          onClick={() => {
            onBeforeOpenPopover?.();
            setPopoverOpen((v) => !v);
          }}
          aria-expanded={popoverOpen}
          aria-haspopup="menu"
          aria-label={lang === "hi" ? "भाषा बदलें" : "Choose language"}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-teal-300"
        >
          <Globe className="h-3.5 w-3.5 text-teal-200" />
          <span>{current.short}</span>
          <ChevronDown className="h-3 w-3 opacity-80" />
        </button>

        {popoverOpen && (
          <div
            role="menu"
            aria-label="Languages"
            className="absolute right-0 z-50 mt-2 w-40 rounded-2xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-xl"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                role="menuitemradio"
                aria-checked={lang === opt.code}
                onClick={() => {
                  setLang(opt.code);
                  setPopoverOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  lang === opt.code
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>{opt.label}</span>
                <span className="text-[11px] font-bold opacity-75">
                  {opt.short}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const ariaLabel =
    lang === "en"
      ? "Language: English. Switch to Hindi"
      : "Language: Hindi. Switch to English";

  return (
    <div
      className="relative inline-flex shrink-0 items-center"
      style={{ perspective: "700px" }}
    >
      <button
        type="button"
        onClick={handleToggleClick}
        aria-label={ariaLabel}
        title={lang === "en" ? "Switch to हिन्दी" : "Switch to English"}
        className="relative h-[44px] w-[76px] shrink-0 cursor-pointer rounded-full p-0 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B2523]"
      >
        <span
          className="relative block h-full w-full"
          style={{
            transformStyle: "preserve-3d",
            transform: prefersReducedMotion
              ? "none"
              : `rotateY(${visualAngle}deg)`,
            transition: prefersReducedMotion
              ? "opacity 130ms ease-in-out"
              : hasTransition
              ? `transform ${FLIP_DURATION_MS}ms ease-in-out`
              : "none",
            opacity: fadePulse ? 0.45 : 1,
          }}
        >
          {/* English Face: White capsule, teal text, subtle tablet score line */}
          <span
            aria-hidden={lang !== "en"}
            className={`absolute inset-0 flex flex-col items-center justify-center rounded-full border border-teal-200 bg-white text-[#0F766E] shadow-xs ${
              prefersReducedMotion && lang !== "en" ? "hidden" : ""
            }`}
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: "rotateY(0deg)",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-[#0F766E]/20"
            />
            <span className="relative z-10 text-xs font-extrabold leading-none tracking-wider">
              EN
            </span>
            <span className="relative z-10 mt-1 hidden text-[9px] font-semibold leading-none text-teal-800/80 sm:block">
              English
            </span>
          </span>

          {/* Hindi Face: Teal capsule, white text + light border, Noto Sans Devanagari */}
          <span
            aria-hidden={lang !== "hi"}
            className={`absolute inset-0 flex flex-col items-center justify-center rounded-full border border-teal-200/80 bg-[#0F766E] text-white shadow-xs ${
              prefersReducedMotion && lang !== "hi" ? "hidden" : ""
            }`}
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: prefersReducedMotion ? "none" : "rotateY(180deg)",
              fontFamily: "var(--font-devanagari), var(--font-inter), sans-serif",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-white/30"
            />
            <span className="relative z-10 text-xs font-extrabold leading-none">
              हिं
            </span>
            <span className="relative z-10 mt-1 text-[9px] font-semibold leading-none text-teal-50/90">
              हिन्दी
            </span>
          </span>
        </span>
      </button>

      {/* Polite screen-reader announcement after language swap completes */}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </div>
  );
}
