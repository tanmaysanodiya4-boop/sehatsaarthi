"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { input, primaryBtn } from "./ui";

const EMPTY = { hospitalName: "", city: "", contactName: "", contactPhone: "", contactEmail: "", plan: "standard", message: "" };

/** A hospital leaves its number; the request shows up for admins under Messages. */
export function CallMeForm({ hi, message = "" }: { hi: boolean; message?: string }) {
  const [form, setForm] = useState({ ...EMPTY, message });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/business/partners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : hi ? "नहीं भेजा जा सका। फिर कोशिश करें।" : "Could not send. Please try again.");
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
        <CheckCircle2 className="h-5 w-5" /> {hi ? "मिल गया। हमारी टीम आपको कॉल करेगी।" : "Got it. Our team will call you."}
      </p>
    );
  }
  const fields = [
    ["hospitalName", hi ? "अस्पताल का नाम" : "Hospital name", "organization", true],
    ["city", hi ? "शहर" : "City", "address-level2", true],
    ["contactName", hi ? "आपका नाम" : "Your name", "name", true],
    ["contactPhone", hi ? "मोबाइल" : "Mobile", "tel", true],
  ] as const;
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      {fields.map(([k, label, ac, req]) => (
        <label key={k} className="block space-y-1 text-sm font-semibold text-slate-700">
          <span>{label}</span>
          <input required={req} autoComplete={ac} type={k === "contactPhone" ? "tel" : "text"} maxLength={140} value={form[k]} onChange={set(k)} className={input} />
        </label>
      ))}
      <label className="block space-y-1 text-sm font-semibold text-slate-700 sm:col-span-2">
        <span>{hi ? "कुछ पूछना है? (ज़रूरी नहीं)" : "Anything to ask? (optional)"}</span>
        <textarea rows={3} maxLength={800} value={form.message} onChange={set("message")} className={`${input} py-2.5`} />
      </label>
      {error && <p role="alert" className="text-sm font-semibold text-red-700 sm:col-span-2">{error}</p>}
      <button type="submit" disabled={busy} className={`${primaryBtn} sm:col-span-2 sm:justify-self-start`}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {hi ? "मुझे कॉल करें" : "Call me"}
      </button>
    </form>
  );
}
