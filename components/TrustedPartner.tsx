"use client";

import React from "react";
import { BadgeCheck, Crown, Repeat, Star } from "lucide-react";
import { offerText, type PremiumOffer, type RatingSummary } from "@/lib/business";
import { followupText } from "@/lib/followup";

const chip = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1";

/** "demo" stays on the tag until the hospital has really signed with us. */
export function TrustedTag({ hi, demo }: { hi: boolean; demo: boolean }) {
  return (
    <span
      title={hi ? "हमारा पार्टनर: ऐप से अपॉइंटमेंट लेता है। ख़राब रेटिंग पर यह टैग हट जाता है।" : "Our partner: takes appointments in the app. Bad patient ratings remove this tag."}
      className={`${chip} bg-brand-50 text-brand-700 ring-brand-200`}
    >
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> {hi ? "भरोसेमंद पार्टनर" : "Trusted partner"}{demo ? (hi ? " (डेमो)" : " (demo)") : ""}
    </span>
  );
}

export function OfferTag({ offer, hi }: { offer: PremiumOffer; hi: boolean }) {
  return (
    <span className={`${chip} bg-amber-50 text-amber-900 ring-amber-200`}>
      <Crown className="h-3 w-3" aria-hidden /> Premium: {offerText(offer, hi)}
    </span>
  );
}

export function FollowupTag({ pct, hi }: { pct: number; hi: boolean }) {
  return (
    <span
      title={hi ? "Premium: 21 दिन के अंदर डॉक्टर को दोबारा दिखाएँ" : "Premium: show the doctor again within 21 days"}
      className={`${chip} bg-amber-50 text-amber-900 ring-amber-200`}
    >
      <Repeat className="h-3 w-3" aria-hidden /> Premium: {followupText(pct, hi)}
    </span>
  );
}

/** Real ratings from patients who visited. The count is always shown, so one happy patient never looks like a hundred. */
export function PatientRating({ rating, hi }: { rating: RatingSummary; hi: boolean }) {
  return (
    <span className={`${chip} bg-white text-slate-800 ring-slate-200`}>
      <Star className="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden /> {rating.avg.toFixed(1)}
      <span className="font-semibold text-slate-600">
        {hi ? `${rating.count} मरीज़` : `${rating.count} ${rating.count === 1 ? "patient" : "patients"}`}
      </span>
    </span>
  );
}
