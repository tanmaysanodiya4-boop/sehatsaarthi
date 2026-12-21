"use client";

import React, { useEffect, useRef, useState } from "react";
import { HeartPulse } from "lucide-react";

/** True once the element has scrolled into view (stays true). */
export function useInView<T extends Element>(rootMargin = "0px 0px -12% 0px") {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin, threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView, rootMargin]);
  return { ref, inView };
}

/** Fades/slides its children in when they scroll into view. */
export function Reveal({
  children,
  delay = 0,
  className = "",
  as: Tag = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article";
}) {
  const { ref, inView } = useInView<HTMLDivElement>();
  return (
    <Tag
      ref={ref as React.Ref<never>}
      className={`sehat-reveal ${inView ? "is-visible" : ""} ${className}`}
      style={{ ["--reveal-delay" as string]: `${delay}ms` }}
    >
      {children}
    </Tag>
  );
}

/** Counts up to `value` once visible. */
export function CountUp({ value, duration = 1400, format }: { value: number; duration?: number; format?: (n: number) => string }) {
  const { ref, inView } = useInView<HTMLSpanElement>();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || value <= 0 || document.hidden) {
      setShown(value);
      return;
    }
    // A plain timer (not requestAnimationFrame) so the number always lands, even where frames are throttled.
    const start = Date.now();
    const t = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p >= 1) clearInterval(t);
    }, 33);
    return () => clearInterval(t);
  }, [inView, value, duration]);
  return <span ref={ref}>{format ? format(shown) : shown.toLocaleString("en-IN")}</span>;
}

const SPLASH_KEY = "sehat_v1_home_splash";

/**
 * A short (~1 s) heartbeat intro shown once per browser session on the home page.
 * Skipped for reduced-motion users. Never blocks: the page renders underneath.
 */
export function HomeSplash({ lang }: { lang: "en" | "hi" }) {
  const [phase, setPhase] = useState<"hidden" | "show" | "out">("hidden");
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SPLASH_KEY)) return;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      window.sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      return;
    }
    setPhase("show");
    const t1 = setTimeout(() => setPhase("out"), 1150);
    const t2 = setTimeout(() => setPhase("hidden"), 1600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);
  if (phase === "hidden") return null;
  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-b from-[#F3FBF8] to-[#E6F5F0] ${
        phase === "out" ? "sehat-splash-out" : ""
      }`}
    >
      <div className="relative flex h-20 w-20 items-center justify-center">
        <span className="sehat-ring absolute inset-0 rounded-3xl bg-teal-400/40" />
        <span className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-500 to-[#0F766E] text-white shadow-xl">
          <HeartPulse className="h-10 w-10" />
        </span>
      </div>
      <svg viewBox="0 0 200 40" className="mt-6 h-10 w-56" fill="none">
        <path
          className="sehat-ecg"
          d="M0 20 H60 L70 20 L78 6 L88 34 L96 12 L102 20 H200"
          stroke="#0F766E"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <p className="mt-3 text-sm font-semibold text-[#0F766E]">
        {lang === "hi" ? "सेहतसारथी · आपके साथ" : "SehatSaarthi · with you, every step"}
      </p>
    </div>
  );
}
