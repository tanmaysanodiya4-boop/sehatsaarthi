"use client";

import React, { useEffect, useRef, useState } from "react";
import { HeartPulse } from "lucide-react";

/** True once the element has scrolled into view (stays true). */
export function useInView<T extends Element>(rootMargin = "0px 0px -12% 0px", threshold = 0.12) {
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
      { rootMargin, threshold }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView, rootMargin, threshold]);
  return { ref, inView };
}

/**
 * Slides its children up a little as they reach the screen. The content is never hidden first, so a
 * fast scroll (or a slow phone) never meets a blank space.
 */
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
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined" || typeof el.animate !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already on screen: leave it still
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        el.animate(
          [{ opacity: 0.35, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
          { duration: 420, delay: Math.min(delay, 120), easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" }
        );
      },
      { rootMargin: "0px 0px 4% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [delay]);
  return (
    <Tag ref={ref as React.Ref<never>} className={`sehat-reveal ${className}`}>
      {children}
    </Tag>
  );
}

/** Counts the last stretch up to `value` once visible. Before that it already shows the true number, never 0. */
export function CountUp({ value, duration = 900, format }: { value: number; duration?: number; format?: (n: number) => string }) {
  const { ref, inView } = useInView<HTMLSpanElement>();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!inView) {
      setShown(value);
      return;
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || value <= 0 || document.hidden) {
      setShown(value);
      return;
    }
    // A plain timer (not requestAnimationFrame) so the number always lands, even where frames are throttled.
    const start = Date.now();
    const t = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / duration);
      setShown(Math.round(value * (0.6 + 0.4 * (1 - Math.pow(1 - p, 3)))));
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
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-b from-cream to-brand-100 ${
        phase === "out" ? "sehat-splash-out" : ""
      }`}
    >
      <div className="relative flex h-20 w-20 items-center justify-center">
        <span className="sehat-ring absolute inset-0 rounded-3xl bg-brand-400/40" />
        <span className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-xl">
          <HeartPulse className="h-10 w-10" />
        </span>
      </div>
      <svg viewBox="0 0 200 40" className="mt-6 h-10 w-56" fill="none">
        <path
          className="sehat-ecg"
          d="M0 20 H60 L70 20 L78 6 L88 34 L96 12 L102 20 H200"
          stroke="#275636"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <p className="mt-3 text-sm font-semibold text-brand-700">
        {lang === "hi" ? "सेहतसारथी · आपके साथ" : "SehatSaarthi · with you, every step"}
      </p>
    </div>
  );
}
