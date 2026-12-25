"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpToLine, BadgePercent, Crown, Repeat, Zap } from "lucide-react";
import { PREMIUM_CONSULT_MINUTES, PREMIUM_CONSULTS_PER_MONTH } from "@/lib/business";
import { FOLLOWUP_DAYS, FOLLOWUP_MAX_PCT } from "@/lib/followup";
import { usePremium } from "@/lib/usePremium";

export function ProBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 font-sans text-2xs font-extrabold text-black ${className}`}>
      <Crown className="h-3 w-3" aria-hidden /> PRO
    </span>
  );
}

/** What a Premium member already has, each one a button to use it. Nothing here sells. */
export function PremiumMember({ hi, title = "h2" }: { hi: boolean; title?: "h1" | "h2" }) {
  const { state, isPremium } = usePremium();
  if (!isPremium) return null;
  const Title = title;
  const left = state?.callsLeft;
  const until = state?.expiresAt && new Date(state.expiresAt).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric" });
  const perks = [
    {
      href: "/premium#doctor",
      icon: Zap,
      name: hi ? "तुरंत डॉक्टर से बात" : "Talk to a doctor now",
      line:
        typeof left === "number"
          ? hi
            ? `इस महीने ${PREMIUM_CONSULTS_PER_MONTH} में से ${left} कॉल बाकी`
            : `${left} of ${PREMIUM_CONSULTS_PER_MONTH} instant calls left this month`
          : hi
            ? `${PREMIUM_CONSULT_MINUTES} मिनट तक की कॉल`
            : `Calls up to ${PREMIUM_CONSULT_MINUTES} minutes`,
    },
    {
      href: "/premium#benefits",
      icon: BadgePercent,
      name: hi ? "अस्पतालों में छूट" : "Hospital discounts",
      line: hi ? "देखें कौन सा अस्पताल छूट दे रहा है" : "See which hospitals give you one",
    },
    {
      href: "/find-care?tab=hospitals&partner=1",
      icon: ArrowUpToLine,
      name: hi ? "अपॉइंटमेंट में आगे" : "Go to the top of the list",
      line: hi ? "पार्टनर अस्पताल में आपका अनुरोध ऊपर" : "Your visit requests come first at partner hospitals",
    },
    {
      href: "/appointments",
      icon: Repeat,
      name: hi ? "डॉक्टर को दोबारा दिखाएँ" : "See the doctor again",
      line: hi ? `${FOLLOWUP_DAYS} दिन के अंदर, ${FOLLOWUP_MAX_PCT}% या कम फ़ीस में` : `Within ${FOLLOWUP_DAYS} days, for ${FOLLOWUP_MAX_PCT}% of the fee or less`,
    },
  ];
  return (
    <section className="rounded-3xl bg-night p-5 text-white shadow-lg ring-2 ring-amber-400 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Title className="flex items-center gap-2.5 text-xl font-bold sm:text-2xl">
          <Crown className="h-6 w-6 text-amber-300" aria-hidden /> {hi ? "आपका Premium" : "Your Premium"}
          <ProBadge />
        </Title>
        <p className="text-sm text-white/80">
          {state?.role === "admin" ? (hi ? "एडमिन खाते में शामिल" : "Included with your admin account") : until ? (hi ? `${until} तक (डेमो)` : `Until ${until} (demo)`) : ""}
        </p>
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {perks.map(({ href, icon: Icon, name, line }) => (
          <li key={href}>
            <Link href={href} className="group flex h-full items-start gap-3 rounded-2xl bg-white/10 p-4 transition hover:bg-white/20">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400 text-black">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{name}</span>
                <span className="mt-0.5 block text-sm text-white/80">{line}</span>
              </span>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-amber-300 transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
