"use client";

import React from "react";
import { normalizeIndianMobile } from "@/lib/business";

/** A number the hospital can call back. Always optional: an empty or wrong number never stops the alert. */
export function EmergencyPhone({ value, onChange, hi }: { value: string; onChange: (v: string) => void; hi: boolean }) {
  const wrong = value.trim() !== "" && !normalizeIndianMobile(value);
  return (
    <div>
      <label htmlFor="emergency-phone" className="mb-2 block text-sm font-bold text-slate-700">
        {hi ? "आपका फ़ोन नंबर (वैकल्पिक)" : "Your phone number (optional)"}
      </label>
      <input
        id="emergency-phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={16}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={hi ? "10 अंकों का मोबाइल नंबर" : "10-digit mobile number"}
        aria-describedby="emergency-phone-note"
        className="min-h-[52px] w-full rounded-2xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
      />
      <p id="emergency-phone-note" aria-live="polite" className={`mt-1.5 text-sm ${wrong ? "font-semibold text-amber-800" : "text-slate-600"}`}>
        {wrong
          ? hi
            ? "नंबर पूरा नहीं है। अलर्ट फिर भी जाएगा, बिना नंबर के।"
            : "This number is not complete. The alert will still go, without it."
          : hi
            ? "ताकि अस्पताल आपको वापस कॉल कर सके।"
            : "So the hospital can call you back."}
      </p>
    </div>
  );
}
