"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * App-wide "smooth" layer, so every page feels like the home page:
 *  1. Cards and sections that start below the fold fade/slide in as they scroll into view.
 *  2. Blocks that appear later (tab switch, filter results, chat replies, loaded data)
 *     fade in softly instead of popping.
 * Pure progressive enhancement: works on existing markup, does nothing for
 * reduced-motion users, and never hides content that is already on screen.
 */
const CANDIDATES =
  "section, article, li, form, table, .rounded-xl, .rounded-2xl, .rounded-3xl, [class*='rounded-[']";
const SKIP = ".sehat-reveal, [data-no-motion], [role='dialog'], [role='menu'], .sticky, .fixed";

export function SmoothMotion() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const main = document.querySelector("main");
    if (!main) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          // small stagger for siblings revealed together
          const idx = Number(el.dataset.smoothIdx ?? 0);
          el.style.transitionDelay = `${Math.min(idx, 5) * 60}ms`;
          el.classList.add("is-in");
          io.unobserve(el);
          // Hand the element back to its own hover transitions once it has arrived.
          window.setTimeout(() => {
            el.classList.remove("sehat-auto", "is-in");
            el.style.transitionDelay = "";
          }, 900 + Math.min(idx, 5) * 60);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );

    const marked = new WeakSet<Element>();
    const scan = (root: Element) => {
      const vh = window.innerHeight;
      let batch = 0;
      root.querySelectorAll<HTMLElement>(CANDIDATES).forEach((el) => {
        if (marked.has(el) || el.closest(SKIP)) return;
        // an ancestor already animates as a block
        const anc = el.parentElement?.closest(".sehat-auto");
        if (anc) return;
        const r = el.getBoundingClientRect();
        if (r.height < 24 || r.height > vh * 0.9) return; // too small, or too tall to animate as one piece
        if (r.top < vh * 0.92) return; // already visible: never hide what the user can see
        marked.add(el);
        el.classList.add("sehat-auto");
        el.dataset.smoothIdx = String(batch++ % 6);
        io.observe(el);
      });
    };

    // Failsafe: anything marked that is on screen gets shown, even if the observer missed it
    // (re-rendered nodes, clipped containers). Content must never stay invisible.
    let checkRaf = 0;
    const revealOnScreen = () => {
      checkRaf = 0;
      const vh = window.innerHeight;
      document.querySelectorAll<HTMLElement>(".sehat-auto:not(.is-in)").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < vh * 0.95 && r.bottom > 0) {
          el.classList.add("is-in");
          io.unobserve(el);
          window.setTimeout(() => el.classList.remove("sehat-auto", "is-in"), 900);
        }
      });
    };
    const onScroll = () => {
      if (!checkRaf) checkRaf = window.requestAnimationFrame(revealOnScreen);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const failsafe = window.setInterval(revealOnScreen, 1200);

    // First scan after the page-in animation has settled and data had a moment to render.
    const t1 = window.setTimeout(() => scan(main), 120);
    const t2 = window.setTimeout(() => scan(main), 900);
    const startedAt = Date.now();

    // Soft fade for blocks that appear later inside the page.
    let pending: HTMLElement[] = [];
    let raf = 0;
    const flush = () => {
      raf = 0;
      const vh = window.innerHeight;
      for (const el of pending) {
        if (!el.isConnected || el.closest(SKIP) || el.closest(".sehat-auto:not(.is-in)")) continue;
        const r = el.getBoundingClientRect();
        if (r.height < 16) continue;
        if (r.top > vh) {
          scan(el.parentElement ?? el);
          continue;
        }
        el.classList.remove("sehat-appear");
        void el.offsetWidth; // restart the animation
        el.classList.add("sehat-appear");
      }
      pending = [];
    };
    const mo = new MutationObserver((records) => {
      if (Date.now() - startedAt < 500) return; // the page-in animation covers the first render
      for (const rec of records) {
        rec.addedNodes.forEach((n) => {
          if (n instanceof HTMLElement && !n.classList.contains("sehat-auto")) pending.push(n);
        });
      }
      if (pending.length && !raf) raf = window.requestAnimationFrame(flush);
    });
    mo.observe(main, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(t1);
      window.clearInterval(failsafe);
      window.removeEventListener("scroll", onScroll);
      if (checkRaf) window.cancelAnimationFrame(checkRaf);
      // never leave anything hidden when leaving the page
      document.querySelectorAll(".sehat-auto").forEach((el) => el.classList.remove("sehat-auto", "is-in"));
      window.clearTimeout(t2);
      if (raf) window.cancelAnimationFrame(raf);
      mo.disconnect();
      io.disconnect();
    };
  }, [pathname]);

  return null;
}
