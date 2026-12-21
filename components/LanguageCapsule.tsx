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
 * Sleek 3D pharmaceutical-capsule language toggle (EN <-> हिं) with tactile specular
 * finish, etched score groove, midpoint language switch, prefers-reduced-motion support,
 * rapid-click coalescing, and automatic popover fallback when > 2 languages exist.
 */
export function LanguageCapsule({
  onBeforeOpenPopover,
}: {
  onBeforeOpenPopover?: () => void;
}) {
  const { lang, setLang } = useLang();

  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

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

  // Sync saved language immediately without flipping animation on page load/reload
  useIsomorphicLayoutEffect(() => {
    if (isFlippingRef.current) return;
    const oddHalfTurns = Math.abs(Math.round(visualAngle / 180)) % 2 === 1;
    if (oddHalfTurns !== (lang === "hi")) {
      setHasTransition(false);
      setVisualAngle(lang === "hi" ? 180 : 0);
    }
  }, [lang, visualAngle]);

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
      queuedFlipRef.current = !queuedFlipRef.current;
      return;
    }
    runFlip(lang);
  };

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
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-brand-400/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-brand-300"
        >
          <Globe className="h-3.5 w-3.5 text-brand-300" />
          <span>{current.short}</span>
          <ChevronDown className="h-3 w-3 opacity-80" />
        </button>

        {popoverOpen && (
          <div
            role="menu"
            aria-label="Languages"
            className="absolute right-0 z-50 mt-2 w-40 rounded-2xl border border-brand-500/25 bg-[#0B2320] p-1.5 text-white shadow-2xl"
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
                    ? "bg-brand-500/20 text-brand-200"
                    : "text-brand-50/80 hover:bg-white/10"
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
      style={{ perspective: "800px" }}
    >
      <button
        type="button"
        onClick={handleToggleClick}
        aria-label={ariaLabel}
        title={lang === "en" ? "Switch to हिन्दी" : "Switch to English"}
        className="group relative inline-flex h-9 w-[58px] shrink-0 sm:h-[44px] sm:w-[76px] cursor-pointer items-center justify-center rounded-full bg-white/[0.06] p-[3px] ring-1 ring-white/15 backdrop-blur-xs transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 focus-visible:ring-offset-night"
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
              ? `transform ${FLIP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
              : "none",
            opacity: fadePulse ? 0.45 : 1,
          }}
        >
          {/* English Face: Satin ivory capsule with soft specular highlight & etched score groove */}
          <span
            aria-hidden={lang !== "en"}
            className={`absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-full border border-white/80 bg-gradient-to-b from-white via-brand-50/90 to-slate-100 text-brand-700 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_2px_6px_rgba(0,0,0,0.28)] ${
              prefersReducedMotion && lang !== "en" ? "hidden" : ""
            }`}
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: "rotateY(0deg)",
            }}
          >
            {/* Tablet score groove */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-1/2 h-[1.5px] -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent via-brand-700/25 to-transparent"
            />
            <span className="relative z-10 text-[11px] font-extrabold leading-none tracking-wider">
              EN
            </span>
            <span className="relative z-10 mt-0.5 hidden text-[8.5px] font-bold leading-none text-brand-700/80 sm:block">
              English
            </span>
          </span>

          {/* Hindi Face: Emerald-teal gloss capsule with subtle border & Noto Sans Devanagari */}
          <span
            aria-hidden={lang !== "hi"}
            className={`absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-full border border-brand-300/60 bg-gradient-to-b from-[#14B8A6] via-brand-700 to-[#0D5F59] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_2px_6px_rgba(0,0,0,0.35)] ${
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
              className="pointer-events-none absolute inset-x-3 top-1/2 h-[1.5px] -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent via-white/35 to-transparent"
            />
            <span className="relative z-10 text-[11px] font-extrabold leading-none">
              हिं
            </span>
            <span className="relative z-10 mt-0.5 text-[8.5px] font-semibold leading-none text-brand-50/95">
              हिन्दी
            </span>
          </span>
        </span>
      </button>

      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </div>
  );
}
