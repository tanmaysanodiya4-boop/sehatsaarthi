"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  ChevronDown,
  ClipboardList,
  Database,
  Download,
  FileHeart,
  GitCompare,
  Globe,
  HeartPulse,
  Home,
  IndianRupee,
  Lock,
  LogIn,
  LogOut,
  MoreVertical,
  Pause,
  PhoneCall,
  Play,
  PlayCircle,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
  UserCheck,
  UserRound,
  WifiOff,
  Wrench,
  X,
} from "lucide-react";
import { useLang, type Lang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { usePwa } from "@/components/PwaRegister";

/**
 * Available routes registry so hidden/unbuilt pages never produce broken 404 links.
 * Toggled cleanly when routes are added or removed across branches.
 */
const EXISTING_ROUTES = new Set<string>([
  "/",
  "/assistant",
  "/asli-kharcha",
  "/emergency",
  "/hospitals",
  "/doctors",
  "/compare",
  "/cost",
  "/bill-check",
  "/health",
  "/tools",
  "/report",
  "/insights",
  "/plan",
  "/trust",
  "/demo",
  "/account",
  "/login",
  "/signup",
  "/hospital/register",
  "/portal",
  "/admin",
]);

interface LanguageOption {
  code: Lang;
  label: string;
  short: string;
}

const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "en", label: "English", short: "EN" },
  { code: "hi", label: "हिन्दी", short: "हिं" },
];

interface AuthMeUser {
  id: string;
  email: string;
  role: "patient" | "hospital_staff" | "admin";
  fullName: string | null;
  facilityId: string | null;
}

interface MoreGroup {
  id: string;
  titleEn: string;
  titleHi: string;
  items: Array<{
    href: string;
    labelEn: string;
    labelHi: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const MORE_GROUPS: MoreGroup[] = [
  {
    id: "find-care",
    titleEn: "Find care",
    titleHi: "देखभाल खोजें",
    items: [
      { href: "/hospitals", labelEn: "Hospitals", labelHi: "अस्पताल", icon: Building2 },
      { href: "/doctors", labelEn: "Doctors", labelHi: "डॉक्टर", icon: UserRound },
      { href: "/compare", labelEn: "Compare", labelHi: "तुलना", icon: GitCompare },
    ],
  },
  {
    id: "money",
    titleEn: "Money",
    titleHi: "खर्च व बिल",
    items: [
      { href: "/cost", labelEn: "Cost Estimator", labelHi: "खर्च अनुमानक", icon: IndianRupee },
      { href: "/bill-check", labelEn: "Bill Checker", labelHi: "बिल जांच", icon: ReceiptText },
    ],
  },
  {
    id: "health",
    titleEn: "Health",
    titleHi: "स्वास्थ्य ज्ञान",
    items: [
      { href: "/health", labelEn: "Health Library", labelHi: "स्वास्थ्य कोश", icon: BookOpen },
      {
        href: "/tools",
        labelEn: "Health Tools (BMI & Due Date)",
        labelHi: "स्वास्थ्य टूल",
        icon: Wrench,
      },
      { href: "/report", labelEn: "Report Analyzer", labelHi: "रिपोर्ट विश्लेषण", icon: FileHeart },
    ],
  },
  {
    id: "insights",
    titleEn: "Insights",
    titleHi: "डेटा अंतर्दृष्टि",
    items: [
      { href: "/insights", labelEn: "City Insights", labelHi: "शहर अंतर्दृष्टि", icon: BarChart3 },
    ],
  },
  {
    id: "my-stuff",
    titleEn: "My stuff",
    titleHi: "मेरा डेटा",
    items: [
      { href: "/appointments", labelEn: "Appointments", labelHi: "अपॉइंटमेंट्स", icon: Calendar },
      { href: "/plan", labelEn: "My Plan", labelHi: "मेरा प्लान", icon: ClipboardList },
    ],
  },
  {
    id: "about",
    titleEn: "About",
    titleHi: "जानकारी",
    items: [
      { href: "/trust", labelEn: "Trust & Privacy", labelHi: "विश्वास और गोपनीयता", icon: ShieldCheck },
      { href: "/demo", labelEn: "Demo mode", labelHi: "डेमो मोड", icon: PlayCircle },
    ],
  },
];

/**
 * Clean health-publisher global navigation shell:
 * - Dark-teal sticky desktop/mobile header (~64px) with only 2 primary links
 *   ("Health Check" & "Asli Kharcha"), persistent red Emergency pill,
 *   Language selector popover, Sign-in modal / Avatar menu, and grouped "More" menu.
 * - Slim honest auto-scrolling Info Strip reading live counts from useDataTrust().
 * - 5-tab mobile bottom bar.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, t } = useLang();
  const { mode: dataMode, trustCounts } = useDataTrust();
  const {
    isOnline,
    canInstall,
    isInstalled,
    installHintOpen,
    setInstallHintOpen,
    triggerInstall,
  } = usePwa();

  const [authUser, setAuthUser] = useState<AuthMeUser | null>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInTab, setSignInTab] = useState<"patient" | "hospital" | "admin">("patient");

  const [stripPaused, setStripPaused] = useState(false);
  const [mobileFactIdx, setMobileFactIdx] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const avatarMenuRef = useRef<HTMLDivElement | null>(null);
  const signInModalRef = useRef<HTMLDivElement | null>(null);
  const signInTriggerRef = useRef<HTMLButtonElement | null>(null);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as {
        authenticated: boolean;
        user: AuthMeUser | null;
      };
      setAuthUser(body.authenticated ? body.user : null);
    } catch {
      // Offline / unreachable: stay in guest state silently
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [pathname, refreshAuth]);

  // Respect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setPrefersReducedMotion(mq.matches);
      if (mq.matches) setStripPaused(true);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Live info strip facts (counts come strictly from useDataTrust)
  const infoFacts = useMemo(() => {
    const count = trustCounts.totalFacilities.toLocaleString("en-IN");
    return [
      {
        id: "mapped",
        icon: Building2,
        en: `${count} facilities mapped across Madhya Pradesh`,
        hi: `मध्य प्रदेश में ${count} सुविधाएं मैप की गईं`,
      },
      {
        id: "refs",
        icon: IndianRupee,
        en: "Official government price references (where available)",
        hi: "आधिकारिक सरकारी मूल्य संदर्भ (जहाँ उपलब्ध हो)",
      },
      {
        id: "langs",
        icon: Globe,
        en: "Hindi and English",
        hi: "हिन्दी और अंग्रेज़ी",
      },
      {
        id: "device",
        icon: Lock,
        en: "Your health data stays on your device",
        hi: "आपका स्वास्थ्य डेटा आपके डिवाइस पर रहता है",
      },
      {
        id: "guidance",
        icon: ShieldCheck,
        en: "Guidance only, not a diagnosis",
        hi: "केवल मार्गदर्शन, चिकित्सकीय निदान नहीं",
      },
      {
        id: "free",
        icon: HeartPulse,
        en: "Free for patients",
        hi: "मरीज़ों के लिए निःशुल्क",
      },
    ];
  }, [trustCounts.totalFacilities]);

  // Mobile single-fact auto-rotation when not paused and not reduced motion
  useEffect(() => {
    if (stripPaused || prefersReducedMotion) return;
    const id = window.setInterval(() => {
      setMobileFactIdx((prev) => (prev + 1) % infoFacts.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [stripPaused, prefersReducedMotion, infoFacts.length]);

  // Close menus on route change
  useEffect(() => {
    setLangOpen(false);
    setMoreOpen(false);
    setAvatarOpen(false);
    setSignInOpen(false);
  }, [pathname]);

  // Outside click handler for popovers
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const tNode = e.target as Node;
      if (langOpen && langMenuRef.current && !langMenuRef.current.contains(tNode)) {
        setLangOpen(false);
      }
      if (moreOpen && moreMenuRef.current && !moreMenuRef.current.contains(tNode)) {
        setMoreOpen(false);
      }
      if (avatarOpen && avatarMenuRef.current && !avatarMenuRef.current.contains(tNode)) {
        setAvatarOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [langOpen, moreOpen, avatarOpen]);

  // Keyboard handling: Esc closes popovers & focus-traps Sign-in modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (signInOpen) {
          setSignInOpen(false);
          signInTriggerRef.current?.focus();
        }
        if (moreOpen) {
          setMoreOpen(false);
          moreButtonRef.current?.focus();
        }
        setLangOpen(false);
        setAvatarOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [signInOpen, moreOpen]);

  // Focus trap inside Sign-in modal
  useEffect(() => {
    if (!signInOpen || !signInModalRef.current) return;
    const modal = signInModalRef.current;
    const focusables = modal.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    focusables[0]?.focus();

    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    modal.addEventListener("keydown", trap);
    return () => modal.removeEventListener("keydown", trap);
  }, [signInOpen, signInTab]);

  // Arrow-key navigation inside "⋮" More dropdown
  const handleMoreKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
    );
    if (items.length === 0) return;
    e.preventDefault();
    const idx = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") items[(idx + 1) % items.length].focus();
    else if (e.key === "ArrowUp") items[(idx - 1 + items.length) % items.length].focus();
    else if (e.key === "Home") items[0].focus();
    else if (e.key === "End") items[items.length - 1].focus();
  };

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors
    }
    setAuthUser(null);
    setAvatarOpen(false);
    router.refresh();
  };

  const filteredMoreGroups = useMemo(() => {
    return MORE_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((item) => EXISTING_ROUTES.has(item.href)),
    })).filter((g) => g.items.length > 0);
  }, []);

  const currentLangObj =
    LANGUAGE_OPTIONS.find((l) => l.code === lang) ?? LANGUAGE_OPTIONS[0];

  const userInitial =
    (authUser?.fullName?.trim()?.[0] || authUser?.email?.[0] || "U").toUpperCase();

  // Mobile 5-item bottom bar
  const mobileBottomNav = useMemo(() => {
    const fifthItem = EXISTING_ROUTES.has("/appointments")
      ? { href: "/appointments", en: "Appointments", hi: "अपॉइंटमेंट्स", icon: Calendar }
      : { href: "/plan", en: "My Plan", hi: "मेरा प्लान", icon: ClipboardList };

    return [
      { href: "/", en: "Home", hi: "होम", icon: Home },
      { href: "/assistant", en: "Health Check", hi: "स्वास्थ्य जांच", icon: Stethoscope },
      { href: "/hospitals", en: "Find care", hi: "देखभाल", icon: Building2 },
      { href: "/asli-kharcha", en: "Asli Kharcha", hi: "असली खर्च", icon: Sparkles },
      fifthItem,
    ];
  }, []);

  const MobileFactIcon = infoFacts[mobileFactIdx]?.icon ?? Building2;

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
                ? "आप ऑफ़लाइन हैं — कैश किए गए खर्च अनुमानक, अस्पताल सूची, सहायक नियम और स्वास्थ्य कोश काम करते रहेंगे।"
                : "Offline mode — cached Cost Estimator, Hospital List, Assistant rules & Health Library continue to work."}
            </span>
          </span>
        </div>
      )}

      {/* Dark-Teal Publisher-Style Sticky Header (64px) */}
      <header className="sticky top-0 z-40 border-b border-teal-950/30 bg-[#0B2523] text-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          {/* Left: Brand + Primary Links (Desktop only 2 primary links) */}
          <div className="flex min-w-0 items-center gap-6">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 text-white focus-visible:outline-teal-300"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm ring-1 ring-white/20">
                <HeartPulse className="h-5 w-5" />
              </span>
              <span className="text-base font-extrabold tracking-tight sm:text-lg">
                {t.brandName}
              </span>
            </Link>

            <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1">
              {[
                { href: "/assistant", en: "Health Check", hi: "स्वास्थ्य जांच" },
                { href: "/asli-kharcha", en: "Asli Kharcha", hi: "असली खर्च" },
              ].map((link) => {
                const active = pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`relative flex h-16 items-center px-3.5 text-sm font-semibold transition-colors ${
                      active
                        ? "text-white"
                        : "text-teal-100/85 hover:text-white"
                    }`}
                  >
                    <span>{lang === "hi" ? link.hi : link.en}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-teal-300"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right side in strict order: Emergency pill | Language | Sign in | More (⋮) */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {/* 1. Red Emergency Pill */}
            <Link
              href="/emergency"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-red-700 sm:px-3.5"
            >
              <PhoneCall className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === "hi" ? "आपातकाल" : "Emergency"}</span>
            </Link>

            {/* 2. Language Selector Popover */}
            <div ref={langMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setLangOpen((v) => !v);
                  setMoreOpen(false);
                  setAvatarOpen(false);
                }}
                aria-expanded={langOpen}
                aria-haspopup="menu"
                aria-label={lang === "hi" ? "भाषा बदलें" : "Choose language"}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <Globe className="h-3.5 w-3.5 text-teal-200" />
                <span>{currentLangObj.short}</span>
                <ChevronDown className="hidden h-3 w-3 opacity-75 sm:inline" />
              </button>

              {langOpen && (
                <div
                  role="menu"
                  aria-label="Languages"
                  className="absolute right-0 mt-2 w-40 rounded-2xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-xl z-50"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={lang === opt.code}
                      onClick={() => {
                        setLang(opt.code);
                        setLangOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        lang === opt.code
                          ? "bg-teal-50 text-teal-800"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[11px] font-bold opacity-75">
                        {opt.short}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Sign in Button OR Authenticated Avatar Menu */}
            {!authUser ? (
              <button
                ref={signInTriggerRef}
                type="button"
                onClick={() => {
                  setSignInOpen(true);
                  setLangOpen(false);
                  setMoreOpen(false);
                }}
                aria-label={lang === "hi" ? "साइन इन" : "Sign in"}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 sm:px-3"
              >
                <LogIn className="h-3.5 w-3.5 text-teal-200" />
                <span className="hidden sm:inline">
                  {lang === "hi" ? "साइन इन" : "Sign in"}
                </span>
              </button>
            ) : (
              <div ref={avatarMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAvatarOpen((v) => !v);
                    setLangOpen(false);
                    setMoreOpen(false);
                  }}
                  aria-expanded={avatarOpen}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-teal-300/60 bg-teal-600 text-xs font-extrabold text-white hover:bg-teal-500"
                >
                  {userInitial}
                </button>
                {avatarOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-52 rounded-2xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-xl z-50"
                  >
                    <div className="border-b border-slate-100 px-3 py-2">
                      <div className="truncate text-xs font-bold text-slate-900">
                        {authUser.fullName || authUser.email}
                      </div>
                      <div className="text-[11px] capitalize text-slate-500">
                        {authUser.role.replace("_", " ")}
                      </div>
                    </div>
                    {EXISTING_ROUTES.has("/appointments") && (
                      <Link
                        href="/appointments"
                        className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Calendar className="h-3.5 w-3.5 text-teal-700" />
                        {lang === "hi" ? "मेरे अपॉइंटमेंट्स" : "My appointments"}
                      </Link>
                    )}
                    <Link
                      href="/account"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <User className="h-3.5 w-3.5 text-teal-700" />
                      {lang === "hi" ? "अकाउंट" : "Account"}
                    </Link>
                    {authUser.role === "hospital_staff" && (
                      <Link
                        href="/portal"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Building2 className="h-3.5 w-3.5 text-teal-700" />
                        {lang === "hi" ? "अस्पताल पोर्टल" : "Hospital portal"}
                      </Link>
                    )}
                    {authUser.role === "admin" && (
                      <Link
                        href="/admin"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <UserCheck className="h-3.5 w-3.5 text-teal-700" />
                        {lang === "hi" ? "एडमिन" : "Admin"}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-slate-100 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {lang === "hi" ? "साइन आउट" : "Sign out"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4. "⋮" More Menu */}
            <div ref={moreMenuRef} className="relative">
              <button
                ref={moreButtonRef}
                type="button"
                onClick={() => {
                  setMoreOpen((v) => !v);
                  setLangOpen(false);
                  setAvatarOpen(false);
                }}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-label={lang === "hi" ? "अन्य विकल्प" : "More navigation menu"}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-white/20 bg-white/10 px-2 py-1.5 text-white transition hover:bg-white/20"
              >
                <MoreVertical className="h-4 w-4" />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  onKeyDown={handleMoreKeyDown}
                  className="absolute right-0 mt-2 max-h-[80vh] w-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-2xl z-50"
                >
                  {filteredMoreGroups.map((group) => (
                    <div
                      key={group.id}
                      className="border-b border-slate-100 py-1.5 last:border-b-0"
                    >
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {lang === "hi" ? group.titleHi : group.titleEn}
                      </div>
                      <div className="space-y-0.5">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active = pathname.startsWith(item.href);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              role="menuitem"
                              className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
                                active
                                  ? "bg-teal-50 text-teal-800"
                                  : "text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              <Icon className="h-4 w-4 shrink-0 text-teal-700" />
                              <span>{lang === "hi" ? item.labelHi : item.labelEn}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {canInstall && !isInstalled && (
                    <div className="mt-1 border-t border-slate-100 pt-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMoreOpen(false);
                          void triggerInstall();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl bg-teal-50 px-2.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
                      >
                        <Download className="h-4 w-4 shrink-0" />
                        <span>{lang === "hi" ? "ऐप इंस्टॉल करें" : "Install app"}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Fallback Install Guidance Bar */}
        {installHintOpen && (
          <div className="border-t border-teal-200 bg-teal-50 px-4 py-2 text-xs text-teal-950">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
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

      {/* Slim Honest Info Strip (auto-scrolling on desktop, single rotating fact on mobile) */}
      <div
        role="region"
        aria-label={lang === "hi" ? "प्लेटफ़ॉर्म जानकारी पट्टी" : "Platform facts"}
        className="sehat-info-strip border-b border-teal-100 bg-teal-50/90 text-xs text-teal-950"
      >
        <div className="mx-auto flex h-9 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          {/* Desktop smooth continuous marquee */}
          <div className="hidden min-w-0 flex-1 overflow-hidden md:block">
            <div
              className="sehat-info-track items-center gap-8"
              data-paused={stripPaused ? "true" : "false"}
            >
              {[...infoFacts, ...infoFacts].map((fact, idx) => {
                const Icon = fact.icon;
                return (
                  <span
                    key={`${fact.id}-${idx}`}
                    className="inline-flex shrink-0 items-center gap-1.5 font-medium text-teal-900"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                    <span>{lang === "hi" ? fact.hi : fact.en}</span>
                    <span aria-hidden="true" className="ml-4 text-teal-300">
                      ·
                    </span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Mobile single rotating fact */}
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden md:hidden">
            <MobileFactIcon className="h-3.5 w-3.5 shrink-0 text-teal-700" />
            <span className="truncate font-medium text-teal-900">
              {lang === "hi"
                ? infoFacts[mobileFactIdx]?.hi
                : infoFacts[mobileFactIdx]?.en}
            </span>
          </div>

          {/* Pause / Play button */}
          <button
            type="button"
            onClick={() => setStripPaused((p) => !p)}
            aria-label={
              stripPaused
                ? lang === "hi"
                  ? "जानकारी पट्टी चलाएं"
                  : "Resume info strip"
                : lang === "hi"
                ? "जानकारी पट्टी रोकें"
                : "Pause info strip"
            }
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-teal-200 bg-white text-teal-800 hover:bg-teal-100"
          >
            {stripPaused ? (
              <Play className="h-3 w-3" />
            ) : (
              <Pause className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      {/* Sign In Modal (Focus-trapped, Esc closes, Patient | Hospital | Admin tabs) */}
      {signInOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signin-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSignInOpen(false);
              signInTriggerRef.current?.focus();
            }
          }}
        >
          <div
            ref={signInModalRef}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="signin-modal-title" className="text-lg font-extrabold text-slate-900">
                {lang === "hi" ? "SehatSaarthi साइन इन" : "Sign in to SehatSaarthi"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSignInOpen(false);
                  signInTriggerRef.current?.focus();
                }}
                aria-label="Close sign in dialog"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Role Tabs */}
            <div
              role="tablist"
              className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold"
            >
              {[
                { key: "patient" as const, en: "Patient", hi: "मरीज़" },
                { key: "hospital" as const, en: "Hospital", hi: "अस्पताल" },
                { key: "admin" as const, en: "Admin", hi: "एडमिन" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={signInTab === tab.key}
                  onClick={() => setSignInTab(tab.key)}
                  className={`rounded-lg py-2 transition ${
                    signInTab === tab.key
                      ? "bg-white text-teal-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {lang === "hi" ? tab.hi : tab.en}
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="mt-4 space-y-4 text-xs text-slate-700">
              {signInTab === "patient" && (
                <div className="space-y-3">
                  <p>
                    {lang === "hi"
                      ? "अन्य डिवाइसों पर अपने हेल्थ प्लान और रिपोर्ट सुरक्षित रखने के लिए लॉगिन करें। मुख्य सुविधाएं बिना लॉगिन के भी उपलब्ध हैं।"
                      : "Sign in to sync saved data across devices. Core tools work seamlessly without signing in."}
                  </p>
                  <div className="flex flex-col gap-2">
                    <Link
                      href={`/login?next=${encodeURIComponent(pathname || "/account")}`}
                      className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-800"
                    >
                      {lang === "hi" ? "मरीज़ लॉगिन पर जाएं" : "Continue to Patient Sign In"}
                    </Link>
                    <Link
                      href="/signup"
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {lang === "hi" ? "नया खाता बनाएं" : "Create a Patient Account"}
                    </Link>
                  </div>
                </div>
              )}

              {signInTab === "hospital" && (
                <div className="space-y-3">
                  <p>
                    {lang === "hi"
                      ? "सत्यापित अस्पताल कर्मचारी अपनी बेड उपलब्धता, आपातकालीन इनबॉक्स और दरें अपडेट कर सकते हैं।"
                      : "Verified hospital staff can manage ER bed updates, emergency alerts, and facility prices."}
                  </p>
                  <div className="flex flex-col gap-2">
                    <Link
                      href="/login?next=/portal"
                      className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-800"
                    >
                      {lang === "hi" ? "अस्पताल पोर्टल साइन इन" : "Sign in to Hospital Portal"}
                    </Link>
                    <Link
                      href="/hospital/register"
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {lang === "hi" ? "अपने अस्पताल का दावा करें" : "Claim your hospital listing"}
                    </Link>
                  </div>
                </div>
              )}

              {signInTab === "admin" && (
                <div className="space-y-3">
                  <p>
                    {lang === "hi"
                      ? "डेटा ट्रस्ट ऑडिट, अस्पताल दावे और गुणवत्ता स्कोर समीक्षा के लिए व्यवस्थापक लॉगिन।"
                      : "Administrator access for claim verification, data quality reports, and audit logs."}
                  </p>
                  <Link
                    href="/login?next=/admin"
                    className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 font-semibold text-white hover:bg-slate-800"
                  >
                    {lang === "hi" ? "एडमिन साइन इन" : "Sign in to Admin Console"}
                  </Link>
                </div>
              )}

              <div className="border-t border-slate-100 pt-3 text-center">
                <button
                  type="button"
                  onClick={() => setSignInOpen(false)}
                  className="text-xs font-semibold text-teal-800 hover:underline"
                >
                  {lang === "hi"
                    ? "अतिथि के रूप में जारी रखें (बिना लॉगिन)"
                    : "Continue as guest"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area (extra bottom padding on mobile for 5-tab bar) */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-6 md:py-8 md:pb-12">
        {children}
      </main>

      {/* Footer (matching AA-contrast links, EN/Hindi labels) */}
      <footer className="border-t border-slate-200 bg-white pb-24 md:pb-0">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-slate-700 sm:px-6 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 font-medium">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
              <Activity className="h-4 w-4 text-[#0F766E]" />
              {t.brandName}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                dataMode === "live"
                  ? "bg-emerald-50 text-emerald-900 ring-emerald-200"
                  : "bg-amber-50 text-amber-950 ring-amber-200"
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
            <Link href="/trust" className="font-semibold text-[#0F766E] hover:underline">
              {t.trustPage.trustLinkLabel}
            </Link>
            <Link href="/health" className="font-semibold text-slate-700 hover:text-[#0F766E] hover:underline">
              {lang === "hi" ? "स्वास्थ्य कोश" : "Health Library"}
            </Link>
            <Link href="/insights" className="font-semibold text-slate-700 hover:text-[#0F766E] hover:underline">
              {lang === "hi" ? "शहर अंतर्दृष्टि" : "City Insights"}
            </Link>
            <Link href="/demo" className="font-semibold text-[#0F766E] hover:underline">
              {lang === "hi" ? "गाइडेड डेमो" : "Demo mode"}
            </Link>
            <Link href="/emergency" className="font-semibold text-red-700 hover:underline">
              {lang === "hi" ? "आपातकाल" : "Emergency"}
            </Link>
            <Link href="/account" className="font-semibold text-slate-700 hover:text-[#0F766E] hover:underline">
              {lang === "hi" ? "अकाउंट" : "Account"}
            </Link>
            <Link href="/hospital/register" className="font-semibold text-slate-700 hover:text-[#0F766E] hover:underline">
              {lang === "hi" ? "अस्पताल पोर्टल" : "Hospital Portal"}
            </Link>
            <Link href="/admin" className="font-semibold text-slate-700 hover:text-[#0F766E] hover:underline">
              {lang === "hi" ? "एडमिन" : "Admin"}
            </Link>
          </div>
          <p className="text-slate-600">{t.footerNote}</p>
        </div>
      </footer>

      {/* Mobile 5-Tab Bottom Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5 px-1 py-1.5">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[10px] font-medium transition-colors ${
                  isActive
                    ? "bg-teal-50 text-[#0F766E] font-bold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="max-w-full truncate">
                  {lang === "hi" ? item.hi : item.en}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
