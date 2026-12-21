"use client";

import React from "react";
import { HeartHandshake, PhoneCall } from "lucide-react";
import { useLang } from "@/lib/i18n";

export function SensitiveCareBanner({ compact = false }: { compact?: boolean }) {
  const { lang } = useLang();

  return (
    <div
      role="note"
      className={`rounded-2xl border border-indigo-200 bg-indigo-50/90 text-indigo-950 ${
        compact ? "p-3.5 text-xs" : "p-4 sm:p-5 text-sm"
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" />
          <div>
            <p className="font-bold">
              {lang === "hi"
                ? "गोपनीय और सम्मानजनक मानसिक स्वास्थ्य सहायता"
                : "Confidential, Judgment-Free Mental Health Support"}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-indigo-900">
              {lang === "hi"
                ? "मानसिक स्वास्थ्य की देखभाल लेना पूरी तरह सामान्य और साहसी कदम है। किसी दवाई का नाम या खुराक बिना डॉक्टर के तय नहीं की जाती। तुरंत बात करने के लिए निःशुल्क राष्ट्रीय हेल्पलाइन Tele-MANAS (14416) 24x7 उपलब्ध है; किसी खतरे की स्थिति में 112 पर कॉल करें।"
                : "Seeking emotional or psychiatric support is a normal, private step—never a personal failing. No medicine names or doses are suggested here. For free 24x7 confidential support, call Tele-MANAS at 14416; if someone is in immediate danger, call 112."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <a
            href="tel:14416"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-800"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            <span>Tele-MANAS 14416</span>
          </a>
          <a
            href="tel:112"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
          >
            <span>112</span>
          </a>
        </div>
      </div>
    </div>
  );
}
