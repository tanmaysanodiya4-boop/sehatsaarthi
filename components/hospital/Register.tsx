"use client";

import React, { useState } from "react";
import { ChevronDown, Crown, PhoneCall, Repeat, Video, Zap } from "lucide-react";
import { ReportChange } from "@/components/ReportChange";
import { offerText, readOffer, type LeadStatus } from "@/lib/business";
import { clockText, FOLLOWUP_DAYS, followupFee, indiaToday } from "@/lib/followup";
import type { SectionProps } from "./types";
import { agoText, canCall, dateText, inr, input, primaryBtn, quietBtn, shortDay } from "./ui";
import { isWaiting, suggestedFee, TO_PLAN_STATUS, visitDay, type Visit } from "./visits";

const LABEL: Record<LeadStatus, { en: string; hi: string; style: string }> = {
  new: { en: "To call", hi: "कॉल करें", style: "bg-amber-50 text-amber-900 ring-amber-200" },
  contacted: { en: "Called", hi: "कॉल हो गई", style: "bg-slate-100 text-slate-700 ring-slate-200" },
  booked: { en: "Booked", hi: "बुक", style: "bg-brand-50 text-brand-700 ring-brand-200" },
  completed: { en: "Visited", hi: "आ गए", style: "bg-emerald-50 text-emerald-900 ring-emerald-200" },
  closed: { en: "Closed", hi: "बंद", style: "bg-slate-100 text-slate-700 ring-slate-200" },
};
/** The next steps for a request; the first one is the main button. */
const NEXT: Record<LeadStatus, Array<{ to: LeadStatus; en: string; hi: string }>> = {
  new: [{ to: "booked", en: "Book a time", hi: "समय दें" }, { to: "contacted", en: "Called, not fixed yet", hi: "कॉल की, तय नहीं हुआ" }, { to: "closed", en: "Close", hi: "बंद करें" }],
  contacted: [{ to: "booked", en: "Book a time", hi: "समय दें" }, { to: "closed", en: "Close", hi: "बंद करें" }],
  booked: [{ to: "completed", en: "Patient came", hi: "मरीज़ आ गए" }, { to: "booked", en: "Change time", hi: "समय बदलें" }, { to: "closed", en: "Did not come", hi: "नहीं आए" }],
  completed: [],
  closed: [{ to: "contacted", en: "Open again", hi: "फिर खोलें" }],
};
const COLS = "grid grid-cols-[4.75rem_minmax(0,1fr)_auto_1rem] items-center gap-x-3 md:grid-cols-[6.5rem_minmax(0,1.6fr)_minmax(0,1fr)_4rem_5.5rem_1rem] md:gap-x-5";

/** The patient register: one line each, open a line to see everything and act on it. */
export function Register({ visits, empty, p }: { visits: Visit[]; empty: React.ReactNode; p: SectionProps }) {
  const { hi } = p;
  const [openId, setOpenId] = useState<string | null>(null);
  if (visits.length === 0) return <div className="px-5 py-10 text-center text-sm text-slate-600">{empty}</div>;
  return (
    <div>
      <div aria-hidden className={`${COLS} hidden border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs font-semibold text-slate-600 md:grid`}>
        <span>{hi ? "समय" : "Time"}</span>
        <span>{hi ? "मरीज़" : "Patient"}</span>
        <span>{hi ? "विभाग" : "Department"}</span>
        <span className="text-right">{hi ? "फ़ीस" : "Fee"}</span>
        <span>{hi ? "स्थिति" : "Status"}</span>
        <span />
      </div>
      <ul className="divide-y divide-slate-100">
        {visits.map((v) => {
          const key = `${v.plan ? "plan" : "lead"}-${v.id}`;
          return <Row key={key} id={key} v={v} p={p} open={openId === key} onToggle={() => setOpenId((o) => (o === key ? null : key))} />;
        })}
      </ul>
    </div>
  );
}

function Row({ id, v, p, open, onToggle }: { id: string; v: Visit; p: SectionProps; open: boolean; onToggle: () => void }) {
  const { hi } = p;
  const label = LABEL[v.status];
  const day = visitDay(v);
  const today = indiaToday();
  const fresh = v.status === "new" && Date.now() - Date.parse(v.created_at) < 60_000;
  const [main, sub] = isWaiting(v)
    ? [agoText(v.created_at, hi), v.preferred_date ? `${hi ? "चाहिए" : "Wants"} ${shortDay(v.preferred_date, hi)}` : ""]
    : [v.visit_time && v.status === "booked" ? clockText(v.visit_time) : day ? (day === today ? (hi ? "आज" : "Today") : shortDay(day, hi)) : "–", v.visit_time && v.status === "booked" && day ? (day === today ? (hi ? "आज" : "Today") : shortDay(day, hi)) : ""];

  return (
    <li className={fresh ? "dash-new" : undefined}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className={`${COLS} min-h-[64px] w-full px-4 py-3 text-left text-sm sm:px-5 ${open ? "bg-slate-50" : "hover:bg-slate-50"}`}>
        <span className="leading-tight">
          <span className="block font-bold tabular-nums text-slate-900">{main}</span>
          {sub && <span className="block text-xs text-slate-600">{sub}</span>}
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold text-slate-900">{v.patient_name}</span>
            {v.followup_of && <Tag icon={Repeat}>{hi ? "फ़ॉलो-अप" : "Follow-up"}</Tag>}
            {v.kind === "online_consult" ? <Tag icon={v.consult_tier === "premium" ? Zap : Video}>{hi ? "ऑनलाइन कॉल" : "Online call"}</Tag> : v.consult_tier === "premium" && !v.followup_of && <Tag icon={Crown}>Premium</Tag>}
          </span>
          <span className="block truncate text-xs text-slate-600">
            <span className="md:hidden">{[v.department, v.fee_inr !== null && `₹${inr(v.fee_inr)}`].filter(Boolean).join(" · ")}</span>
            <span className="hidden md:inline">{v.reason ?? ""}</span>
          </span>
        </span>
        <span className="hidden truncate text-slate-700 md:block">{v.department ?? "–"}</span>
        <span className="hidden text-right tabular-nums text-slate-900 md:block">{v.fee_inr !== null ? `₹${inr(v.fee_inr)}` : "–"}</span>
        <span className={`w-fit whitespace-nowrap rounded-md px-2 py-1 text-xs font-bold ring-1 ${label.style}`}>{hi ? label.hi : label.en}</span>
        <ChevronDown aria-hidden className={`h-4 w-4 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div id={id} className="sehat-appear border-t border-slate-100 bg-slate-50 px-4 pb-5 pt-4 sm:px-5"><Detail v={v} p={p} /></div>}
    </li>
  );
}

function Tag({ icon: Icon, children }: { icon: typeof Crown; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-900 ring-1 ring-amber-200">
      <Icon className="h-3 w-3" aria-hidden /> {children}
    </span>
  );
}

function Detail({ v, p }: { v: Visit; p: SectionProps }) {
  const { portal, biz, hi, mode, busy, savePortal, saveBusiness } = p;
  const [form, setForm] = useState<"book" | "fee" | null>(null);
  const today = indiaToday();
  const offer = readOffer(v.discount_pct, v.discount_on);
  const done = v.status === "completed" || v.status === "closed";
  const usedForFollowup = biz.leads.some((l) => l.followup_of === v.id && l.status !== "closed");
  const canHaveFee = !v.plan && !v.followup_of && v.kind === "appointment";

  const move = async (to: LeadStatus, extra: Record<string, unknown> = {}) => {
    const saved = hi ? "सेव हो गया।" : "Saved.";
    const ok = v.plan
      ? await savePortal({ action: "update_appointment", appointmentId: v.id, status: TO_PLAN_STATUS[to] }, saved)
      : await saveBusiness("PATCH", { leadId: v.id, status: to, ...extra }, saved);
    if (ok) setForm(null);
  };
  const press = (to: LeadStatus) => {
    if (to === "booked" && !v.plan && v.kind === "appointment") return setForm("book");
    if (to === "completed" && canHaveFee) return setForm("fee");
    void move(to);
  };
  // Plan-page requests know only confirm, decline and visited.
  const steps = NEXT[v.status].filter((n) => (v.plan ? TO_PLAN_STATUS[n.to] && n.to !== v.status : n.to !== v.status || v.kind === "appointment"));

  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4">
        <Fact label={hi ? "फ़ोन" : "Phone"}><span className="tabular-nums">{v.patient_phone}</span></Fact>
        <Fact label={hi ? "विभाग" : "Department"}>{v.department ?? "–"}</Fact>
        <Fact label={hi ? "मरीज़ ने तारीख माँगी" : "Day the patient asked for"}>{v.preferred_date ? shortDay(v.preferred_date, hi) : hi ? "कोई भी" : "Any"}</Fact>
        <Fact label={hi ? "अनुरोध आया" : "Asked"}>{agoText(v.created_at, hi)}{v.consent_at ? (hi ? ", सहमति दी" : ", gave consent") : ""}</Fact>
      </dl>
      {v.reason && <p className="text-slate-800"><span className="font-semibold text-slate-600">{hi ? "मरीज़ ने लिखा:" : "Patient wrote:"}</span> {v.reason}</p>}
      {v.kind === "online_consult" && (
        <p className="font-semibold text-slate-800">
          {hi ? "ऑनलाइन कॉल" : "Online call"}{v.consult_minutes ? `, ${v.consult_minutes} ${hi ? "मिनट तक" : "minutes at most"}` : ""}
          {v.consult_tier === "premium" ? (hi ? ". Premium मरीज़, पहले कॉल करें।" : ". Premium patient, call first.") : ""}
        </p>
      )}
      {offer && !done && (
        <p className="w-fit rounded-lg bg-amber-50 px-3 py-2 font-bold text-amber-900 ring-1 ring-amber-200">
          {hi ? `इस मरीज़ को दें: ${offerText(offer, true)}` : `Give this patient ${offerText(offer, false)}`}
        </p>
      )}

      {v.followup_of && (
        <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-bold text-slate-900">
              {hi ? "फ़ॉलो-अप" : "Follow-up"}
              {v.first_visit?.visited_on && (
                <span className="font-normal text-slate-600">
                  {hi ? ` · पहली बार ${shortDay(v.first_visit.visited_on, true)} को आए` : ` · first came on ${shortDay(v.first_visit.visited_on, false)}`}
                  {v.first_visit.fee_inr !== null ? `, ₹${inr(v.first_visit.fee_inr)}` : ""}
                </span>
              )}
            </h3>
            <p className="font-extrabold text-slate-900">
              {v.fee_inr === 0 ? (hi ? "कोई फ़ीस न लें" : "Take no fee") : hi ? `सिर्फ़ ₹${inr(v.fee_inr ?? 0)} लें` : `Take only ₹${inr(v.fee_inr ?? 0)}`}
            </p>
          </div>
          {mode === "admin" ? (
            <p className="text-slate-600">{hi ? "रिपोर्ट सिर्फ़ अस्पताल देख सकता है।" : "Only the hospital can see the reports."}</p>
          ) : v.followup_report ? (
            <>
              <ReportChange report={v.followup_report} hi={hi} />
              {v.followup_report.after.length > 0 && (
                <p className="text-xs text-slate-600">
                  {hi ? "ये आँकड़े मरीज़ के फ़ोन ने रिपोर्ट की फ़ोटो से पढ़े हैं। असली काग़ज़ से मिला लें। इलाज का फ़ैसला डॉक्टर का है।" : "The patient's phone read these from photos of the reports. Check them against the paper. The doctor decides what they mean."}
                </p>
              )}
            </>
          ) : null}
          <p className="text-xs text-slate-600">{hi ? "नई जाँच, इलाज या दवा का पैसा अलग लें।" : "Charge separately for new tests, treatment or medicine."}</p>
        </section>
      )}

      {v.status === "completed" && v.fee_inr !== null && !v.followup_of && v.followup_pct !== null && v.visited_on && (
        <p className="text-slate-700">
          {usedForFollowup
            ? hi ? "मरीज़ ने इसका फ़ॉलो-अप ले लिया है।" : "The patient has used the follow-up for this visit."
            : hi
              ? `मरीज़ ${FOLLOWUP_DAYS} दिन के अंदर ₹${inr(followupFee(v.fee_inr, v.followup_pct))} में दोबारा दिखा सकते हैं।`
              : `The patient can come back within ${FOLLOWUP_DAYS} days for ₹${inr(followupFee(v.fee_inr, v.followup_pct))}.`}
        </p>
      )}

      {mode === "hospital" && form === "book" && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void move("booked", { visitDate: f.get("day"), visitTime: f.get("time") });
          }}
        >
          <label className="min-w-[10rem] flex-1 space-y-1 font-semibold text-slate-700">
            <span>{hi ? "तारीख" : "Date"}</span>
            <input name="day" type="date" required min={today} defaultValue={[v.visit_date, v.preferred_date].find((d) => d && d >= today) ?? today} className={input} />
          </label>
          <label className="min-w-[8rem] flex-1 space-y-1 font-semibold text-slate-700">
            <span>{hi ? "समय" : "Time"}</span>
            <input name="time" type="time" required defaultValue={v.visit_time ?? "11:00"} className={input} />
          </label>
          <button type="submit" disabled={busy} className={primaryBtn}>{hi ? "बुक करें" : "Book"}</button>
          <button type="button" onClick={() => setForm(null)} className={quietBtn}>{hi ? "रहने दें" : "Cancel"}</button>
          <p className="w-full text-xs text-slate-600">{hi ? "मरीज़ को यह समय उनके ऐप में दिखेगा।" : "The patient sees this time in the app."}</p>
        </form>
      )}
      {mode === "hospital" && form === "fee" && <FeeForm v={v} p={p} first={suggestedFee(v, portal, biz)} onSave={(fee) => move("completed", { feeInr: fee })} onCancel={() => setForm(null)} />}

      {mode === "hospital" && form === null && (
        <div className="flex flex-wrap gap-2">
          {!done && canCall(v.patient_phone) && (
            <a href={`tel:${v.patient_phone}`} className={isWaiting(v) ? primaryBtn : quietBtn}><PhoneCall className="h-4 w-4" /> {hi ? "कॉल करें" : "Call"}</a>
          )}
          {steps.map((n, i) => (
            <button key={n.en} type="button" disabled={busy} className={i === 0 && !(isWaiting(v) && canCall(v.patient_phone)) ? primaryBtn : quietBtn} onClick={() => press(n.to)}>
              {hi ? n.hi : n.en}
            </button>
          ))}
          {v.status === "completed" && canHaveFee && !usedForFollowup && (
            <button type="button" disabled={busy} className={quietBtn} onClick={() => setForm("fee")}>{hi ? "फ़ीस ठीक करें" : "Correct the fee"}</button>
          )}
        </div>
      )}
      {v.status === "completed" && v.visited_on && <p className="text-xs text-slate-600">{hi ? "आए" : "Came on"} {dateText(v.visited_on, hi)}</p>}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-600">{label}</dt>
      <dd className="font-semibold text-slate-900">{children}</dd>
    </div>
  );
}

function FeeForm({ v, p, first, onSave, onCancel }: { v: Visit; p: SectionProps; first: number | null; onSave: (fee: number) => void; onCancel: () => void }) {
  const { biz, hi, busy } = p;
  const [fee, setFee] = useState(String(v.fee_inr ?? first ?? ""));
  const pct = v.status === "completed" ? v.followup_pct : biz.followupPct;
  const offer = readOffer(v.discount_pct, v.discount_on);
  return (
    <form
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Number(fee));
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="w-full max-w-[14rem] space-y-1 font-semibold text-slate-700">
          <span>{hi ? "डॉक्टर की फ़ीस, जो मरीज़ ने दी (₹)" : "Doctor's fee the patient paid (₹)"}</span>
          <input type="number" required min={0} max={100000} step={1} inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} className={input} />
        </label>
        <button type="submit" disabled={busy || fee === ""} className={primaryBtn}>{hi ? "सेव करें" : "Save"}</button>
        <button type="button" onClick={onCancel} className={quietBtn}>{hi ? "रहने दें" : "Cancel"}</button>
      </div>
      <p className="text-xs text-slate-600">
        {offer?.on === "consultation" && `${hi ? `इसमें ${offer.pct}% Premium छूट घटी हुई है।` : `The ${offer.pct}% Premium discount is already taken off.`} `}
        {pct !== null && fee !== ""
          ? hi
            ? `Premium मरीज़ ${FOLLOWUP_DAYS} दिन के अंदर ₹${inr(followupFee(Number(fee), pct))} में फ़ॉलो-अप ले सकेंगे।`
            : `A Premium patient can come back within ${FOLLOWUP_DAYS} days for ₹${inr(followupFee(Number(fee), pct))}.`
          : hi ? "सिर्फ़ डॉक्टर की फ़ीस लिखें, जाँच या दवा नहीं।" : "Only the doctor's fee, not tests or medicine."}
      </p>
    </form>
  );
}
