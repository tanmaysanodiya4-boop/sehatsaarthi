"use client";

import React, { useState } from "react";
import type { SectionProps } from "./types";
import { agoText, card, input, primaryBtn } from "./ui";

export function HelpSection({ biz, hi, mode, busy, saveBusiness }: SectionProps) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      {mode === "hospital" && (
        <form
          className={`${card} space-y-3`}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await saveBusiness("POST", { subject, body }, hi ? "भेज दिया। जवाब यहीं आएगा।" : "Sent. The answer will come here.")) {
              setSubject("");
              setBody("");
            }
          }}
        >
          <h2 className="text-lg font-bold text-slate-900">{hi ? "सेहतसारथी टीम को लिखें" : "Write to the SehatSaarthi team"}</h2>
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            <span>{hi ? "किस बारे में" : "What is it about"}</span>
            <input required minLength={3} maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} className={input} />
          </label>
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            <span>{hi ? "संदेश" : "Message"}</span>
            <textarea required minLength={5} maxLength={2000} rows={5} value={body} onChange={(e) => setBody(e.target.value)} className={`${input} py-2.5`} />
          </label>
          <button type="submit" disabled={busy} className={primaryBtn}>{hi ? "भेजें" : "Send"}</button>
        </form>
      )}
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">{hi ? "संदेश" : "Messages"}</h2>
        {biz.messages.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">{hi ? "अभी कोई संदेश नहीं।" : "No messages yet."}</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {biz.messages.map((m) => (
              <li key={m.id} className="space-y-1.5 py-4">
                <p className="font-bold text-slate-900">{m.subject} <span className="font-normal text-slate-500">· {agoText(m.created_at, hi)}</span></p>
                <p className="whitespace-pre-wrap text-slate-700">{m.body}</p>
                {m.reply ? (
                  <p className="rounded-xl bg-brand-50 p-3 text-slate-800"><strong>SehatSaarthi:</strong> {m.reply}</p>
                ) : (
                  <p className="text-xs font-semibold text-slate-500">{hi ? "जवाब का इंतज़ार" : "Waiting for an answer"}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
