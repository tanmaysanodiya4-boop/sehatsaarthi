"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { offerText, planById, type PremiumOffer, type RatingSummary } from "@/lib/business";
import { agoText, card, inr, input, primaryBtn, quietBtn } from "@/components/hospital/ui";

interface HospitalRow {
  id: string;
  name: string;
  city: string | null;
  plan: string | null;
  status: string | null;
  monthly_fee_inr: number | null;
  is_demo: boolean;
  staff: number;
  opened: number;
  asked: number;
  waiting: number;
  trusted: boolean;
  offer: PremiumOffer | null;
  rating: RatingSummary | null;
}
interface MessageRow { id: string; hospital: string | null; subject: string; body: string; status: string; reply: string | null; created_at: string }
interface ApplicationRow {
  id: string; hospital_name: string; city: string; contact_name: string; contact_phone: string;
  contact_email: string | null; plan: string; message: string | null; status: string; created_at: string;
}
interface Payload {
  hospitals: HospitalRow[];
  messages: MessageRow[];
  applications: ApplicationRow[];
  money: { payingHospitals: number; hospitalFeesInr: number; premiumPatients: number; premiumInr: number };
}

const planLabel = (h: HospitalRow) =>
  h.status === "active" ? planById(h.plan)?.nameEn ?? "Partner" : h.status === "pending" ? "On hold" : "Free listing";

/** Every hospital with a dashboard: its plan, its activity, a door into its dashboard, and its messages. */
export function AdminBusinessPanel({ view }: { view: "hospitals" | "messages" }) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [replies, setReplies] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/business", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json as Payload);
      setError(null);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Could not load. Check your internet.");
    }
  }, []);
  useEffect(() => void load(), [load]);

  const act = async (payload: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) await load();
      else setError(json.error ?? "Not saved. Please try again.");
    } catch {
      setError("No internet. It was not saved.");
    }
    setBusy(false);
  };

  const problem = error && (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 ring-1 ring-red-200">
      {error} <button type="button" onClick={() => void load()} className="ml-2 underline">Try again</button>
    </p>
  );
  if (!data) return problem || <div className="h-72 animate-pulse rounded-2xl bg-slate-100" />;

  if (view === "messages") {
    return (
      <div className="space-y-5">
        {problem}
        <section className={card}>
          <h2 className="text-lg font-bold text-slate-900">Messages from hospitals</h2>
          {data.messages.length === 0 ? <p className="mt-3 text-sm text-slate-600">No messages yet.</p> : (
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {data.messages.map((m) => (
                <li key={m.id} className="space-y-2 py-4">
                  <p className="font-bold text-slate-900">{m.hospital ?? "Hospital"}: {m.subject} <span className="font-normal text-slate-500">· {agoText(m.created_at, false)}</span></p>
                  <p className="whitespace-pre-wrap text-slate-700">{m.body}</p>
                  {m.reply ? <p className="rounded-xl bg-brand-50 p-3 text-slate-800"><strong>You:</strong> {m.reply}</p> : (
                    <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void act({ action: "reply_message", id: m.id, reply: replies[m.id] }); }}>
                      <input required minLength={2} aria-label={`Reply to ${m.hospital ?? "hospital"}`} placeholder="Write a reply" value={replies[m.id] ?? ""} onChange={(e) => setReplies((r) => ({ ...r, [m.id]: e.target.value }))} className={input} />
                      <button type="submit" disabled={busy} className={primaryBtn}>Reply</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={card}>
          <h2 className="text-lg font-bold text-slate-900">Hospitals that asked for a call</h2>
          {data.applications.length === 0 ? <p className="mt-3 text-sm text-slate-600">No one has asked yet.</p> : (
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {data.applications.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="font-bold text-slate-900">{a.hospital_name}, {a.city}</p>
                    <p className="text-slate-600">{[a.contact_name, a.contact_phone, a.contact_email, planById(a.plan)?.nameEn, agoText(a.created_at, false)].filter(Boolean).join(" · ")}</p>
                    {a.message && <p className="mt-1 text-slate-800">“{a.message}”</p>}
                  </div>
                  <select aria-label={`Status of ${a.hospital_name}`} disabled={busy} value={a.status} onChange={(e) => void act({ action: "application_status", id: a.id, status: e.target.value })} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800">
                    <option value="new">New</option>
                    <option value="contacted">Called</option>
                    <option value="approved">Will join</option>
                    <option value="rejected">Not joining</option>
                  </select>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  const m = data.money;
  const facts: Array<[string, string, string]> = [
    ["Monthly income", `₹${inr(m.hospitalFeesInr + m.premiumInr)}`, "demo, no money is taken yet"],
    ["Hospitals on a plan", String(m.payingHospitals), `₹${inr(m.hospitalFeesInr)} a month`],
    ["On the free listing", String(data.hospitals.length - m.payingHospitals), "can move to a plan"],
    ["Premium patients", String(m.premiumPatients), `₹${inr(m.premiumInr)} a month`],
  ];
  return (
    <div className="space-y-5">
      {problem}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:grid-cols-4">
        {facts.map(([label, value, note]) => (
          <div key={label}>
            <dt className="text-sm font-semibold text-slate-600">{label}</dt>
            <dd className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900 sm:text-3xl">{value}</dd>
            <dd className="text-xs text-slate-500">{note}</dd>
          </div>
        ))}
      </dl>
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Hospitals with a dashboard</h2>
        <p className="mt-1 text-sm text-slate-600">Numbers are for the last 30 days. Any other hospital can be opened from All facilities.</p>
        {data.hospitals.length === 0 ? <p className="mt-4 text-sm text-slate-600">None yet. Approve a claim to add the first one.</p> : (
          <ul className="mt-3 divide-y divide-slate-100">
            {data.hospitals.map((h) => (
              <li key={h.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">{h.name}</p>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {[h.city, planLabel(h), h.status === "active" && h.monthly_fee_inr ? `₹${inr(h.monthly_fee_inr)}` : null, h.is_demo ? "demo" : null].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {inr(h.opened)} page views · {inr(h.asked)} requests
                    {h.waiting > 0 && <strong className="text-amber-900"> · {h.waiting} not called yet</strong>}
                    {h.staff === 0 && " · no staff login"}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {h.rating ? `★ ${h.rating.avg.toFixed(1)} from ${h.rating.count} ${h.rating.count === 1 ? "patient" : "patients"}` : "No ratings yet"}
                    {h.offer && ` · Premium: ${offerText(h.offer, false)}`}
                    {h.status === "active" && !h.trusted && <strong className="text-red-700"> · trusted tag removed, low ratings</strong>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(h.status === "active" || h.status === "pending") && (
                    <button type="button" disabled={busy} className={quietBtn} onClick={() => void act({ action: "partner_status", id: h.id, status: h.status === "active" ? "pending" : "active" })}>
                      {h.status === "active" ? "Put on hold" : "Reopen plan"}
                    </button>
                  )}
                  <Link href={`/portal?facilityId=${encodeURIComponent(h.id)}`} className={primaryBtn}>Open dashboard <ArrowRight className="h-4 w-4" /></Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
