"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Handshake, Loader2, MessageSquare, PhoneCall, ShieldCheck, Video, Zap } from "lucide-react";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/business";

interface Lead {
  id: string;
  kind: "appointment" | "online_consult";
  patient_name: string;
  patient_phone: string;
  preferred_date: string | null;
  department: string | null;
  reason: string | null;
  consult_tier: "premium" | "free" | null;
  consult_minutes: number | null;
  priority: number;
  consent_text: string;
  consent_at: string;
  status: LeadStatus;
  created_at: string;
}
interface Payload {
  partner: {
    display_name: string;
    plan: string;
    monthly_fee_inr: number;
    status: string;
    is_demo: boolean;
    joined_at: string;
  } | null;
  leads: Lead[];
  messages: Array<{ id: string; subject: string; body: string; status: string; reply: string | null; created_at: string }>;
}

const fmt = (s: string) =>
  new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Hospital dashboard: partner plan, consented patient leads, and messages to the SehatSaarthi team. */
export function PortalPartnerPanel() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/portal/business");
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setError(d.error || "Could not load.");
    else setData(d as Payload);
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  const setStatus = async (leadId: string, status: LeadStatus) => {
    setData((d) => (d ? { ...d, leads: d.leads.map((l) => (l.id === leadId ? { ...l, status } : l)) } : d));
    await fetch("/api/portal/business", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId, status }),
    });
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setNote(null);
    const r = await fetch("/api/portal/business", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, body }),
    });
    const d = await r.json().catch(() => ({}));
    setSending(false);
    if (!r.ok) setNote(d.error || "Could not send.");
    else {
      setSubject("");
      setBody("");
      setNote("Sent. The SehatSaarthi team will reply here.");
      load();
    }
  };

  if (error) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>;
  if (!data) return <Loader2 className="h-6 w-6 animate-spin text-slate-400" />;

  const open = data.leads.filter((l) => l.status === "new" || l.status === "contacted");

  return (
    <div className="space-y-6">
      {/* Partner status */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {data.partner ? (
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Handshake className="h-4 w-4 text-brand-700" />
              SehatSaarthi partner · {data.partner.plan === "plus" ? "Partner Plus" : "Partner"}
              {data.partner.is_demo && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900 ring-1 ring-amber-200">
                  Demo, no billing
                </span>
              )}
            </p>
            <p className="text-xs text-slate-600">
              Fixed fee ₹{data.partner.monthly_fee_inr.toLocaleString("en-IN")} / month · status {data.partner.status} · since{" "}
              {new Date(data.partner.joined_at).toLocaleDateString("en-IN")}
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900">Not a partner yet</p>
            <p className="text-xs text-slate-600">Patients can only book appointments in the app with partner hospitals.</p>
            <Link href="/partners" className="text-xs font-bold text-brand-700 underline">
              See partner plans
            </Link>
          </div>
        )}
        <div className="flex gap-3 text-center">
          <div className="rounded-xl bg-brand-50 px-4 py-2">
            <p className="text-xl font-extrabold text-brand-700">{open.length}</p>
            <p className="text-[10px] font-semibold text-slate-600">Open requests</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-2">
            <p className="text-xl font-extrabold text-slate-800">{data.leads.length}</p>
            <p className="text-[10px] font-semibold text-slate-600">Total</p>
          </div>
        </div>
      </section>

      {/* Leads */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">Patient requests</h2>
        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-brand-700" />
          Every patient below ticked consent to share these details with your hospital. Use them only for this request.
        </p>
        {data.leads.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
            No patient requests yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {data.leads.map((l) => (
              <li key={l.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
                      {l.patient_name}
                      {l.kind === "online_consult" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                          <Video className="h-3 w-3" /> Online consult · {l.consult_minutes} min
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">Appointment</span>
                      )}
                      {l.consult_tier === "premium" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                          <Zap className="h-3 w-3" /> Premium: call now
                        </span>
                      )}
                    </p>
                    <p className="text-slate-600">
                      <a href={`tel:${l.patient_phone}`} className="inline-flex items-center gap-1 font-semibold text-brand-700">
                        <PhoneCall className="h-3 w-3" /> {l.patient_phone}
                      </a>
                      {l.preferred_date ? ` · prefers ${l.preferred_date}` : ""}
                      {l.department ? ` · ${l.department}` : ""}
                    </p>
                    {l.reason && <p className="text-slate-700">“{l.reason}”</p>}
                    <p className="text-[10px] text-slate-400">
                      {fmt(l.created_at)} · consent given {fmt(l.consent_at)}
                    </p>
                  </div>
                  <select
                    aria-label={`Status for ${l.patient_name}`}
                    value={l.status}
                    onChange={(e) => setStatus(l.id, e.target.value as LeadStatus)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold"
                  >
                    {LEAD_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Contact SehatSaarthi */}
      <section className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={send} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <MessageSquare className="h-4 w-4 text-brand-700" /> Contact the SehatSaarthi team
          </h2>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value.slice(0, 120))}
            placeholder="Subject (e.g. billing, wrong price, add a doctor)"
            className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, 2000))}
            rows={4}
            placeholder="Your message"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
          />
          {note && <p className="text-xs font-semibold text-slate-600">{note}</p>}
          <button
            type="submit"
            disabled={sending}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-brand-700 px-4 text-xs font-bold text-white disabled:opacity-50"
          >
            {sending && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Send message
          </button>
        </form>
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Your messages</h2>
          {data.messages.length === 0 ? (
            <p className="text-xs text-slate-500">No messages yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {data.messages.map((m) => (
                <li key={m.id} className="rounded-xl bg-slate-50 p-3">
                  <p className="font-bold text-slate-900">
                    {m.subject} <span className="font-normal text-slate-400">· {fmt(m.created_at)} · {m.status}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{m.body}</p>
                  {m.reply && <p className="mt-2 rounded-lg bg-brand-50 p-2 text-brand-700">SehatSaarthi: {m.reply}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
