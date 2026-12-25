"use client";

import React from "react";
import { useLang } from "@/lib/i18n";
import { NextAppointmentWidget } from "@/components/NextAppointmentWidget";
import { HomeSplash } from "@/components/home/HomeMotion";
import { HomeHero } from "@/components/home/HomeHero";
import { PremiumMember } from "@/components/PremiumMember";
import { usePremium } from "@/lib/usePremium";
import {
  ClosingCta,
  FeatureShowcase,
  HowItWorks,
  PlansSection,
  QuickTiles,
  SpecialitiesAndSymptoms,
  TrustSection,
} from "@/components/home/HomeSections";

/**
 * Home: a calm, roomy landing page. Sections fade in as they scroll into view;
 * a ~1 s heartbeat intro plays once per browser session (skipped for reduced motion).
 */
export default function HomePage() {
  const { lang, t } = useLang();
  const l = lang === "hi" ? "hi" : "en";
  const { isPremium } = usePremium();

  return (
    <div className="space-y-10 pb-6 sm:space-y-12">
      <HomeSplash lang={l} />
      <div className="space-y-5">
        <NextAppointmentWidget />
        <HomeHero lang={l} />
      </div>
      <PremiumMember hi={l === "hi"} />
      <QuickTiles lang={l} />
      <HowItWorks lang={l} />
      <SpecialitiesAndSymptoms lang={l} />
      <FeatureShowcase lang={l} />
      <TrustSection lang={l} />
      {!isPremium && <PlansSection lang={l} />}
      <ClosingCta lang={l} />
      <p className="text-center text-xs text-slate-500">{t.disclaimer}</p>
    </div>
  );
}
