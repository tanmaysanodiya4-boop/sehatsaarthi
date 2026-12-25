"use client";

import React from "react";
import Link from "next/link";
import { HeartPulse, LogOut, Moon, Sun } from "lucide-react";
import { LanguageCapsule } from "@/components/LanguageCapsule";
import { ProBadge } from "@/components/PremiumMember";
import { setTheme, useTheme } from "@/lib/theme";
import { usePremium } from "@/lib/usePremium";

/** Top bar for every hospital page and the admin page: work tools only, nothing sold to patients. */
export function WorkspaceHeader({
  area,
  hi,
  brand,
  signedIn,
  hasDashboard,
  onSignOut,
}: {
  area: "hospital" | "admin";
  hi: boolean;
  brand: string;
  signedIn: boolean;
  /** False until the hospital is approved. */
  hasDashboard: boolean;
  onSignOut: () => void;
}) {
  const theme = useTheme();
  const pro = usePremium().isPremium && signedIn && area === "admin";
  const home = area === "admin" ? "/admin" : hasDashboard ? "/portal" : "/hospital/login";
  const label = area === "admin" ? (hi ? "एडमिन" : "Admin") : hasDashboard ? (hi ? "अस्पताल डैशबोर्ड" : "Hospital dashboard") : hi ? "अस्पतालों के लिए" : "For hospitals";
  const button = "inline-flex h-10 min-w-[40px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-2.5 text-xs font-bold text-white hover:bg-white/20";
  return (
    <header className="sticky top-0 z-40 border-b border-brand-500/20 bg-night/95 text-white backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-shell items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <Link href={home} className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white ring-1 ring-white/25">
            <HeartPulse className="h-5 w-5" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="flex items-center gap-2 text-sm font-extrabold sm:text-base"><span className="truncate">{label}</span>{pro && <ProBadge />}</span>
            <span className="block text-2xs font-medium text-white/70">{brand}</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <LanguageCapsule />
          <button
            type="button"
            className={button}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? (hi ? "लाइट मोड" : "Light mode") : hi ? "डार्क मोड" : "Dark mode"}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link href="/" className={signedIn ? `${button} hidden sm:inline-flex` : button}>{hi ? "मरीज़ों की साइट" : "Patient site"}</Link>
          {signedIn && <button type="button" className={button} onClick={onSignOut} aria-label={hi ? "साइन आउट" : "Sign out"}>
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">{hi ? "साइन आउट" : "Sign out"}</span>
          </button>}
        </div>
      </div>
    </header>
  );
}
