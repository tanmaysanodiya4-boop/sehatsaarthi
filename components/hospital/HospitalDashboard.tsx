"use client";

import React, { useEffect, useRef } from "react";
import { BedDouble, CalendarCheck, Home, IndianRupee, LineChart, MessageSquare, Siren, Wallet } from "lucide-react";
import { activePlan, planById } from "@/lib/business";
import { DetailsSection } from "./DetailsSection";
import { EmergencySection } from "./EmergencySection";
import { HelpSection } from "./HelpSection";
import { HomeSection } from "./HomeSection";
import { PlanSection } from "./PlanSection";
import { PricesSection } from "./PricesSection";
import { ReportsSection } from "./ReportsSection";
import { RequestsSection } from "./RequestsSection";
import type { DashTab, SectionProps } from "./types";
import { openAlerts } from "./ui";

export const DASH_TABS: Array<{ id: DashTab; en: string; hi: string; icon: typeof Home }> = [
  { id: "home", en: "Home", hi: "होम", icon: Home },
  { id: "requests", en: "Patients", hi: "मरीज़", icon: CalendarCheck },
  { id: "emergency", en: "Emergency", hi: "इमरजेंसी", icon: Siren },
  { id: "details", en: "Beds & details", hi: "बेड और जानकारी", icon: BedDouble },
  { id: "prices", en: "Prices", hi: "कीमतें", icon: IndianRupee },
  { id: "reports", en: "Reports", hi: "रिपोर्ट", icon: LineChart },
  { id: "plan", en: "Plan & payment", hi: "प्लान और भुगतान", icon: Wallet },
  { id: "help", en: "Help", hi: "मदद", icon: MessageSquare },
];

const SECTIONS: Record<DashTab, React.ComponentType<SectionProps>> = {
  home: HomeSection,
  requests: RequestsSection,
  emergency: EmergencySection,
  details: DetailsSection,
  prices: PricesSection,
  reports: ReportsSection,
  plan: PlanSection,
  help: HelpSection,
};

/** One hospital's whole workspace. The same screen serves the hospital, an admin looking in, and the public sample. */
export function HospitalDashboard({
  tab,
  tools,
  notice,
  ...p
}: SectionProps & { tab: DashTab; tools?: React.ReactNode; notice?: React.ReactNode }) {
  const { portal, biz, hi, go, mode } = p;
  const Section = SECTIONS[tab];
  const plan = planById(activePlan(biz.partner));
  const navRef = useRef<HTMLElement | null>(null);

  // On a phone the tabs scroll sideways: keep the open one in sight.
  useEffect(() => {
    const nav = navRef.current;
    const on = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && on) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - 16;
  }, [tab]);
  const count: Partial<Record<DashTab, number>> = {
    requests: biz.leads.filter((l) => l.status === "new").length,
    emergency: openAlerts(portal).length,
  };

  return (
    <div className="lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <nav
        ref={navRef}
        aria-label={hi ? "डैशबोर्ड" : "Dashboard"}
        className="-mx-3 mb-5 flex gap-1.5 overflow-x-auto px-3 pb-1 sm:-mx-6 sm:px-6 lg:sticky lg:top-24 lg:mx-0 lg:mb-0 lg:flex-col lg:overflow-visible lg:px-0"
      >
        {DASH_TABS.map(({ id, en, hi: h, icon: Icon }) => {
          const n = count[id] ?? 0;
          return (
            <button
              key={id}
              type="button"
              aria-current={tab === id ? "page" : undefined}
              onClick={() => go(id)}
              className={`flex min-h-[46px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-4 text-sm font-bold transition-colors ${
                tab === id ? "bg-brand-700 text-white" : "text-slate-700 hover:bg-brand-50"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span>{hi ? h : en}</span>
              {n > 0 && (
                <span className={`ml-auto rounded-full px-2 py-0.5 text-xs tabular-nums ${id === "emergency" ? "bg-red-600 text-white" : tab === id ? "bg-white text-brand-900" : "bg-brand-700 text-white"}`}>
                  {n}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="min-w-0 space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{portal.facility?.name_display ?? (hi ? "अस्पताल" : "Hospital")}</h1>
            <p className="mt-1 text-sm font-semibold text-slate-600">
              {plan ? (hi ? plan.nameHi : plan.nameEn) : hi ? "मुफ़्त लिस्टिंग" : "Free listing"}
              {plan && biz.partner?.is_demo && mode !== "sample" ? (hi ? " · डेमो, बिलिंग नहीं" : " · demo, no billing") : ""}
            </p>
          </div>
          {tools}
        </header>
        {notice}
        <Section {...p} />
      </div>
    </div>
  );
}
