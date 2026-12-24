"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Keeps phone screens calm: one line that opens on tap. From tablet size up it is always open.
 * The content stays in the page, so nothing is lost and the state of anything inside is kept.
 */
export function PhoneFold({
  title,
  hint,
  children,
  className = "",
  bodyClassName = "",
  defaultOpen = false,
  heading = "h2",
  from = "md",
  id: anchor,
}: {
  title: ReactNode;
  /** Short value shown under the title while closed, so people know what is inside. */
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  defaultOpen?: boolean;
  heading?: "h2" | "h3" | "div";
  /** Screen size from which the content is always open. */
  from?: "md" | "lg";
  /** Anchor: the block opens by itself when a link points at it. */
  id?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  useEffect(() => {
    if (!anchor) return;
    const sync = () => window.location.hash === `#${anchor}` && setOpen(true);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [anchor]);
  const H = heading;
  const lg = from === "lg";
  return (
    <section id={anchor} className={className}>
      <H className={`hidden text-lg font-bold text-slate-900 ${lg ? "lg:block" : "md:block"}`}>{title}</H>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-[48px] w-full items-center gap-3 text-left ${lg ? "lg:hidden" : "md:hidden"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-slate-900">{title}</span>
          {hint && !open && <span className="mt-0.5 block truncate text-sm text-slate-600">{hint}</span>}
        </span>
        <ChevronDown aria-hidden className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={id} className={`${open ? "block" : "hidden"} pt-4 ${lg ? "lg:block" : "md:block"} ${bodyClassName}`}>
        {children}
      </div>
    </section>
  );
}
