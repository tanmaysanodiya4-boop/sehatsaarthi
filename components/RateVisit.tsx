"use client";

import React, { useState } from "react";
import { Loader2, Star } from "lucide-react";

const WORDS = [["Very bad", "बहुत ख़राब"], ["Bad", "ख़राब"], ["Okay", "ठीक"], ["Good", "अच्छा"], ["Very good", "बहुत अच्छा"]];

/** Stars for a visit that has happened. The hospital sees the stars and words, never the name. */
export function RateVisit({ leadId, hospital, mine, hi, onSaved }: {
  leadId: string;
  hospital: string;
  mine: { stars: number; comment: string | null } | null;
  hi: boolean;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(!mine);
  const [stars, setStars] = useState(mine?.stars ?? 0);
  const [comment, setComment] = useState(mine?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/business/ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, stars, comment }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      setOpen(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : hi ? "सेव नहीं हुआ। फिर कोशिश करें।" : "Not saved. Please try again.");
    }
    setBusy(false);
  };

  if (!open) {
    return (
      <p role="status" className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
        <span className="flex" aria-hidden>
          {WORDS.map((_, i) => <Star key={i} className={`h-4 w-4 ${i < stars ? "fill-amber-400 text-amber-500" : "text-slate-300"}`} />)}
        </span>
        {hi ? `आपने ${stars}/5 दिए। धन्यवाद!` : `You gave ${stars}/5. Thank you!`}
        <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] px-1 text-sm font-bold text-brand-700 underline">{hi ? "बदलें" : "Change"}</button>
      </p>
    );
  }
  return (
    <form onSubmit={save} className="mt-3 space-y-3 rounded-xl bg-brand-50 p-4">
      <p className="text-sm font-bold text-slate-900">{hi ? `${hospital} में आपका अनुभव कैसा रहा?` : `How was your visit to ${hospital}?`}</p>
      <div role="radiogroup" aria-label={hi ? "रेटिंग" : "Rating"} className="flex items-center">
        {WORDS.map((w, i) => (
          <button
            key={w[0]}
            type="button"
            role="radio"
            aria-checked={stars === i + 1}
            aria-label={`${i + 1}: ${w[hi ? 1 : 0]}`}
            onClick={() => setStars(i + 1)}
            className="flex h-11 w-11 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            <Star className={`h-7 w-7 ${i < stars ? "fill-amber-400 text-amber-500" : "text-slate-400"}`} aria-hidden />
          </button>
        ))}
        {stars > 0 && <span className="ml-2 text-sm font-bold text-slate-800">{WORDS[stars - 1][hi ? 1 : 0]}</span>}
      </div>
      {stars > 0 && (
        <>
          <label className="block text-sm font-semibold text-slate-700">
            {hi ? "कुछ लिखना चाहेंगे? (ज़रूरी नहीं)" : "Anything to add? (optional)"}
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 400))}
              rows={2}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
          </label>
          <p className="text-xs text-slate-600">
            {hi ? "अस्पताल को सितारे और आपके शब्द दिखेंगे, नाम नहीं। बाकी मरीज़ों को सिर्फ़ सितारे दिखेंगे।" : "The hospital sees your stars and words, not your name. Other patients see only the stars."}
          </p>
          <button type="submit" disabled={busy} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {hi ? "रेटिंग भेजें" : "Send rating"}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
    </form>
  );
}
