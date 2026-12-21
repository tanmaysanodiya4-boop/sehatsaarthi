"use client";

import React from "react";
import { useLang } from "@/lib/i18n";
import { NextAppointmentWidget } from "@/components/NextAppointmentWidget";
import { HomeSplash } from "@/components/home/HomeMotion";
import { HomeHero } from "@/components/home/HomeHero";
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

  return (
    <div className="space-y-16 pb-8 sm:space-y-24">
      <HomeSplash lang={l} />
      <div className="space-y-6">
        <NextAppointmentWidget />
        <HomeHero lang={l} />
      </div>
      <QuickTiles lang={l} />
      <HowItWorks lang={l} />
      <SpecialitiesAndSymptoms lang={l} />
      <FeatureShowcase lang={l} />
      <TrustSection lang={l} />
      <PlansSection lang={l} />
      <ClosingCta lang={l} />
      <p className="text-center text-xs text-slate-500">{t.disclaimer}</p>
    </div>
  );
}
