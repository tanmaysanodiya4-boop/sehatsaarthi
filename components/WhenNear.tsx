"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Draws heavy content (charts, maps) only when it is about to reach the screen. Keeps its place meanwhile. */
export function WhenNear({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "300px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return (
    <div ref={ref} className={className}>
      {near ? children : <div aria-hidden className="h-full w-full rounded-xl bg-slate-100/70" />}
    </div>
  );
}
