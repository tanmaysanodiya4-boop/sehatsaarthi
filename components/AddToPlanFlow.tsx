"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  ChevronRight,
  IndianRupee,
  X,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { toIsoDateString, useAppointments } from "@/lib/appointments";
import { usePartners } from "@/components/PartnerRequestDialog";
import { consentText, consentTextHi } from "@/lib/business";

export interface AddToPlanFlowProps {
  treatmentId: string;
  treatmentName: string;
  hospitalId?: string | null;
  hospitalName?: string;
  city: string;
  department?: string;
  estimateLow?: number;
  estimateHigh: number;
  realOutOfPocketBudget?: number;
  buttonLabel?: string;
  buttonClassName?: string;
}

/**
 * Shared 2-step "Add to plan" -> "Add appointment" modal used on
 * /cost, /compare, and /asli-kharcha.
 */
export function AddToPlanFlow({
  treatmentId,
  treatmentName,
  hospitalId = null,
  hospitalName = "",
  city,
  department = "",
  estimateLow,
  estimateHigh,
  realOutOfPocketBudget,
  buttonLabel,
  buttonClassName,
}: AddToPlanFlowProps) {
  const { lang } = useLang();
  const { facilities } = useDataTrust();
  const { addAppointment } = useAppointments();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | "done">(1);

  const [useRealCost, setUseRealCost] = useState(Boolean(realOutOfPocketBudget));
  const [budget, setBudget] = useState<number>(
    realOutOfPocketBudget ?? estimateHigh
  );

  const todayIso = toIsoDateString();
  const [appointmentDate, setAppointmentDate] = useState<string>(todayIso);
  const [time, setTime] = useState<string>("10:00");
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>(
    hospitalId ?? ""
  );
  const [customHospitalName, setCustomHospitalName] = useState<string>(
    hospitalName || ""
  );
  const [doctorOrDept, setDoctorOrDept] = useState<string>(department);
  const [note, setNote] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Partner hospitals can take this as a real request, but only when the patient asks for it.
  const partner = usePartners().byId.get(selectedHospitalId);
  const [ask, setAsk] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  useEffect(() => setAsk(false), [selectedHospitalId]);
  const [savedStatus, setSavedStatus] = useState<"planned" | "requested">("planned");

  useEffect(() => {
    setBudget(
      useRealCost && realOutOfPocketBudget !== undefined
        ? realOutOfPocketBudget
        : estimateHigh
    );
  }, [useRealCost, realOutOfPocketBudget, estimateHigh]);

  useEffect(() => {
    if (hospitalId) setSelectedHospitalId(hospitalId);
    if (hospitalName) setCustomHospitalName(hospitalName);
  }, [hospitalId, hospitalName]);

  const openModal = () => {
    setStep(1);
    setErrorMsg(null);
    setOpen(true);
  };

  const cityHospitals = facilities.filter(
    (h) => !city || h.city.toLowerCase() === city.toLowerCase()
  );
  const hospitalOptions = cityHospitals.length > 0 ? cityHospitals : facilities;

  const resolveHospitalName = (): string => {
    if (selectedHospitalId) {
      const match = facilities.find((f) => f.id === selectedHospitalId);
      if (match) return match.name;
    }
    return customHospitalName.trim();
  };

  const handleSave = async (withDate: boolean) => {
    setErrorMsg(null);
    const resolvedHospital = resolveHospitalName();

    if (withDate) {
      if (!appointmentDate || appointmentDate < todayIso) {
        setErrorMsg(
          lang === "hi"
            ? "कृपया आज या भविष्य की कोई तिथि चुनें।"
            : "Please select an appointment date today or in the future."
        );
        return;
      }
      if (!resolvedHospital) {
        setErrorMsg(
          lang === "hi"
            ? "अपॉइंटमेंट सहेजने के लिए कृपया अस्पताल चुनें या नाम लिखें।"
            : "Please choose or enter a hospital name to schedule an appointment."
        );
        return;
      }
    }

    setSaving(true);
    try {
      const sendNow = withDate && ask && partner;
      if (sendNow) {
        const res = await fetch("/api/business/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            facilityId: partner.facility_id,
            kind: "appointment",
            name,
            phone,
            preferredDate: appointmentDate,
            department: doctorOrDept.trim() || treatmentName,
            treatmentId,
            reason: [time && `Prefers ${time}`, note.trim()].filter(Boolean).join(". "),
            consent: true,
          }),
        }).catch(() => null);
        if (!res?.ok) {
          const data = await res?.json().catch(() => null);
          setErrorMsg(data?.error ?? (lang === "hi" ? "अस्पताल को नहीं भेज पाए। फिर कोशिश करें।" : "Could not send it to the hospital. Please try again."));
          return;
        }
      }
      const item = await addAppointment({
        treatmentId,
        treatmentName,
        hospitalId: selectedHospitalId || null,
        hospitalName:
          resolvedHospital ||
          (lang === "hi" ? `${city} अस्पताल (बाद में चुनें)` : `${city} Hospital (TBD)`),
        city,
        department: doctorOrDept.trim() || undefined,
        budget: Math.max(0, Math.round(budget)),
        estimateLow,
        estimateHigh,
        appointmentDate: withDate ? appointmentDate : "",
        time: withDate && time ? time : undefined,
        note: note.trim() || undefined,
        status: sendNow ? "requested" : "planned",
      });
      setSavedStatus(item.status === "requested" ? "requested" : "planned");
      setStep("done");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className={
          buttonClassName ||
          "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 shadow-xs transition hover:border-brand-600/40 hover:bg-brand-50/50"
        }
      >
        <BookmarkPlus className="h-4 w-4 text-brand-700" />
        <span>
          {buttonLabel || (lang === "hi" ? "प्लान में जोड़ें" : "Add to plan")}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                  {step === 1
                    ? lang === "hi"
                      ? "चरण 1 / 2 · बजट की पुष्टि करें"
                      : "Step 1 of 2 · Confirm Budget"
                    : step === 2
                    ? lang === "hi"
                      ? "चरण 2 / 2 · अपॉइंटमेंट जोड़ें"
                      : "Step 2 of 2 · Add Appointment"
                    : lang === "hi"
                    ? "सहेजा गया"
                    : "Saved"}
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {treatmentName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {step === 1 && (
              <div className="mt-4 space-y-4 text-sm">
                <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700">
                  <div>
                    <strong>{lang === "hi" ? "शहर:" : "City:"}</strong> {city}
                  </div>
                  {hospitalName && (
                    <div className="mt-1">
                      <strong>{lang === "hi" ? "अस्पताल:" : "Hospital:"}</strong>{" "}
                      {hospitalName}
                    </div>
                  )}
                </div>

                {realOutOfPocketBudget !== undefined && (
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-brand-200 bg-brand-50/60 px-3.5 py-2.5 text-xs font-semibold text-brand-950">
                    <span>
                      {lang === "hi"
                        ? `असली खर्च बजट उपयोग करें (₹${realOutOfPocketBudget.toLocaleString("en-IN")})`
                        : `Use Asli Kharcha out-of-pocket budget (₹${realOutOfPocketBudget.toLocaleString("en-IN")})`}
                    </span>
                    <input
                      type="checkbox"
                      checked={useRealCost}
                      onChange={(e) => setUseRealCost(e.target.checked)}
                      className="h-4 w-4 accent-brand-700"
                    />
                  </label>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {lang === "hi"
                      ? "आपका लक्षित बजट (INR)"
                      : "Planned Treatment Budget (INR)"}
                  </label>
                  <div className="relative mt-1.5">
                    <IndianRupee className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="number"
                      min={0}
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value) || 0)}
                      className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm font-bold text-slate-900"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {lang === "hi"
                      ? "डिफ़ॉल्ट ऊपरी अनुमान पर सेट है; आप इसे बदल सकते हैं।"
                      : "Defaults to the upper range estimate; feel free to adjust."}
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {lang === "hi" ? "रद्द करें" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
                  >
                    <span>{lang === "hi" ? "प्लान बनाएं" : "Create plan"}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="mt-4 space-y-3.5 text-xs">
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-amber-950">
                  {lang === "hi"
                    ? "यह आपका अपॉइंटमेंट रिमाइंडर सहेजता है। जब तक अस्पताल पुष्टि न करे, यह पक्की बुकिंग नहीं है।"
                    : "This saves your appointment reminder. It is not a booking until the hospital confirms."}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-slate-700">
                      {lang === "hi" ? "अपॉइंटमेंट तिथि" : "Appointment Date"}
                    </label>
                    <input
                      type="date"
                      min={todayIso}
                      value={appointmentDate}
                      onChange={(e) => setAppointmentDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700">
                      {lang === "hi" ? "समय (वैकल्पिक)" : "Time (Optional)"}
                    </label>
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700">
                    {lang === "hi"
                      ? "अस्पताल चुनें या नाम लिखें"
                      : "Hospital (required for dated appointment)"}
                  </label>
                  <select
                    value={selectedHospitalId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedHospitalId(val);
                      const found = facilities.find((f) => f.id === val);
                      if (found) setCustomHospitalName(found.name);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="">
                      {lang === "hi"
                        ? "— सूची से चुनें (या नीचे लिखें) —"
                        : "— Pick from mapped facilities (or enter below) —"}
                    </option>
                    {hospitalOptions.slice(0, 60).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.city})
                      </option>
                    ))}
                  </select>
                  {!selectedHospitalId && (
                    <input
                      type="text"
                      value={customHospitalName}
                      onChange={(e) => setCustomHospitalName(e.target.value)}
                      placeholder={
                        lang === "hi"
                          ? "अस्पताल का नाम लिखें..."
                          : "Or type hospital name..."
                      }
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-bold text-slate-700">
                      {lang === "hi"
                        ? "डॉक्टर / विभाग (वैकल्पिक)"
                        : "Doctor / Department (Optional)"}
                    </label>
                    <input
                      type="text"
                      value={doctorOrDept}
                      onChange={(e) => setDoctorOrDept(e.target.value)}
                      placeholder="e.g. Orthopedics OPD"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700">
                      {lang === "hi" ? "नोट (वैकल्पिक)" : "Note (Optional)"}
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Carry Ayushman card & old X-ray"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>

                {partner && (
                  <div className="space-y-3 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm">
                    <label className="flex items-start gap-3">
                      <input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-700" />
                      <span>
                        <strong className="block text-slate-900">{lang === "hi" ? "अस्पताल को अभी अनुरोध भेजें" : "Also send this request to the hospital"}</strong>
                        <span className="text-xs text-slate-700">{lang === "hi" ? consentTextHi(partner.display_name) : consentText(partner.display_name)}</span>
                      </span>
                    </label>
                    {ask && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input aria-label={lang === "hi" ? "नाम" : "Your name"} placeholder={lang === "hi" ? "नाम" : "Your name"} autoComplete="name" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900" />
                        <input aria-label={lang === "hi" ? "मोबाइल नंबर" : "Mobile number"} placeholder={lang === "hi" ? "मोबाइल नंबर" : "Mobile number"} inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value.slice(0, 16))} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900" />
                      </div>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <div className="flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(false)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {lang === "hi"
                      ? "बिना तिथि के प्लान सहेजें"
                      : "Save plan without a date"}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-800"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {saving
                        ? "Saving..."
                        : lang === "hi"
                        ? "अपॉइंटमेंट्स में जोड़ें"
                        : "Add to appointments"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {step === "done" && (
              <div className="mt-5 space-y-4 text-center text-sm">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <div className="font-bold text-slate-900">
                    {savedStatus === "requested"
                      ? lang === "hi"
                        ? "अपॉइंटमेंट सहेजा गया और अस्पताल को अनुरोध भेजा गया"
                        : "Saved, and your request was sent to the hospital"
                      : lang === "hi"
                      ? "अपॉइंटमेंट रिमाइंडर सहेजा गया"
                      : "Saved to your appointments"}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {lang === "hi"
                      ? "यह एक व्यक्तिगत रिमाइंडर है; अस्पताल की पुष्टि होने पर यह पक्का होगा।"
                      : "This saves your appointment reminder. It is not a booking until the hospital confirms."}
                  </p>
                </div>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {lang === "hi" ? "यहीं रहें" : "Stay here"}
                  </button>
                  <Link
                    href="/appointments"
                    onClick={() => setOpen(false)}
                    className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
                  >
                    {lang === "hi" ? "अपॉइंटमेंट्स देखें →" : "Go to Appointments →"}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
