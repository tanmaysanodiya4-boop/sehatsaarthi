"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Clock, IndianRupee } from "lucide-react";
import { useLang } from "@/lib/i18n";
import {
  computeDaysLeft,
  formatAppointmentDateWithWeekday,
  partitionAppointments,
  useAppointments,
} from "@/lib/appointments";

/**
 * Home page "Next appointment" widget using the same full-width RED days-left reminder bar.
 */
export function NextAppointmentWidget() {
  const { lang } = useLang();
  const { appointments, loaded } = useAppointments();

  const nextAppt = useMemo(() => {
    const { upcoming } = partitionAppointments(appointments);
    return upcoming.find((a) => Boolean(a.appointmentDate)) ?? upcoming[0] ?? null;
  }, [appointments]);

  if (!loaded || !nextAppt) return null;

  const days = nextAppt.appointmentDate
    ? computeDaysLeft(nextAppt.appointmentDate)
    : null;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            <Calendar className="h-3.5 w-3.5" />
            {lang === "hi" ? "अगला अपॉइंटमेंट" : "Next Appointment"}
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            {nextAppt.hospitalName}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              {nextAppt.treatmentName || nextAppt.treatmentId}
            </span>
            <span>· {nextAppt.city}</span>
            <span className="inline-flex items-center font-semibold text-[#0F766E]">
              · <IndianRupee className="h-3 w-3" />
              {nextAppt.budget.toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        <Link
          href="/appointments"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
        >
          <span>{lang === "hi" ? "सभी अपॉइंटमेंट्स देखें" : "Manage appointments"}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="flex w-full items-center justify-between bg-red-600 px-5 py-2.5 text-xs font-bold text-white">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" />
          {days
            ? lang === "hi"
              ? days.labelHi
              : days.labelEn
            : lang === "hi"
            ? "तिथि तय नहीं"
            : "Date pending"}
        </span>
        <span>
          {formatAppointmentDateWithWeekday(nextAppt.appointmentDate, lang)}
        </span>
      </div>
    </section>
  );
}
