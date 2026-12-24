"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * App-wide "smooth" layer: a block that appears later (tab switch, filter results, chat reply,
 * loaded data) fades in softly instead of popping.
 * It never hides anything that is waiting further down the page, so scrolling never shows a blank
 * space, and it only touches opacity, which phones animate without slowing the scroll.
 */
const SKIP = ".sehat-reveal, [data-no-motion], [role='dialog'], [role='menu'], .sticky, .fixed, svg, .leaflet-container, .recharts-wrapper";
const MAX_AT_ONCE = 12;

export function SmoothMotion() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined" || typeof MutationObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const main = document.querySelector("main");
    if (!main || typeof main.animate !== "function") return;

    const startedAt = Date.now();
    let pending: HTMLElement[] = [];
    let raf = 0;
    const flush = () => {
      raf = 0;
      const vh = window.innerHeight;
      const show = pending
        .slice(0, MAX_AT_ONCE)
        .filter((el) => el.isConnected && !el.closest(SKIP))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.height >= 24 && r.top < vh && r.bottom > 0;
        });
      pending = [];
      for (const el of show) el.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    };
    const mo = new MutationObserver((records) => {
      if (Date.now() - startedAt < 500) return; // the page-in animation covers the first render
      for (const rec of records) {
        rec.addedNodes.forEach((n) => {
          if (n instanceof HTMLElement && pending.length < MAX_AT_ONCE) pending.push(n);
        });
      }
      if (pending.length && !raf) raf = window.requestAnimationFrame(flush);
    });
    mo.observe(main, { childList: true, subtree: true });

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      mo.disconnect();
    };
  }, [pathname]);

  return null;
}
