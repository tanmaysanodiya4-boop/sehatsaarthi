"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarPlus,
  Clock,
  Download,
  Edit3,
  IndianRupee,
  MapPin,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { MyHospitalRequests } from "@/components/MyHospitalRequests";
import {
  buildIcsContent,
  computeDaysLeft,
  formatAppointmentDateWithWeekday,
  partitionAppointments,
  toIsoDateString,
  useAppointments,
  type AppointmentItem,
} from "@/lib/appointments";

const STATUS_BADGE: Record<
  AppointmentItem["status"],
  { cls: string; en: string; hi: string }
> = {
  planned: {
    cls: "bg-slate-100 text-slate-800 border-slate-200",
    en: "Planned",
    hi: "नियोजित",
  },
  requested: {
    cls: "bg-amber-50 text-amber-800 border-amber-200",
    en: "Requested",
    hi: "अनुरोधित",
  },
  confirmed: {
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
    en: "Confirmed",
    hi: "पुष्ट",
  },
  cancelled: {
    cls: "bg-red-50 text-red-700 border-red-200",
    en: "Cancelled",
    hi: "रद्द",
  },
};

export default function AppointmentsPage() {
  const { lang } = useLang();
  const {
    appointments,
    loaded,
    updateAppointment,
    deleteAppointment,
    clearAll,
  } = useAppointments();

  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editBudget, setEditBudget] = useState(0);
  const [editNote, setEditNote] = useState("");
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [notifyFeedback, setNotifyFeedback] = useState<string | null>(null);

  const { upcoming, past } = useMemo(
    () => partitionAppointments(appointments),
    [appointments]
  );

  const list = tab === "upcoming" ? upcoming : past;
  const todayIso = toIsoDateString();

  const startEdit = (item: AppointmentItem) => {
    setEditingId(item.id);
    setEditDate(item.appointmentDate || todayIso);
    setEditTime(item.time || "");
    setEditBudget(item.budget);
    setEditNote(item.note || "");
  };

  const saveEdit = async (id: string) => {
    await updateAppointment(id, {
      appointmentDate: editDate,
      time: editTime || undefined,
      budget: Math.max(0, Math.round(editBudget)),
      note: editNote.trim() || undefined,
    });
    setEditingId(null);
  };

  const downloadIcs = (item: AppointmentItem) => {
    const ics = buildIcsContent(item);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sehatsaarthi-appointment-${item.appointmentDate || item.id}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const requestBrowserReminder = async (item: AppointmentItem) => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifyFeedback(
        lang === "hi"
          ? "यह ब्राउज़र नोटिफ़िकेशन का समर्थन नहीं करता। कृपया .ics कैलेंडर फ़ाइल डाउनलोड करें।"
          : "Browser notifications are unavailable here. Download the .ics calendar file instead."
      );
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      new Notification(`SehatSaarthi Reminder: ${item.hospitalName}`, {
        body: `${item.treatmentName || item.treatmentId} on ${formatAppointmentDateWithWeekday(
          item.appointmentDate,
          lang
        )}`,
      });
      setNotifyFeedback(
        lang === "hi"
          ? "रिमाइंडर नोटिफ़िकेशन सक्षम हो गया।"
          : "Browser notification triggered for this appointment."
      );
    } else {
      setNotifyFeedback(
        lang === "hi"
          ? "नोटिफ़िकेशन अनुमति नहीं मिली। आप .ics फ़ाइल सहेज सकते हैं।"
          : "Notification permission was declined. You can still save the .ics calendar event."
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
            <Calendar className="h-3.5 w-3.5" />
            {lang === "hi" ? "मेरे अपॉइंटमेंट्स और बजट" : "My Appointments & Budgets"}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {lang === "hi" ? "आगामी अस्पताल विज़िट" : "Your Care Appointments"}
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            {lang === "hi"
              ? "यह आपका अपॉइंटमेंट रिमाइंडर सहेजता है। जब तक अस्पताल पुष्टि न करे, यह पक्की बुकिंग नहीं है।"
              : "This saves your appointment reminder. It is not a booking until the hospital confirms."}
          </p>
        </div>

        <Link
          href="/cost"
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" />
          <span>{lang === "hi" ? "खर्च से नया जोड़ें" : "Estimate & Add New"}</span>
        </Link>
      </div>

      <MyHospitalRequests />

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab("upcoming")}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "upcoming"
              ? "bg-brand-700 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          {lang === "hi" ? "आगामी" : "Upcoming"} ({upcoming.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("past")}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "past"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          {lang === "hi" ? "पिछले / रद्द" : "Past & Cancelled"} ({past.length})
        </button>
      </div>

      {notifyFeedback && (
        <div className="flex items-center justify-between rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-xs font-medium text-brand-900">
          <span>{notifyFeedback}</span>
          <button
            type="button"
            onClick={() => setNotifyFeedback(null)}
            className="font-bold underline"
          >
            OK
          </button>
        </div>
      )}

      {/* Content */}
      {!loaded ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <CalendarPlus className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {tab === "upcoming"
              ? lang === "hi"
                ? "कोई आगामी अपॉइंटमेंट नहीं है"
                : "No upcoming appointments yet"
              : lang === "hi"
              ? "कोई पिछला अपॉइंटमेंट नहीं है"
              : "No past or cancelled appointments"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            {lang === "hi"
              ? "इलाज खर्च अनुमानक, असली खर्च या तुलना पेज से बजट तय करें और यहाँ अपॉइंटमेंट सहेजें।"
              : "Pick a treatment in the Cost Estimator, Asli Kharcha, or Hospital Compare and save your planned budget & visit date."}
          </p>
          <Link
            href="/cost"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-800"
          >
            {lang === "hi" ? "खर्च अनुमानक पर जाएं" : "Go to Cost Estimator"}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {list.map((item) => {
            const days = item.appointmentDate
              ? computeDaysLeft(item.appointmentDate)
              : null;
            const st = STATUS_BADGE[item.status] ?? STATUS_BADGE.planned;
            const isEditing = editingId === item.id;

            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}
                        >
                          {lang === "hi" ? st.hi : st.en}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                          <Calendar className="h-3.5 w-3.5 text-brand-700" />
                          {formatAppointmentDateWithWeekday(item.appointmentDate, lang)}
                        </span>
                        {item.time && (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <Clock className="h-3.5 w-3.5" />
                            {item.time}
                          </span>
                        )}
                      </div>

                      <h2 className="text-lg font-extrabold text-slate-900">
                        {item.hospitalName}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="font-semibold text-brand-700">
                          {item.treatmentName || item.treatmentId}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {item.city}
                        </span>
                        {item.department && <span>· {item.department}</span>}
                      </div>
                    </div>

                    <div className="rounded-xl bg-brand-50/70 px-3.5 py-2 text-right ring-1 ring-brand-100">
                      <div className="text-[11px] font-medium text-brand-800">
                        {lang === "hi" ? "नियोजित बजट" : "Planned Budget"}
                      </div>
                      <div className="inline-flex items-center text-base font-extrabold text-slate-900">
                        <IndianRupee className="h-3.5 w-3.5" />
                        {item.budget.toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>

                  {item.note && !isEditing && (
                    <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      {item.note}
                    </p>
                  )}

                  {/* Inline Edit Form */}
                  {isEditing && (
                    <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-3">
                      <div>
                        <label className="font-bold text-slate-700">Date</label>
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700">Time</label>
                        <input
                          type="time"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700">Budget (INR)</label>
                        <input
                          type="number"
                          min={0}
                          value={editBudget}
                          onChange={(e) => setEditBudget(Number(e.target.value) || 0)}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="font-bold text-slate-700">Note</label>
                        <input
                          type="text"
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                        />
                      </div>
                      <div className="flex gap-2 sm:col-span-3">
                        <button
                          type="button"
                          onClick={() => saveEdit(item.id)}
                          className="rounded-lg bg-brand-700 px-3 py-1.5 font-bold text-white"
                        >
                          Save Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{lang === "hi" ? "संपादित करें" : "Edit"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => downloadIcs(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>.ics Calendar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => requestBrowserReminder(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Bell className="h-3.5 w-3.5" />
                      <span>{lang === "hi" ? "ब्राउज़र रिमाइंडर" : "Notify me"}</span>
                    </button>

                    {item.status !== "cancelled" && (
                      <button
                        type="button"
                        onClick={() => updateAppointment(item.id, { status: "cancelled" })}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{lang === "hi" ? "रद्द करें" : "Cancel"}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => deleteAppointment(item.id)}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{lang === "hi" ? "हटाएं" : "Delete"}</span>
                    </button>
                  </div>
                </div>

                {/* Full-width RED Reminder Bar directly below card */}
                <div
                  className={`flex w-full items-center justify-between px-5 py-2.5 text-xs font-bold text-white ${
                    item.status === "cancelled" || days?.isPast
                      ? "bg-red-700/80"
                      : "bg-red-600"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    {item.status === "cancelled"
                      ? lang === "hi"
                        ? "रद्द अपॉइंटमेंट"
                        : "Cancelled Appointment"
                      : days
                      ? lang === "hi"
                        ? days.labelHi
                        : days.labelEn
                      : lang === "hi"
                      ? "तिथि तय नहीं — संपादित करके तिथि जोड़ें"
                      : "No date chosen — click Edit to schedule"}
                  </span>
                  <span>
                    {formatAppointmentDateWithWeekday(item.appointmentDate, lang)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Privacy & Delete All Data Section */}
      <section className="rounded-2xl border border-red-200 bg-red-50/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-slate-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <strong className="text-slate-900">
                {lang === "hi" ? "मेरा सभी स्थानीय डेटा हटाएं" : "Delete all my local data"}
              </strong>
              <p className="mt-0.5 text-slate-600">
                {lang === "hi"
                  ? "यह आपके ब्राउज़र से सभी अपॉइंटमेंट्स, असिस्टेंट मेमोरी और तुलना चयन स्थायी रूप से हटा देगा।"
                  : "Permanently clears all saved appointments, comparison selections, and assistant memory from this browser."}
              </p>
            </div>
          </div>

          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{lang === "hi" ? "सभी डेटा हटाएं" : "Delete all my data"}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await clearAll();
                  setConfirmWipe(false);
                }}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
              >
                {lang === "hi" ? "हां, सब मिटाएं" : "Confirm Delete All"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                {lang === "hi" ? "रद्द करें" : "Cancel"}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
