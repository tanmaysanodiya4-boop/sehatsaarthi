"use client";

import React, { type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  Database,
  Download,
  FileHeart,
  GitCompare,
  HeartPulse,
  Home,
  IndianRupee,
  Languages,
  PhoneCall,
  PlayCircle,
  ReceiptText,
  Sparkles,
  Stethoscope,
  UserRound,
  WifiOff,
  X,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { usePwa } from "@/components/PwaRegister";

interface NavItem {
  href: string;
  key:
    | "home"
    | "assistant"
    | "health"
    | "cost"
    | "asliKharcha"
    | "billCheck"
    | "report"
    | "hospitals"
    | "doctors"
    | "compare"
    | "insights"
    | "plan";
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", key: "home", icon: Home },
  { href: "/assistant", key: "assistant", icon: Stethoscope },
  { href: "/health", key: "health", icon: BookOpen },
  { href: "/cost", key: "cost", icon: IndianRupee },
  { href: "/asli-kharcha", key: "asliKharcha", icon: Sparkles },
  { href: "/bill-check", key: "billCheck", icon: ReceiptText },
  { href: "/report", key: "report", icon: FileHeart },
  { href: "/hospitals", key: "hospitals", icon: Building2 },
  { href: "/doctors", key: "doctors", icon: UserRound },
  { href: "/compare", key: "compare", icon: GitCompare },
  { href: "/insights", key: "insights", icon: BarChart3 },
  { href: "/plan", key: "plan", icon: ClipboardList },
];

/**
 * Shared responsive shell:
 * - Sticky desktop header with brand, navigation links, 108 shortcut, and EN/हिंदी toggle
 * - Mobile bottom tab bar with large touch targets
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { lang, toggleLang, t } = useLang();
  const { mode: dataMode, trustCounts } = useDataTrust();
  const {
    isOnline,
    isInstalled,
    installHintOpen,
    setInstallHintOpen,
    triggerInstall,
  } = usePwa();

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-[#F8FAFC] text-slate-900">
      {/* Offline Mode Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-xs font-semibold text-amber-950"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-800" />
            <span>
              {lang === "hi"
                ? "आप ऑफ़लाइन हैं — कैश किए गए खर्च अनुमानक, अस्पताल सूची, सहायक नियम, स्वास्थ्य कोश और मेरा प्लान काम करते रहेंगे।"
                : "Offline mode — cached Cost Estimator, Hospital List, Assistant rules, Health Library & My Plan continue to work."}
            </span>
          </span>
        </div>
      )}

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl py-1 pr-2 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm">
              <HeartPulse className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                {t.brandName}
              </span>
              <span className="hidden text-[11px] font-medium text-[#0F766E] sm:block">
                Tier 2/3 India Care Navigator
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#0F766E] text-white shadow-sm"
                      : "text-slate-600 hover:bg-teal-50 hover:text-[#0F766E]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{t.nav[item.key]}</span>
                </Link>
              );
            })}
          </nav>

          {/* Header Actions: Install App + Guided Demo + Quick 108 + Language Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {!isInstalled && (
              <button
                type="button"
                onClick={triggerInstall}
                aria-label={lang === "hi" ? "ऐप इंस्टॉल करें" : "Install app"}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-teal-100"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {lang === "hi" ? "ऐप इंस्टॉल करें" : "Install app"}
                </span>
              </button>
            )}

            <Link
              href="/login"
              className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0F766E]/40 hover:bg-teal-50 hover:text-[#0F766E] sm:inline-flex"
            >
              <span>{lang === "hi" ? "लॉगिन" : "Sign in"}</span>
            </Link>

            <Link
              href="/demo"
              className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0F766E]/40 hover:bg-teal-50 hover:text-[#0F766E] sm:inline-flex"
            >
              <PlayCircle className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>{lang === "hi" ? "डेमो" : "Demo"}</span>
            </Link>

            <a
              href="tel:108"
              className="hidden min-h-[40px] items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 ring-1 ring-red-200 transition-colors hover:bg-red-100 lg:inline-flex"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              <span>108</span>
            </a>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language between English and Hindi"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0F766E]/40 hover:bg-teal-50 hover:text-[#0F766E] sm:min-h-[44px] sm:px-3.5 sm:text-sm"
            >
              <Languages className="h-4 w-4 text-[#0F766E]" />
              <span>{lang === "en" ? "EN / हिंदी" : "हिंदी / EN"}</span>
            </button>
          </div>
        </div>

        {/* Fallback Install Guidance Bar when browser hasn't fired beforeinstallprompt */}
        {installHintOpen && (
          <div className="border-t border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-950">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <p>
                {lang === "hi"
                  ? "इंस्टॉल करने के लिए ब्राउज़र के पता बार (Add to Home Screen / Install SehatSaarthi) विकल्प का उपयोग करें।"
                  : "To install SehatSaarthi for offline access, use your browser menu → 'Install app' or 'Add to Home Screen'."}
              </p>
              <button
                type="button"
                onClick={() => setInstallHintOpen(false)}
                aria-label="Close install hint"
                className="rounded-lg p-1 text-teal-900 hover:bg-teal-200/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Area (extra bottom padding on mobile for tab bar) */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-6 md:py-8 md:pb-12">
        {children}
      </main>

      {/* Footer (hidden behind bottom bar padding cleanly on mobile) */}
      <footer className="border-t border-slate-200 bg-white pb-20 md:pb-0">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6">
          <div className="flex flex-wrap items-center gap-3 font-medium text-slate-600">
            <Activity className="h-4 w-4 text-[#0F766E]" />
            <span>{t.brandName}</span>
            <span
              title={
                dataMode === "live"
                  ? "Connected to Supabase + PostGIS snapshot"
                  : "Using seeded /data/*.json offline fallback"
              }
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                dataMode === "live"
                  ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                  : "bg-amber-50 text-amber-900 ring-amber-200"
              }`}
            >
              <Database className="h-3 w-3" />
              <span>
                {dataMode === "live"
                  ? lang === "hi"
                    ? `लाइव डेटा (${trustCounts.totalFacilities.toLocaleString("en-IN")})`
                    : `Live data (${trustCounts.totalFacilities.toLocaleString("en-IN")})`
                  : lang === "hi"
                  ? "ऑफ़लाइन डेटा (JSON)"
                  : "Offline data (JSON)"}
              </span>
            </span>
            <span className="text-slate-300">·</span>
            <Link
              href="/trust"
              className="text-xs font-semibold text-[#0F766E] hover:underline"
            >
              {t.trustPage.trustLinkLabel}
            </Link>
            <span className="text-slate-300">·</span>
            <Link
              href="/demo"
              className="text-xs font-semibold text-[#0F766E] hover:underline"
            >
              {lang === "hi" ? "5-चरण गाइडेड डेमो" : "5-Step Guided Demo"}
            </Link>
            <span className="text-slate-300">·</span>
            <Link
              href="/emergency"
              className="text-xs font-semibold text-red-600 hover:underline"
            >
              Emergency
            </Link>
            <span className="text-slate-300">·</span>
            <Link
              href="/account"
              className="text-xs font-semibold text-slate-600 hover:text-[#0F766E] hover:underline"
            >
              Account
            </Link>
            <span className="text-slate-300">·</span>
            <Link
              href="/hospital/register"
              className="text-xs font-semibold text-slate-600 hover:text-[#0F766E] hover:underline"
            >
              Portal Onboarding
            </Link>
            <span className="text-slate-300">·</span>
            <Link
              href="/admin"
              className="text-xs font-semibold text-slate-600 hover:text-[#0F766E] hover:underline"
            >
              Admin
            </Link>
          </div>
          <p>{t.footerNote}</p>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="flex items-center gap-1 overflow-x-auto px-2 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[52px] min-w-[66px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-[10px] font-medium transition-colors ${
                  isActive
                    ? "bg-teal-50 text-[#0F766E] font-semibold"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate max-w-full">{t.nav[item.key]}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
