"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, BellRing, CalendarClock } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { usePlans } from "@/lib/planStore";

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function UpcomingRemindersBanner({
  showOpenPlanLink = true,
}: {
  showOpenPlanLink?: boolean;
}) {
  const { t } = useLang();
  const ub = t.upcomingBanner;
  const { plans, hydrated } = usePlans();

  const upcoming = useMemo(() => {
    if (!hydrated || plans.length === 0) return [];
    const now = new Date();
    const todayStr = toLocalDateStr(now);
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = toLocalDateStr(tomorrow);

    const items: Array<{
      id: string;
      planName: string;
      title: string;
      dueDate: string;
      reminderTime: string;
      status: "overdue" | "today" | "tomorrow";
    }> = [];

    for (const plan of plans) {
      for (const chk of plan.checkpoints) {
        if (chk.done) continue;
        if (chk.dueDate < todayStr) {
          items.push({
            id: chk.id,
            planName: plan.treatmentName,
            title: chk.title,
            dueDate: chk.dueDate,
            reminderTime: chk.reminderTime,
            status: "overdue",
          });
        } else if (chk.dueDate === todayStr) {
          items.push({
            id: chk.id,
            planName: plan.treatmentName,
            title: chk.title,
            dueDate: chk.dueDate,
            reminderTime: chk.reminderTime,
            status: "today",
          });
        } else if (chk.dueDate === tomorrowStr) {
          items.push({
            id: chk.id,
            planName: plan.treatmentName,
            title: chk.title,
            dueDate: chk.dueDate,
            reminderTime: chk.reminderTime,
            status: "tomorrow",
          });
        }
      }
    }

    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5);
  }, [plans, hydrated]);

  if (!hydrated || upcoming.length === 0) return null;

  return (
    <div className="print:hidden rounded-2xl border border-teal-200 bg-teal-50/70 p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0F766E]">
          <BellRing className="h-4 w-4 shrink-0" />
          <span>{ub.title}</span>
        </div>

        {showOpenPlanLink && (
          <Link
            href="/plan"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0F766E] hover:underline"
          >
            <span>{ub.openPlan}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {upcoming.map((item) => (
          <div
            key={item.id}
            className="flex items-start justify-between gap-2 rounded-xl bg-white px-3 py-2.5 text-xs ring-1 ring-slate-200/80"
          >
            <div className="min-w-0">
              <p className="truncate font-bold text-slate-900">{item.title}</p>
              <p className="truncate text-[11px] text-slate-500">
                {item.planName} · {item.reminderTime}
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                item.status === "overdue"
                  ? "bg-red-100 text-red-700"
                  : item.status === "today"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-teal-100 text-[#0F766E]"
              }`}
            >
              <CalendarClock className="h-3 w-3" />
              {item.status === "overdue"
                ? ub.overdue
                : item.status === "today"
                ? ub.today
                : ub.tomorrow}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
