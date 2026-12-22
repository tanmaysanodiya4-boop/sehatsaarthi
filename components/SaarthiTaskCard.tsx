"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, X } from "lucide-react";
import type { AssistantTask } from "@/lib/assistant/types";

const WAIT_MS = 2500;

/**
 * The page Saarthi is about to open. It opens by itself after a moment, and "Stay here" stops it,
 * so the user can read the reply first and is never moved without a way to say no.
 */
export function SaarthiTaskCard({
  task,
  hi,
  live,
  onOpen,
}: {
  task: AssistantTask;
  hi: boolean;
  /** True only for a reply that just arrived, so old messages never navigate again. */
  live: boolean;
  onOpen?: () => void;
}) {
  const router = useRouter();
  const [counting, setCounting] = useState(live && task.autoOpen);
  const done = useRef(false);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  const open = React.useCallback(() => {
    if (done.current) return;
    done.current = true;
    setCounting(false);
    router.push(task.href);
    onOpenRef.current?.();
  }, [router, task.href]);

  useEffect(() => {
    if (!live) setCounting(false);
  }, [live]);

  useEffect(() => {
    if (!counting) return;
    const id = window.setTimeout(open, WAIT_MS);
    return () => window.clearTimeout(id);
  }, [counting, open]);

  return (
    <div className="overflow-hidden rounded-xl bg-white ring-1 ring-brand-200" role="group" aria-label={hi ? "सारथी यह खोल रहा है" : "Saarthi is opening this"}>
      <div className="flex items-center gap-2 p-2">
        <button
          type="button"
          onClick={() => {
            done.current = false;
            open();
          }}
          className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 rounded-lg bg-brand-700 px-3 py-2 text-left text-sm font-bold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:ring-offset-2"
        >
          <span className="min-w-0 break-words">{hi ? task.titleHi : task.titleEn}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
        {counting && (
          <button
            type="button"
            onClick={() => setCounting(false)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            {hi ? "यहीं रहें" : "Stay here"}
          </button>
        )}
      </div>
      {counting && (
        <div className="h-1 bg-brand-100" aria-hidden>
          <div className="saarthi-fill h-full bg-marigold" style={{ animationDuration: `${WAIT_MS}ms` }} />
        </div>
      )}
    </div>
  );
}
