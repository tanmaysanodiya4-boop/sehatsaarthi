"use client";

import React, { useEffect, useRef } from "react";
import { BedDouble, CalendarCheck, IndianRupee, LayoutDashboard, LineChart, MessageSquare, Siren, Wallet } from "lucide-react";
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
import { allVisits } from "./visits";

const GROUPS: Array<{ en: string; hi: string; tabs: Array<{ id: DashTab; en: string; hi: string; icon: typeof Siren }> }> = [
  {
    en: "Front desk",
    hi: "फ़्रंट डेस्क",
    tabs: [
      { id: "home", en: "Today", hi: "आज", icon: LayoutDashboard },
      { id: "requests", en: "Patients", hi: "मरीज़", icon: CalendarCheck },
      { id: "emergency", en: "Emergency", hi: "इमरजेंसी", icon: Siren },
    ],
  },
  {
    en: "Hospital",
    hi: "अस्पताल",
    tabs: [
      { id: "details", en: "Beds & details", hi: "बेड और जानकारी", icon: BedDouble },
      { id: "prices", en: "Prices & offers", hi: "कीमतें और छूट", icon: IndianRupee },
    ],
  },
  {
    en: "Business",
    hi: "कारोबार",
    tabs: [
      { id: "reports", en: "Reports", hi: "रिपोर्ट", icon: LineChart },
      { id: "plan", en: "Plan & payment", hi: "प्लान और भुगतान", icon: Wallet },
      { id: "help", en: "Help", hi: "मदद", icon: MessageSquare },
    ],
  },
];
export const DASH_TABS = GROUPS.flatMap((g) => g.tabs);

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
const ER = {
  open: { en: "Emergency open", hi: "इमरजेंसी खुली", dot: "bg-emerald-600" },
  busy: { en: "Emergency busy", hi: "इमरजेंसी व्यस्त", dot: "bg-amber-600" },
  diverted: { en: "Emergency closed", hi: "इमरजेंसी बंद", dot: "bg-red-600" },
};

/** One hospital's whole workspace. The same screen serves the hospital, an admin looking in, and the public demo. */
export function HospitalDashboard({
  tab,
  tools,
  notice,
  offline = false,
  ...p
}: SectionProps & { tab: DashTab; tools?: React.ReactNode; notice?: React.ReactNode; offline?: boolean }) {
  const { portal, biz, hi, go } = p;
  const Section = SECTIONS[tab];
  const plan = planById(activePlan(biz.partner));
  const er = portal.availability && ER[portal.availability.er_status];
  const now = DASH_TABS.find((t) => t.id === tab)!;
  const navRef = useRef<HTMLElement | null>(null);

  // On a phone the tabs scroll sideways: keep the open one in sight.
  useEffect(() => {
    const nav = navRef.current;
    const on = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && on) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - 16;
  }, [tab]);
  const count: Partial<Record<DashTab, number>> = {
    requests: allVisits(portal, biz).filter((v) => v.status === "new").length,
    emergency: openAlerts(portal).length,
  };

  return (
    <div data-no-motion className="dash space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="min-w-0">
          <p className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{portal.facility?.name_display ?? (hi ? "अस्पताल" : "Hospital")}</p>
          <p className="mt-0.5 text-sm text-slate-600">
            {new Date().toLocaleDateString(hi ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}
            {" · "}
            {plan ? (hi ? plan.nameHi : plan.nameEn) : hi ? "मुफ़्त लिस्टिंग" : "Free listing"}
            {plan && biz.partner?.is_demo ? (hi ? " (डेमो, बिलिंग नहीं)" : " (demo, no billing)") : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" className={`inline-flex min-h-[44px] items-center gap-2 px-1 text-sm font-semibold ${offline ? "text-amber-900" : "text-slate-700"}`}>
            <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${offline ? "bg-amber-600" : "dash-live bg-emerald-600"}`} />
            {offline ? (hi ? "इंटरनेट नहीं, पुराने आँकड़े" : "No connection, numbers are old") : hi ? "लाइव" : "Live"}
          </span>
          {er && (
            <button type="button" onClick={() => go("details")} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 hover:bg-slate-50">
              <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${er.dot}`} /> {hi ? er.hi : er.en}
            </button>
          )}
          {tools}
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[208px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <nav
          ref={navRef}
          aria-label={hi ? "डैशबोर्ड" : "Dashboard"}
          className="-mx-3 mb-5 flex gap-1.5 overflow-x-auto px-3 pb-1 sm:-mx-6 sm:px-6 lg:sticky lg:top-24 lg:mx-0 lg:mb-0 lg:block lg:space-y-5 lg:overflow-visible lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:p-3"
        >
          {GROUPS.map((g) => (
            <div key={g.en} className="contents lg:block lg:space-y-1">
              <p className="hidden px-3 pb-1 text-xs font-semibold text-slate-500 lg:block">{hi ? g.hi : g.en}</p>
              {g.tabs.map(({ id, en, hi: h, icon: Icon }) => {
                const n = count[id] ?? 0;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={tab === id ? "page" : undefined}
                    onClick={() => go(id)}
                    className={`flex min-h-[44px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold lg:w-full ${
                      tab === id ? "bg-brand-700 text-white" : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span>{hi ? h : en}</span>
                    {n > 0 && (
                      <span className={`ml-auto rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${id === "emergency" ? "bg-red-600 text-white" : tab === id ? "bg-white text-brand-900" : "bg-brand-700 text-white"}`}>
                        {n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="min-w-0 space-y-5">
          {notice}
          <h1 className={tab === "home" ? "sr-only" : "text-xl text-slate-900"}>{hi ? now.hi : now.en}</h1>
          <div key={tab} className="sehat-appear"><Section {...p} /></div>
        </div>
      </div>
    </div>
  );
}
