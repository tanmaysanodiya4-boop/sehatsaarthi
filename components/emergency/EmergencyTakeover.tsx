"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Ambulance, HeartHandshake, PhoneCall, ShieldAlert } from "lucide-react";
import { guessEmergencyCondition } from "@/lib/emergencyCondition";

interface Props {
  open: boolean;
  lang: "en" | "hi";
  /** What the person wrote; used to pre-pick the emergency type. */
  userText: string;
  selfHarm: boolean;
  onClose: () => void;
}

/**
 * Shown over the chat the moment the safety check finds a danger sign.
 * No list, no data: the one or two things to do right now, in big buttons.
 */
export function EmergencyTakeover({ open, lang, userText, selfHarm, onClose }: Props) {
  const hi = lang === "hi";
  const firstRef = useRef<HTMLAnchorElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    firstRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;

  const condition = guessEmergencyCondition(userText);
  const bigBtn =
    "flex min-h-[80px] w-full items-center justify-center gap-4 rounded-3xl px-6 text-left transition active:scale-[0.99]";

  // On the body, so no animated or scrolled parent can hide or move it.
  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="takeover-title"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="max-h-[96dvh] w-full overflow-y-auto rounded-t-3xl bg-cream p-6 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-8">
        {selfHarm ? (
          <div className="space-y-5">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
              <HeartHandshake className="h-7 w-7" />
            </span>
            <div className="text-center">
              <h2 id="takeover-title" className="text-2xl text-slate-900 sm:text-3xl">
                {hi ? "आप अकेले नहीं हैं।" : "You are not alone."}
              </h2>
              <p className="mt-2 text-base text-slate-700">
                {hi
                  ? "अभी किसी से बात कीजिए। ये कॉल मुफ़्त है, 24 घंटे चलती है, और बात राज़ रहती है।"
                  : "Please talk to someone right now. The call is free, open 24 hours, and private."}
              </p>
            </div>
            <a ref={firstRef} href="tel:14416" className={`${bigBtn} bg-brand-700 text-white hover:bg-brand-800`}>
              <PhoneCall className="h-8 w-8 shrink-0" />
              <span>
                <span className="block text-2xl font-extrabold">{hi ? "14416 पर कॉल करें" : "Call 14416"}</span>
                <span className="block text-sm text-brand-100">Tele-MANAS · {hi ? "मुफ़्त · 24x7" : "free · 24x7"}</span>
              </span>
            </a>
            <a href="tel:112" className={`${bigBtn} min-h-[64px] bg-red-600 text-white hover:bg-red-700`}>
              <ShieldAlert className="h-6 w-6 shrink-0" />
              <span className="text-lg font-extrabold">
                {hi ? "तुरंत खतरा है? 112 पर कॉल करें" : "In danger right now? Call 112"}
              </span>
            </a>
          </div>
        ) : (
          <div className="space-y-5">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-700">
              <ShieldAlert className="h-7 w-7" />
            </span>
            <div className="text-center">
              <h2 id="takeover-title" className="text-2xl text-slate-900 sm:text-3xl">
                {hi ? "ये गंभीर हो सकता है। इंतज़ार मत कीजिए।" : "This could be serious. Please don't wait."}
              </h2>
              <p className="mt-2 text-base text-slate-700">
                {hi ? "घबराइए मत। ये दो काम अभी कीजिए:" : "Stay calm. Do these two things now:"}
              </p>
            </div>
            <a
              ref={firstRef}
              href="tel:108"
              className={`${bigBtn} bg-red-600 text-white shadow-[0_18px_40px_-12px_rgba(220,38,38,0.6)] hover:bg-red-700`}
            >
              <span className="text-3xl font-black">1</span>
              <PhoneCall className="h-8 w-8 shrink-0" />
              <span>
                <span className="block text-2xl font-extrabold">{hi ? "108 पर कॉल करें" : "Call 108"}</span>
                <span className="block text-sm text-red-100">{hi ? "एम्बुलेंस · मुफ़्त · 24x7" : "Ambulance · free · 24x7"}</span>
              </span>
            </a>
            <Link
              href={`/emergency?from=assistant&condition=${condition}`}
              onClick={onClose}
              className={`${bigBtn} bg-night text-white hover:bg-brand-900`}
            >
              <span className="text-3xl font-black">2</span>
              <Ambulance className="h-8 w-8 shrink-0" />
              <span>
                <span className="block text-xl font-extrabold">{hi ? "पास के अस्पताल को खबर करें" : "Alert nearby hospitals"}</span>
                <span className="block text-sm text-brand-200">{hi ? "एक टैप में" : "in one tap"}</span>
              </span>
            </Link>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mx-auto mt-5 block text-sm font-semibold text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline"
        >
          {hi ? "मैं ठीक हूँ, बात जारी रखें" : "I'm safe, continue the chat"}
        </button>
      </div>
    </div>,
    document.body
  );
}
