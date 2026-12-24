"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Crown, FileText, Loader2, Repeat, ShieldCheck, X } from "lucide-react";
import { ReportChange } from "@/components/ReportChange";
import { cleanValues, followupConsent, indiaToday, type Feeling, type FollowupState, type ReportValue } from "@/lib/followup";
import { SAMPLE_REPORTS } from "@/lib/followupSample";

type Side = "before" | "after";
interface Props {
  leadId: string;
  hospital: string;
  demo: boolean;
  firstFeeInr: number;
  followup: { state: FollowupState; feeInr: number | null; lastDay: string | null };
  hi: boolean;
  onSent: () => void;
}

const dayText = (day: string, hi: boolean) => new Date(`${day}T00:00:00`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short" });
const field = "min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200";

/** Under a finished visit: go back to the same hospital within 21 days, at the follow-up price. */
export function FollowupVisit(p: Props) {
  const { followup, firstFeeInr, hi } = p;
  const [open, setOpen] = useState(false);
  const fee = followup.feeInr ?? 0;
  const price = fee === 0 ? (hi ? "मुफ़्त" : "free") : `₹${fee.toLocaleString("en-IN")}`;
  const saved = firstFeeInr - fee;

  if (!followup.lastDay || followup.state === "none" || followup.state === "used") return null;
  if (followup.state === "late") {
    return (
      <p className="mt-3 text-sm text-slate-600">
        {hi ? `फ़ॉलो-अप की तारीख ${dayText(followup.lastDay, true)} को निकल गई। नया अपॉइंटमेंट माँगें।` : `The follow-up price ended on ${dayText(followup.lastDay, false)}. Please ask for a new appointment.`}
      </p>
    );
  }
  if (open && followup.state === "ready") return <FollowupForm {...p} price={price} onClose={() => setOpen(false)} />;

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4">
      <div className="min-w-0 text-sm">
        <p className="flex items-center gap-2 font-bold text-slate-900">
          <Repeat className="h-4 w-4 text-brand-700" aria-hidden />
          {hi ? `डॉक्टर को दोबारा दिखाएँ: ${price}` : `Show the doctor again: ${price}`}
        </p>
        <p className="mt-0.5 text-slate-700">
          {hi
            ? `${dayText(followup.lastDay, true)} तक${saved > 0 ? `, ₹${saved.toLocaleString("en-IN")} की बचत` : ""}`
            : `Until ${dayText(followup.lastDay, false)}${saved > 0 ? `, you save ₹${saved.toLocaleString("en-IN")}` : ""}`}
        </p>
      </div>
      {followup.state === "ready" ? (
        <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800">
          {hi ? "फ़ॉलो-अप माँगें" : "Ask for a follow-up"}
        </button>
      ) : (
        <Link href="/premium" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-300 px-5 text-sm font-bold text-slate-950 hover:bg-amber-200">
          <Crown className="h-4 w-4" aria-hidden /> {hi ? "Premium के साथ" : "Get it with Premium"}
        </Link>
      )}
    </div>
  );
}

function FollowupForm({ leadId, hospital, demo, followup, price, hi, onSent, onClose }: Props & { price: string; onClose: () => void }) {
  const today = indiaToday();
  const lastDay = followup.lastDay!;
  const [mode, setMode] = useState<"reports" | "words">("reports");
  const [values, setValues] = useState<Record<Side, ReportValue[]>>({ before: [], after: [] });
  const [reading, setReading] = useState<{ side: Side; pct: number } | null>(null);
  const [sample, setSample] = useState(false);
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const withReports = mode === "reports" && values.before.length > 0 && values.after.length > 0;
  const ready = (withReports || (mode === "words" && feeling !== null)) && date !== "" && consent;
  // The consent sentence names what is shared, so a change there needs a new tick.
  const share = (next: Record<Side, ReportValue[]>) => {
    setValues(next);
    setConsent(false);
  };

  const read = async (side: Side, file: File | undefined) => {
    if (!file) return;
    setError(null);
    setReading({ side, pct: 0 });
    try {
      const [{ extractTextFromFile }, { parseReportText }] = await Promise.all([import("@/lib/ocr"), import("@/lib/reportParser")]);
      const { text } = await extractTextFromFile(file, { lang: "eng", onProgress: (pct) => setReading({ side, pct }) });
      const found = cleanValues(parseReportText(text).map((i) => ({ name: i.normalizedName, value: i.value, unit: i.unit, low: i.rangeLow, high: i.rangeHigh })));
      if (found.length === 0) throw new Error();
      share(sample ? { before: [], after: [], [side]: found } as Record<Side, ReportValue[]> : { ...values, [side]: found });
      setSample(false);
    } catch {
      setError(hi ? "इस रिपोर्ट से आँकड़े नहीं पढ़ पाए। साफ़ फ़ोटो लें, या “रिपोर्ट नहीं है” चुनें।" : "We could not read this report. Try a clearer photo, or choose “No lab report”.");
    }
    setReading(null);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/business/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, preferredDate: date, note, feeling, consent, ...(withReports ? values : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      onSent();
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : hi ? "नहीं भेज पाए। फिर कोशिश करें।" : "Not sent. Please try again.");
      setBusy(false);
    }
  };

  const chip = (on: boolean) => `min-h-[44px] rounded-xl border px-4 text-sm font-bold ${on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-slate-800"}`;
  const sides: Array<[Side, string]> = [["before", hi ? "पहली रिपोर्ट" : "First report"], ["after", hi ? "नई रिपोर्ट" : "New report"]];

  return (
    <form data-no-motion onSubmit={send} className="mt-3 min-w-0 space-y-5 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-slate-800">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">{hi ? `फ़ॉलो-अप: ${price}` : `Follow-up: ${price}`}</h3>
          <p className="mt-0.5 text-slate-700">
            {hi ? "यह सिर्फ़ दिखाने और बात करने का है। नई जाँच, इलाज या दवा का अलग पैसा लगेगा।" : "This is only to show and talk. New tests, treatment or medicine cost extra."}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label={hi ? "बंद करें" : "Close"} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-white">
          <X className="h-5 w-5" />
        </button>
      </div>

      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-2 font-bold text-slate-900">{hi ? "1. डॉक्टर को क्या दिखाना है?" : "1. What will you show the doctor?"}</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={mode === "reports"} onClick={() => { setMode("reports"); setConsent(false); }} className={chip(mode === "reports")}>{hi ? "दो रिपोर्ट" : "Two reports"}</button>
          <button type="button" aria-pressed={mode === "words"} onClick={() => { setMode("words"); setConsent(false); }} className={chip(mode === "words")}>{hi ? "रिपोर्ट नहीं है" : "No lab report"}</button>
        </div>
        {mode === "reports" ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {sides.map(([side, label]) => (
                <label key={side} className="relative flex min-h-[64px] cursor-pointer items-center gap-3 rounded-xl border border-dashed border-brand-400 bg-white p-3 focus-within:ring-2 focus-within:ring-brand-700">
                  {reading?.side === side ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-brand-700" /> : <FileText className="h-5 w-5 shrink-0 text-brand-700" aria-hidden />}
                  <span>
                    <span className="block font-bold text-slate-900">{label}</span>
                    <span className="block text-xs text-slate-600">
                      {reading?.side === side
                        ? hi ? `पढ़ रहे हैं, ${reading.pct}%` : `Reading, ${reading.pct}%`
                        : values[side].length > 0
                          ? hi ? `${values[side].length} जाँच मिलीं। बदलने के लिए दबाएँ` : `${values[side].length} tests found. Tap to change`
                          : hi ? "फ़ोटो या PDF चुनें" : "Choose a photo or PDF"}
                    </span>
                  </span>
                  <input type="file" accept="image/*,.pdf,.txt" disabled={reading !== null} onChange={(e) => { void read(side, e.target.files?.[0]); e.target.value = ""; }} className="absolute inset-0 cursor-pointer opacity-0" aria-label={label} />
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-600">
              {hi ? "फ़ोटो आपके फ़ोन में ही रहती है। सिर्फ़ नीचे दिखे आँकड़े अस्पताल को जाते हैं। असली काग़ज़ साथ ले जाएँ।" : "The photo stays on your phone. Only the values shown below go to the hospital. Take the real papers with you."}
              {demo && !sample && (
                <button type="button" onClick={() => { share({ before: SAMPLE_REPORTS.before, after: SAMPLE_REPORTS.after }); setSample(true); setError(null); }} className="ml-1 min-h-[32px] font-bold text-brand-700 underline">
                  {hi ? "उदाहरण रिपोर्ट से देखें" : "Try with example reports"}
                </button>
              )}
            </p>
            {withReports && (
              <div className="space-y-2">
                {sample && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">{hi ? "ये उदाहरण के आँकड़े हैं, आपके नहीं।" : "These are example values, not yours."}</p>}
                <ReportChange report={{ ...values, feeling: null, note: "" }} hi={hi} />
                <details className="text-sm">
                  <summary className="min-h-[36px] cursor-pointer font-bold text-brand-700">{hi ? "कोई आँकड़ा गलत पढ़ा? ठीक करें" : "A number was read wrong? Correct it"}</summary>
                  <div className="mt-2 grid gap-4 sm:grid-cols-2">
                    {sides.map(([side, label]) => (
                      <div key={side} className="space-y-2">
                        <p className="font-bold text-slate-900">{label}</p>
                        {values[side].map((v, i) => (
                          <label key={v.name} className="flex items-center justify-between gap-2">
                            <span>{v.name}</span>
                            <input
                              type="number"
                              step="any"
                              min={0}
                              defaultValue={v.value}
                              onChange={(e) => e.target.value !== "" && share({ ...values, [side]: values[side].map((x, j) => (j === i ? { ...x, value: Number(e.target.value) } : x)) })}
                              className="min-h-[44px] w-28 rounded-xl border border-slate-300 bg-white px-3 text-right font-bold tabular-nums"
                            />
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            )}
          </>
        ) : (
          <p className="text-slate-700">{hi ? "डॉक्टर का पुराना पर्चा साथ ले जाएँ।" : "Take the doctor's old prescription with you."}</p>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-bold text-slate-900">
          {hi ? "2. अब कैसा लग रहा है?" : "2. How do you feel now?"}
          {mode === "reports" && <span className="font-normal text-slate-600"> {hi ? "(ज़रूरी नहीं)" : "(optional)"}</span>}
        </legend>
        <div className="flex flex-wrap gap-2">
          {([["better", "Better", "पहले से बेहतर"], ["same", "Same", "वैसा ही"], ["worse", "Worse", "पहले से ख़राब"]] as const).map(([id, en, h]) => (
            <button key={id} type="button" aria-pressed={feeling === id} onClick={() => setFeeling(feeling === id ? null : id)} className={chip(feeling === id)}>{hi ? h : en}</button>
          ))}
        </div>
        {feeling === "worse" && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-800">
            {hi ? "हालत तेज़ी से बिगड़ रही हो तो इंतज़ार न करें।" : "If you are getting worse quickly, do not wait."}{" "}
            <Link href="/emergency" className="font-bold underline">{hi ? "इमरजेंसी मदद" : "Emergency help"}</Link>
          </p>
        )}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="font-bold text-slate-900">{hi ? "3. किस दिन?" : "3. Which day?"}</span>
          <input type="date" required min={today} max={lastDay} value={date} onChange={(e) => setDate(e.target.value)} className={field} />
          <span className="block text-xs text-slate-600">{hi ? `${dayText(lastDay, true)} तक` : `Until ${dayText(lastDay, false)}`}</span>
        </label>
        <label className="space-y-1">
          <span className="font-bold text-slate-900">{hi ? "डॉक्टर से क्या पूछना है?" : "What do you want to ask?"}</span>
          <input value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} placeholder={hi ? "ज़रूरी नहीं" : "Optional"} className={field} />
        </label>
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-brand-200 bg-white p-3">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand-700" />
        <span><ShieldCheck className="mr-1 inline h-4 w-4 text-brand-700" aria-hidden />{followupConsent(hospital, withReports, hi)}</span>
      </label>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-700">{error}</p>}
      <button type="submit" disabled={!ready || busy || reading !== null} className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 font-bold text-white hover:bg-brand-800 disabled:opacity-50 sm:w-auto">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {hi ? "फ़ॉलो-अप माँगें" : "Ask for the follow-up"}
      </button>
      <p className="text-xs text-slate-600">{hi ? "पैसा अस्पताल में देना है। हम यहाँ कोई पैसा नहीं लेते।" : "You pay at the hospital. We take no money here."}</p>
    </form>
  );
}
