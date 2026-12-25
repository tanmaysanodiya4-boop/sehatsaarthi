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
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  Crown,
  Database,
  Download,
  FileHeart,
  GitCompare,
  Globe,
  HeartPulse,
  IndianRupee,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  PhoneCall,
  PlayCircle,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingUp,
  User,
  UserCheck,
  UserRound,
  WifiOff,
  Wrench,
  X,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { DataSources, useProvenance } from "@/components/DataSources";
import { infoStripFacts } from "@/lib/provenance";
import { usePwa } from "@/components/PwaRegister";
import { LanguageCapsule } from "@/components/LanguageCapsule";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { SmoothMotion } from "@/components/SmoothMotion";
import { ChatWidget } from "@/components/ChatWidget";
import { ProBadge } from "@/components/PremiumMember";
import { clearPremium, refreshPremium, usePremium } from "@/lib/usePremium";
import { SignInPanel } from "@/components/auth/SignInPanel";

/**
 * Available routes registry so menus never produce broken 404 links.
 */
const EXISTING_ROUTES = new Set<string>([
  "/",
  "/assistant",
  "/emergency",
  "/find-care",
  "/compare",
  "/cost",
  "/scan",
  "/health",
  "/tools",
  "/insights",
  "/appointments",
  "/trust",
  "/demo",
  "/partners",
  "/premium",
  "/account",
  "/login",
  "/signup",
  "/reset-password",
  "/hospital/register",
  "/hospital/login",
  "/hospital/demo",
  "/portal",
  "/admin",
]);

interface AuthMeUser {
  id: string;
  email: string;
  role: "patient" | "hospital_staff" | "admin";
  fullName: string | null;
  facilityId: string | null;
}

interface TopNavSubItem {
  href: string;
  titleEn: string;
  titleHi: string;
  descEn: string;
  descHi: string;
  badgeEn?: string;
  badgeHi?: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface TopNavGroup {
  id: string;
  labelEn: string;
  labelHi: string;
  primaryHref: string;
  ctaEn: string;
  ctaHi: string;
  summaryEn: string;
  summaryHi: string;
  matchPrefixes: string[];
  items: TopNavSubItem[];
}

/**
 * Max 5 compact desktop dropdown tabs grouping related features cleanly.
 */
const TOP_NAV_GROUPS: TopNavGroup[] = [
  {
    id: "health-check",
    labelEn: "Health Check",
    labelHi: "हेल्थ चेक",
    primaryHref: "/assistant",
    ctaEn: "Open Health Check",
    ctaHi: "हेल्थ चेक खोलें",
    summaryEn: "AI-guided symptom navigation & everyday tools",
    summaryHi: "लक्षण नेविगेशन और स्वास्थ्य टूल",
    matchPrefixes: ["/assistant", "/tools"],
    items: [
      {
        href: "/assistant",
        titleEn: "Symptom Navigation",
        titleHi: "लक्षण नेविगेशन",
        descEn: "Interactive EN, Hindi & Hinglish guidance to the right specialist",
        descHi: "सही विशेषज्ञ और अगले कदम के लिए स्मार्ट मार्गदर्शन",
        badgeEn: "Popular",
        badgeHi: "लोकप्रिय",
        icon: Stethoscope,
      },
      {
        href: "/tools",
        titleEn: "All Health Tools",
        titleHi: "सभी स्वास्थ्य टूल",
        descEn: "Explore every private calculator, scanner & tracker in one hub",
        descHi: "सभी कैलकुलेटर, स्कैनर और ट्रैकर एक ही स्थान पर",
        badgeEn: "Hub",
        badgeHi: "हब",
        icon: Wrench,
      },
    ],
  },
  {
    id: "asli-kharcha",
    labelEn: "Asli Kharcha",
    labelHi: "असली खर्च",
    primaryHref: "/cost?view=real",
    ctaEn: "Open Cost Engine",
    ctaHi: "खर्च इंजन खोलें",
    summaryEn: "Real out-of-pocket expenses, sticker price & city trends",
    summaryHi: "वास्तविक खर्च, अनुमानित बिल और शहर तुलना",
    matchPrefixes: ["/cost"],
    items: [
      {
        href: "/cost?view=real",
        titleEn: "Real Cost Calculator",
        titleHi: "असली जेब खर्च",
        descEn: "Sticker bill minus PM-JAY & generics, plus travel and stay",
        descHi: "आयुष्मान, जन औषधि, यात्रा व ठहरने सहित वास्तविक खर्च",
        badgeEn: "Signature",
        badgeHi: "प्रमुख",
        icon: Sparkles,
      },
      {
        href: "/cost?view=sticker",
        titleEn: "ML Sticker Estimator",
        titleHi: "बिल अनुमानक",
        descEn: "Itemized hospital estimate across ward types with confidence band",
        descHi: "वार्ड श्रेणी के अनुसार दवा, जांच व प्रक्रिया का विवरण",
        badgeEn: "Model",
        badgeHi: "मॉडल",
        icon: IndianRupee,
      },
      {
        href: "/cost?view=cities",
        titleEn: "Across Cities Trends",
        titleHi: "शहरों में खर्च तुलना",
        descEn: "Multi-city trendlines & min/expected/max price ranges",
        descHi: "कई शहरों के खर्च ट्रेंड और कीमत सीमा की तुलना",
        badgeEn: "Charts",
        badgeHi: "चार्ट",
        icon: TrendingUp,
      },
    ],
  },
  {
    id: "hospitals",
    labelEn: "Hospitals",
    labelHi: "अस्पताल",
    primaryHref: "/find-care?tab=hospitals",
    ctaEn: "Open Find Care",
    ctaHi: "अस्पताल खोजें",
    summaryEn: "Hospitals, specialists, interactive map & side-by-side compare",
    summaryHi: "नज़दीकी अस्पताल, डॉक्टर, मानचित्र और तुलना",
    matchPrefixes: ["/find-care", "/compare"],
    items: [
      {
        href: "/find-care?tab=hospitals",
        titleEn: "Hospital Discovery",
        titleHi: "अस्पताल खोज",
        descEn: "Filter clinics, district & private hospitals by specialty and cost",
        descHi: "विशेषज्ञता, दूरी और खर्च के अनुसार अस्पताल फ़िल्टर करें",
        badgeEn: "Live",
        badgeHi: "लाइव",
        icon: Building2,
      },
      {
        href: "/find-care?tab=doctors",
        titleEn: "Doctor Directory",
        titleHi: "डॉक्टर निर्देशिका",
        descEn: "Browse OPD doctors by specialty, language & consultation fee",
        descHi: "ओपीडी समय, भाषा और शुल्क के आधार पर डॉक्टर देखें",
        badgeEn: "OPD",
        badgeHi: "ओपीडी",
        icon: UserRound,
      },
      {
        href: "/compare",
        titleEn: "Compare Hospitals",
        titleHi: "अस्पताल तुलना",
        descEn: "Side-by-side quality score, real cost & trade-off breakdown",
        descHi: "गुणवत्ता स्कोर और असली खर्च के साथ सीधी तुलना",
        badgeEn: "Score",
        badgeHi: "स्कोर",
        icon: GitCompare,
      },
      {
        href: "/find-care?tab=map",
        titleEn: "Interactive Care Map",
        titleHi: "मानचित्र दृश्य",
        descEn: "Explore nearby care facilities and distances visually",
        descHi: "नज़दीकी अस्पतालों और दूरी को मानचित्र पर देखें",
        icon: MapIcon,
      },
    ],
  },
  {
    id: "health-library",
    labelEn: "Health Library",
    labelHi: "स्वास्थ्य कोश",
    primaryHref: "/health",
    ctaEn: "Browse Library",
    ctaHi: "कोश खोलें",
    summaryEn: "Plain-language A–Z guides & visit planning",
    summaryHi: "सरल रोग जानकारी और विज़िट प्लानर",
    matchPrefixes: ["/health", "/appointments"],
    items: [
      {
        href: "/health",
        titleEn: "A–Z Health Book",
        titleHi: "A–Z हेल्थ बुक",
        descEn: "Clear symptoms, red-flag warnings & care paths in EN & Hindi",
        descHi: "सरल हिंदी/अंग्रेज़ी में लक्षण, जांच और डॉक्टर मार्गदर्शन",
        badgeEn: "A–Z",
        badgeHi: "A–Z",
        icon: BookOpen,
      },
      {
        href: "/appointments",
        titleEn: "Appointments & Plan",
        titleHi: "अपॉइंटमेंट और प्लान",
        descEn: "Save visit dates, budgets & calendar reminders on your device",
        descHi: "विज़िट तारीख, बजट और रिमाइंडर अपने डिवाइस पर सहेजें",
        icon: Calendar,
      },
    ],
  },
  {
    id: "report-analyzer",
    labelEn: "Report Analyzer",
    labelHi: "रिपोर्ट स्कैन",
    primaryHref: "/scan?mode=report",
    ctaEn: "Open Scanner",
    ctaHi: "स्कैनर खोलें",
    summaryEn: "Private in-browser OCR for lab reports & hospital bills",
    summaryHi: "ब्राउज़र में निजी लैब रिपोर्ट और बिल जांच",
    matchPrefixes: ["/scan"],
    items: [
      {
        href: "/scan?mode=report",
        titleEn: "Medical Report Summarizer",
        titleHi: "मेडिकल रिपोर्ट सारांश",
        descEn: "Read lab results locally with plain-language out-of-range flags",
        descHi: "लैब रिपोर्ट को डिवाइस पर पढ़ें और मुख्य बिंदु समझें",
        badgeEn: "Private",
        badgeHi: "निजी",
        icon: FileHeart,
      },
      {
        href: "/scan?mode=bill",
        titleEn: "Hospital Bill Checker",
        titleHi: "अस्पताल बिल जांच",
        descEn: "Flag inflated charges, duplicates & unitemized lump sums",
        descHi: "अधिक शुल्क, दोहरी एंट्री और अस्पष्ट बिल आइटम पकड़ें",
        badgeEn: "OCR",
        badgeHi: "OCR",
        icon: ReceiptText,
      },
    ],
  },
];

interface DashboardSection {
  id: string;
  titleEn: string;
  titleHi: string;
  items: Array<{
    href: string;
    labelEn: string;
    labelHi: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }>;
}

const DASHBOARD_SECTIONS: DashboardSection[] = [
  {
    id: "navigate",
    titleEn: "Care & Cost",
    titleHi: "देखभाल और खर्च",
    items: [
      { href: "/assistant", labelEn: "AI Health Check", labelHi: "AI स्वास्थ्य जांच", icon: Stethoscope },
      { href: "/cost?view=real", labelEn: "Asli Kharcha Calculator", labelHi: "असली खर्च कैलकुलेटर", icon: Sparkles },
      { href: "/find-care?tab=hospitals", labelEn: "Find Hospitals", labelHi: "अस्पताल खोजें", icon: Building2 },
      { href: "/find-care?tab=doctors", labelEn: "Find Doctors", labelHi: "डॉक्टर खोजें", icon: UserRound },
      { href: "/compare", labelEn: "Compare Hospitals", labelHi: "अस्पताल तुलना", icon: GitCompare },
    ],
  },
  {
    id: "library-scan",
    titleEn: "Book & Scan",
    titleHi: "पुस्तिका और स्कैन",
    items: [
      { href: "/health", labelEn: "Health Book (A–Z)", labelHi: "हेल्थ बुक (A–Z)", icon: BookOpen },
      { href: "/scan?mode=report", labelEn: "Report Analyzer", labelHi: "रिपोर्ट एनालाइज़र", icon: FileHeart },
      { href: "/scan?mode=bill", labelEn: "Hospital Bill Check", labelHi: "बिल जांच", icon: ReceiptText },
      { href: "/appointments", labelEn: "My Appointments", labelHi: "मेरे अपॉइंटमेंट्स", icon: Calendar },
      { href: "/tools", labelEn: "All Health Tools", labelHi: "सभी स्वास्थ्य टूल", icon: Wrench },
    ],
  },
  {
    id: "insights-about",
    titleEn: "Explore & Trust",
    titleHi: "अंतर्दृष्टि और भरोसा",
    items: [
      { href: "/insights", labelEn: "City Insights", labelHi: "शहर अंतर्दृष्टि", icon: BarChart3 },
      { href: "/demo", labelEn: "Interactive 5-Step Demo", labelHi: "इंटरैक्टिव डेमो", icon: PlayCircle },
      { href: "/premium", labelEn: "SehatSaarthi Premium", labelHi: "सेहतसारथी प्रीमियम", icon: Crown },
      { href: "/trust", labelEn: "Model Card & Privacy", labelHi: "मॉडल कार्ड व गोपनीयता", icon: ShieldCheck },
      { href: "/partners", labelEn: "For Hospitals", labelHi: "अस्पताल साझेदारी", icon: HeartPulse },
    ],
  },
];

/**
 * Custom Dashboard icon matching user reference (top-left rounded square,
 * two short lines top-right, full bottom line).
 */
function DashboardSidebarIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="4" width="8" height="8" rx="2.2" />
      <path d="M14.5 6H21" />
      <path d="M14.5 10H21" />
      <path d="M3 17H21" />
    </svg>
  );
}

/**
 * Modern interactive AppShell:
 * - Compact dark-emerald top bar with 5 interactive dropdown tabs (desktop)
 * - Right controls: Emergency pill | Premium Pro badge | 3D Capsule | Sign in | Left Dashboard Drawer trigger
 * - Clean mobile top pill bar (Health Book & Cost Estimation only; everything else inside Left Dashboard Drawer)
 * - Smooth CSS-animated info ticker (no clunky pause button; pauses smoothly on hover)
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, t } = useLang();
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
  const [openTabId, setOpenTabId] = useState<string | null>(null);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [authToast, setAuthToast] = useState<string | null>(null);


  const navBarRef = useRef<HTMLElement | null>(null);
  const avatarMenuRef = useRef<HTMLDivElement | null>(null);
  const signInModalRef = useRef<HTMLDivElement | null>(null);
  const signInTriggerRef = useRef<HTMLButtonElement | null>(null);
  const dashboardCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  // undefined until the first answer, then the signed-in user or null
  const planOf = useRef<string | null | undefined>(undefined);
  const { isPremium } = usePremium();

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as {
        authenticated: boolean;
        user: AuthMeUser | null;
      };
      const user = body.authenticated ? body.user : null;
      setAuthUser(user);
      const id = user?.id ?? null;
      if (id !== planOf.current) {
        planOf.current = id;
        if (id) refreshPremium();
        else clearPremium();
      }
    } catch {
      // Guest fallback
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [pathname, refreshAuth]);

  const provenance = useProvenance();
  const infoFacts = useMemo(() => {
    const [mapped, refs, modeled] = infoStripFacts(provenance);
    return [
      { ...mapped, icon: Building2 },
      { ...refs, icon: IndianRupee },
      { ...modeled, icon: Database },
      {
        id: "langs",
        icon: Globe,
        en: "English & हिन्दी",
        hi: "अंग्रेज़ी और हिन्दी",
      },
      {
        id: "device",
        icon: Lock,
        en: "Health data stays on your device",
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
        en: "Core navigation free for patients",
        hi: "मरीज़ों के लिए मुख्य नेविगेशन निःशुल्क",
      },
    ];
  }, [provenance]);

  // Close overlays on navigation
  useEffect(() => {
    setOpenTabId(null);
    setDashboardOpen(false);
    setAvatarOpen(false);
    setSignInOpen(false);
  }, [pathname]);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (openTabId && navBarRef.current && !navBarRef.current.contains(target)) {
        setOpenTabId(null);
      }
      if (avatarOpen && avatarMenuRef.current && !avatarMenuRef.current.contains(target)) {
        setAvatarOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [openTabId, avatarOpen]);

  // Keyboard Escape handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenTabId(null);
        setAvatarOpen(false);
        setDashboardOpen(false);
        if (signInOpen) {
          setSignInOpen(false);
          signInTriggerRef.current?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [signInOpen]);

  // Focus first control when Left Dashboard opens
  useEffect(() => {
    if (dashboardOpen) {
      dashboardCloseBtnRef.current?.focus();
    }
  }, [dashboardOpen]);

  // Focus trap inside Sign-in modal
  useEffect(() => {
    if (!signInOpen || !signInModalRef.current) return;
    const modal = signInModalRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const focusables = modal.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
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
    return () => {
      modal.removeEventListener("keydown", trap);
      document.body.style.overflow = prevOverflow;
    };
  }, [signInOpen]);

  // Hide the "Signed in" toast after a moment
  useEffect(() => {
    if (!authToast) return;
    const id = window.setTimeout(() => setAuthToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [authToast]);

  const closeSignIn = useCallback(() => {
    setSignInOpen(false);
    signInTriggerRef.current?.focus();
  }, []);

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors
    }
    setAuthUser(null);
    planOf.current = null;
    clearPremium();
    setAvatarOpen(false);
    setDashboardOpen(false);
    // Leaving a signed-in-only page? Go home; otherwise stay where you are.
    if (pathname && /^\/(account|portal|admin)(\/|$)/.test(pathname)) {
      window.location.assign("/");
      return;
    }
    setAuthToast(lang === "hi" ? "साइन आउट हो गया" : "Signed out");
    router.refresh();
  };

  const userInitial =
    (authUser?.fullName?.trim()?.[0] || authUser?.email?.[0] || "U").toUpperCase();

  // Hospitals and admins are not customers here: they never see patient plans, admins never see any plan.
  const isTeam = authUser?.role === "hospital_staff" || authUser?.role === "admin";
  const isPro = isPremium && Boolean(authUser);
  const teamHome = authUser?.role === "admin" ? "/admin" : "/portal";

  const workspace = pathname?.match(/^\/(portal|admin|hospital)(\/|$)/)?.[1];
  if (workspace) {
    return (
      <div className="flex min-h-screen flex-col overflow-x-clip bg-cream text-slate-900">
        <WorkspaceHeader
          area={workspace === "admin" || authUser?.role === "admin" ? "admin" : "hospital"}
          hi={lang === "hi"}
          brand={t.brandName}
          signedIn={Boolean(authUser)}
          hasDashboard={isTeam}
          onSignOut={handleSignOut}
        />
        <main className="mx-auto min-h-[100svh] w-full max-w-shell flex-1 px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          <SmoothMotion />
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-cream text-slate-900">
      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-amber-300/60 bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-950"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span>
              {lang === "hi"
                ? "ऑफ़लाइन मोड — कैश किए गए टूल और स्वास्थ्य कोश उपलब्ध हैं।"
                : "Offline mode — cached Cost Estimator, Hospitals & Health Book stay available."}
            </span>
          </span>
        </div>
      )}

      {/* Sleek Dark-Emerald Header */}
      <header className="sticky top-0 z-40 border-b border-brand-500/20 bg-night text-white shadow-sm md:bg-night/95 md:backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-shell items-center justify-between gap-1.5 px-2.5 sm:gap-2 sm:px-6 lg:px-8">
          {/* Left: Brand + Max 5 Compact Dropdown Tabs (Desktop) */}
          <div className="flex min-w-0 items-center gap-3 xl:gap-5">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 text-white focus-visible:outline-brand-300"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-sm ring-1 ring-white/25 sm:h-9 sm:w-9">
                <HeartPulse className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="truncate text-sm font-extrabold tracking-tight max-[359px]:hidden sm:text-base">
                {t.brandName}
              </span>
            </Link>

            <nav
              ref={navBarRef}
              aria-label="Primary Navigation"
              className="hidden xl:flex items-center gap-0.5 2xl:gap-1"
            >
              {TOP_NAV_GROUPS.map((group) => {
                const isOpen = openTabId === group.id;
                const isRouteActive = group.matchPrefixes.some((p) =>
                  pathname.startsWith(p)
                );
                return (
                  <div key={group.id} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenTabId((prev) =>
                          prev === group.id ? null : group.id
                        );
                        setAvatarOpen(false);
                      }}
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all whitespace-nowrap 2xl:px-2.5 ${
                        isOpen || isRouteActive
                          ? "bg-brand-500/20 text-brand-200 ring-1 ring-brand-400/35"
                          : "text-brand-50/85 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <span>{lang === "hi" ? group.labelHi : group.labelEn}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-brand-300" : "opacity-70"
                        }`}
                      />
                    </button>

                    {/* Glassmorphic Grouped Popover Matching Visual Prototype */}
                    {isOpen && (
                      <div
                        role="menu"
                        aria-label={lang === "hi" ? group.labelHi : group.labelEn}
                        className="absolute left-0 top-full z-50 mt-2.5 w-[356px] rounded-2xl border border-brand-500/25 bg-night-soft/95 p-3 text-white shadow-2xl backdrop-blur-xl"
                      >
                        <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                              <span>
                                {lang === "hi" ? group.labelHi : group.labelEn}
                              </span>
                              <span className="text-2xs font-medium text-brand-300/80">
                                · {group.items.length}{" "}
                                {lang === "hi" ? "सुविधाएं" : "tools"}
                              </span>
                            </div>
                            <p className="truncate text-2xs text-brand-100/65">
                              {lang === "hi" ? group.summaryHi : group.summaryEn}
                            </p>
                          </div>
                          <Link
                            href={group.primaryHref}
                            onClick={() => setOpenTabId(null)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-brand-400/30 bg-brand-500/15 px-2.5 py-1 text-2xs font-bold text-brand-200 transition hover:bg-brand-500/30"
                          >
                            <span>{lang === "hi" ? group.ctaHi : group.ctaEn}</span>
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>

                        <div className="space-y-1.5">
                          {group.items
                            .filter((item) =>
                              EXISTING_ROUTES.has(item.href.split("?")[0])
                            )
                            .map((item) => {
                              const Icon = item.icon;
                              return (
                                <Link
                                  key={item.href}
                                  href={item.href}
                                  role="menuitem"
                                  onClick={() => setOpenTabId(null)}
                                  className="group flex items-center gap-3 rounded-xl border border-transparent bg-white/[0.03] p-2.5 transition hover:border-brand-400/25 hover:bg-brand-500/15"
                                >
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand-400/20 bg-brand-500/15 text-brand-300">
                                    <Icon className="h-4 w-4" />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1.5">
                                      <span className="truncate text-xs font-bold text-white group-hover:text-brand-200">
                                        {lang === "hi"
                                          ? item.titleHi
                                          : item.titleEn}
                                      </span>
                                      {item.badgeEn && (
                                        <span className="shrink-0 rounded-full bg-brand-400/15 px-1.5 py-0.5 text-2xs font-semibold text-brand-200 ring-1 ring-brand-400/25">
                                          {lang === "hi"
                                            ? item.badgeHi
                                            : item.badgeEn}
                                        </span>
                                      )}
                                    </span>
                                    <span className="mt-0.5 block line-clamp-2 text-2xs leading-snug text-brand-100/70">
                                      {lang === "hi"
                                        ? item.descHi
                                        : item.descEn}
                                    </span>
                                  </span>
                                  <ChevronRight className="h-4 w-4 shrink-0 text-brand-300/60 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-200" />
                                </Link>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          {/* Right Side: Emergency | Premium | 3D Capsule | Sign in | Dashboard */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* 1. Red Emergency Pill */}
            <Link
              href="/emergency"
              aria-label={lang === "hi" ? "आपातकाल" : "Emergency"}
              className="inline-flex h-9 w-9 items-center justify-center gap-1 rounded-full bg-red-600 text-2xs font-bold text-white shadow-sm transition hover:bg-red-500 sm:h-auto sm:min-h-[36px] sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
            >
              <PhoneCall className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">{lang === "hi" ? "आपातकाल" : "Emergency"}</span>
            </Link>

            {/* 2. Members see PRO, other patients see Premium; hospitals and admins see their own dashboard */}
            {isPremium && (
              <Link
                href="/premium"
                aria-label={lang === "hi" ? "आपका Premium खाता" : "Your Premium account"}
                className={`h-9 items-center gap-1 rounded-full bg-amber-400 px-2.5 text-xs font-extrabold text-black shadow-sm transition hover:bg-amber-300 sm:px-3 ${isTeam ? "hidden md:inline-flex" : "inline-flex"}`}
              >
                <Crown className="h-4 w-4 shrink-0 max-[399px]:hidden" aria-hidden /> PRO
              </Link>
            )}
            {isTeam ? (
              <Link
                href={teamHome}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/20"
              >
                {isPremium && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300 md:hidden" aria-hidden />}
                <Building2 className={`h-3.5 w-3.5 shrink-0 ${isPremium ? "hidden md:block" : ""}`} aria-hidden />
                <span className="max-[399px]:sr-only">{authUser?.role === "admin" ? (lang === "hi" ? "एडमिन" : "Admin") : lang === "hi" ? "डैशबोर्ड" : "Dashboard"}</span>
              </Link>
            ) : !isPremium && (
            <Link
              href="/premium"
              aria-label={lang === "hi" ? "सेहतसारथी प्रीमियम" : "SehatSaarthi Premium"}
              className={`inline-flex h-9 items-center gap-1 rounded-full border px-2 text-2xs font-bold shadow-xs transition sm:h-auto sm:min-h-[36px] sm:px-3 sm:py-1.5 sm:text-xs ${
                pathname.startsWith("/premium")
                  ? "border-amber-300 bg-amber-400 text-slate-950"
                  : "border-amber-300/35 bg-gradient-to-r from-amber-400/20 via-yellow-400/15 to-amber-500/20 text-amber-200 hover:border-amber-300/60 hover:bg-amber-400/25"
              }`}
            >
              <Crown
                className={`h-3.5 w-3.5 shrink-0 max-[399px]:hidden ${
                  pathname.startsWith("/premium") ? "text-slate-950" : "text-amber-300"
                }`}
              />
              <span className="hidden md:inline xl:hidden 2xl:inline">
                {lang === "hi" ? "Premium लें" : "Get Premium"}
              </span>
              <span className="md:hidden xl:inline 2xl:hidden">{lang === "hi" ? "Pro लें" : "Get Pro"}</span>
            </Link>
            )}

            {/* 3. Tactile 3D Capsule Language Toggle */}
            <LanguageCapsule
              onBeforeOpenPopover={() => {
                setOpenTabId(null);
                setAvatarOpen(false);
              }}
            />

            {/* 4. Sign in / Avatar Menu (compact on mobile via Dashboard) */}
            {!authUser ? (
              <button
                ref={signInTriggerRef}
                type="button"
                onClick={() => {
                  setSignInOpen(true);
                  setOpenTabId(null);
                }}
                aria-label={lang === "hi" ? "साइन इन" : "Sign in"}
                className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <LogIn className="h-3.5 w-3.5 text-brand-200" />
                <span>{lang === "hi" ? "साइन इन" : "Sign in"}</span>
              </button>
            ) : (
              <div ref={avatarMenuRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => {
                    setAvatarOpen((v) => !v);
                    setOpenTabId(null);
                  }}
                  aria-expanded={avatarOpen}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full border bg-brand-600 text-xs font-extrabold text-white hover:bg-brand-500 ${isPro ? "border-amber-300 ring-2 ring-amber-400" : "border-brand-300/60"}`}
                >
                  {userInitial}
                </button>
                {avatarOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-50 mt-2 w-52 rounded-2xl border border-brand-500/25 bg-night-soft p-1.5 text-white shadow-2xl"
                  >
                    <div className="border-b border-white/10 px-3 py-2">
                      <div className="truncate text-xs font-bold text-white">
                        {authUser.fullName || authUser.email}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-2xs capitalize text-brand-200/80">
                        {authUser.role.replace("_", " ")} {isPro && <ProBadge />}
                      </div>
                    </div>
                    {isPro && (
                      <Link
                        href="/premium"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-amber-200 hover:bg-white/10"
                      >
                        <Crown className="h-3.5 w-3.5" />
                        <span>{lang === "hi" ? "मेरा Premium" : "My Premium"}</span>
                      </Link>
                    )}
                    <Link
                      href="/appointments"
                      role="menuitem"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-white/10"
                    >
                      <Calendar className="h-3.5 w-3.5 text-brand-300" />
                      <span>{lang === "hi" ? "मेरे अपॉइंटमेंट्स" : "My appointments"}</span>
                    </Link>
                    <Link
                      href="/account"
                      role="menuitem"
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-white/10"
                    >
                      <User className="h-3.5 w-3.5 text-brand-300" />
                      <span>{lang === "hi" ? "मेरा अकाउंट" : "Account"}</span>
                    </Link>
                    {authUser.role === "hospital_staff" && (
                      <Link
                        href="/portal"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-brand-200 hover:bg-white/10"
                      >
                        <Building2 className="h-3.5 w-3.5" />
                        <span>{lang === "hi" ? "अस्पताल पोर्टल" : "Hospital portal"}</span>
                      </Link>
                    )}
                    {authUser.role === "admin" && (
                      <Link
                        href="/admin"
                        role="menuitem"
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-amber-200 hover:bg-white/10"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>{lang === "hi" ? "एडमिन कंसोल" : "Admin console"}</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-white/10 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/15"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{lang === "hi" ? "साइन आउट" : "Sign out"}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 5. Dashboard Drawer Toggle (replaces 3-dots) */}
            <button
              type="button"
              onClick={() => {
                setDashboardOpen(true);
                setOpenTabId(null);
                setAvatarOpen(false);
              }}
              aria-expanded={dashboardOpen}
              aria-controls="sehat-left-dashboard"
              aria-label={lang === "hi" ? "डैशबोर्ड खोलें" : "Open Dashboard"}
              title={lang === "hi" ? "डैशबोर्ड" : "Dashboard"}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 sm:h-[40px] sm:w-[40px] bg-white/10 text-brand-100 transition hover:border-brand-300/40 hover:bg-brand-500/20 hover:text-white"
            >
              <DashboardSidebarIcon className="h-5 w-5" />
            </button>
          </div>
        </div>

      </header>

      {/* Phone sub-bar: two main tools. It scrolls away with the page, so only one bar stays on screen. */}
        <div className="border-t border-white/10 bg-night px-3 py-2.5 text-white xl:hidden">
          <div className="mx-auto grid max-w-md grid-cols-2 gap-3">
            <Link
              href="/health"
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition ${
                pathname.startsWith("/health")
                  ? "bg-brand-500 text-slate-950 shadow-xs"
                  : "border border-brand-500/25 bg-white/[0.06] text-brand-50 hover:bg-white/10"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === "hi" ? "हेल्थ बुक" : "Health Book"}</span>
            </Link>
            <Link
              href="/cost"
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition ${
                pathname.startsWith("/cost")
                  ? "bg-brand-500 text-slate-950 shadow-xs"
                  : "border border-brand-500/25 bg-white/[0.06] text-brand-50 hover:bg-white/10"
              }`}
            >
              <IndianRupee className="h-3.5 w-3.5 shrink-0" />
              <span>{lang === "hi" ? "लागत अनुमान" : "Cost Estimation"}</span>
            </Link>
          </div>
        </div>

      {/* Sleek Smooth Ticker Strip (No Pause Button; Hover pauses gently) */}
      <div
        role="region"
        aria-label={lang === "hi" ? "प्लेटफ़ॉर्म जानकारी" : "Platform highlights"}
        className="sehat-info-strip hidden border-b border-brand-500/15 bg-night-soft text-2xs text-brand-100/85 md:block"
      >
        <div className="mx-auto flex h-8 max-w-shell items-center px-3 sm:px-6 lg:px-8">
          {/* Desktop Continuous Glide with Soft Edge Fade */}
          <div className="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]">
            <div className="sehat-info-track items-center gap-7">
              {[...infoFacts, ...infoFacts].map((fact, idx) => {
                const Icon = fact.icon;
                return (
                  <span
                    key={`${fact.id}-${idx}`}
                    className="inline-flex shrink-0 items-center gap-1.5 font-medium text-brand-100/85"
                  >
                    <Icon className="h-3 w-3 shrink-0 text-brand-300" />
                    <span>{lang === "hi" ? fact.hi : fact.en}</span>
                    <span aria-hidden="true" className="ml-3 text-brand-500/50">
                      •
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Left-Side Interactive Dashboard Drawer */}
      <div
        className={`fixed inset-0 z-50 transition-opacity duration-250 ${
          dashboardOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!dashboardOpen}
      >
        <div
          className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setDashboardOpen(false)}
        />
        <aside
          id="sehat-left-dashboard"
          aria-label={lang === "hi" ? "डैशबोर्ड नेविगेशन" : "Dashboard Navigation"}
          className={`relative flex h-full w-[300px] max-w-[85vw] flex-col border-r border-brand-500/20 bg-night text-white shadow-2xl transition-transform duration-300 ease-out ${
            dashboardOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
            <Link
              href="/"
              onClick={() => setDashboardOpen(false)}
              className="flex items-center gap-2.5"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white">
                <HeartPulse className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-extrabold leading-none text-white">
                  {t.brandName}
                </div>
                <div className="mt-0.5 text-2xs font-medium text-brand-300/80">
                  {lang === "hi" ? "नेविगेशन डैशबोर्ड" : "Navigation Dashboard"}
                </div>
              </div>
            </Link>
            <button
              ref={dashboardCloseBtnRef}
              type="button"
              onClick={() => setDashboardOpen(false)}
              aria-label={lang === "hi" ? "डैशबोर्ड बंद करें" : "Close dashboard"}
              className="rounded-lg p-1.5 text-brand-200/80 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Drawer Account Card */}
          <div className="border-b border-white/10 px-4 py-3">
            {authUser ? (
              <div className="space-y-2 rounded-xl border border-brand-500/25 bg-white/[0.04] p-3">
                <div className="flex items-center gap-2.5">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-extrabold text-white ${isPro ? "ring-2 ring-amber-400" : ""}`}>
                    {userInitial}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {authUser.fullName || authUser.email}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-2xs capitalize text-brand-300/80">
                      {authUser.role.replace("_", " ")} {isPro && <ProBadge />}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Link
                    href="/account"
                    onClick={() => setDashboardOpen(false)}
                    className="rounded-lg bg-white/10 px-2.5 py-1 text-2xs font-semibold hover:bg-white/20"
                  >
                    {lang === "hi" ? "अकाउंट" : "Account"}
                  </Link>
                  {authUser.role === "hospital_staff" && (
                    <Link
                      href="/portal"
                      onClick={() => setDashboardOpen(false)}
                      className="rounded-lg bg-brand-500/20 px-2.5 py-1 text-2xs font-semibold text-brand-200"
                    >
                      {lang === "hi" ? "पोर्टल" : "Portal"}
                    </Link>
                  )}
                  {authUser.role === "admin" && (
                    <Link
                      href="/admin"
                      onClick={() => setDashboardOpen(false)}
                      className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-2xs font-semibold text-amber-200"
                    >
                      {lang === "hi" ? "एडमिन" : "Admin"}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="ml-auto rounded-lg px-2 py-1 text-2xs font-semibold text-red-300 hover:bg-red-500/15"
                  >
                    {lang === "hi" ? "साइन आउट" : "Sign out"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-brand-500/20 bg-white/[0.04] px-3 py-2.5">
                <div className="text-xs">
                  <div className="font-bold text-white">
                    {lang === "hi" ? "अतिथि मोड" : "Guest Mode"}
                  </div>
                  <div className="text-2xs text-brand-200/75">
                    {lang === "hi" ? "डिवाइस पर सुरक्षित" : "Saved locally"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDashboardOpen(false);
                    setSignInOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-brand-400"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{lang === "hi" ? "साइन इन" : "Sign in"}</span>
                </button>
              </div>
            )}
          </div>

          {/* Light / dark mode */}
          <div className="border-b border-white/10 px-4 py-3">
            <ThemeSwitch lang={lang} />
          </div>

          {/* Drawer Navigation Sections */}
          <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
            {DASHBOARD_SECTIONS.map((sec) => (
              <div key={sec.id}>
                <div className="px-2 pb-1.5 text-2xs font-bold uppercase tracking-wider text-brand-300/65">
                  {lang === "hi" ? sec.titleHi : sec.titleEn}
                </div>
                <div className="space-y-1">
                  {sec.items
                    .filter(
                      (item) =>
                        EXISTING_ROUTES.has(item.href.split("?")[0]) &&
                        !(isTeam && item.href === "/partners") &&
                        !(authUser?.role === "hospital_staff" && item.href === "/premium")
                    )
                    .map((item) => {
                      const Icon = item.icon;
                      const base = item.href.split("?")[0];
                      const active =
                        pathname === base || pathname.startsWith(`${base}/`);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setDashboardOpen(false)}
                          className={`flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                            active
                              ? "bg-brand-500/20 text-brand-200 ring-1 ring-brand-400/30"
                              : "text-brand-50/85 hover:bg-white/[0.07] hover:text-white"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="h-4 w-4 shrink-0 text-brand-300" />
                            <span className="truncate">
                              {isPremium && base === "/premium" ? (lang === "hi" ? "मेरा Premium" : "My Premium") : lang === "hi" ? item.labelHi : item.labelEn}
                            </span>
                            {isPremium && base === "/premium" && <ProBadge />}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" />
                        </Link>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>

          {/* Drawer Footer Actions */}
          <div className="border-t border-white/10 p-3 space-y-2">
            {(canInstall || !isInstalled) && (
              <button
                type="button"
                onClick={() => {
                  triggerInstall();
                  setDashboardOpen(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand-400/30 bg-brand-500/15 px-3 py-2 text-xs font-bold text-brand-200 hover:bg-brand-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{lang === "hi" ? "ऐप इंस्टॉल करें" : "Install App"}</span>
              </button>
            )}
            {!isTeam && <Link
              href="/hospital/login"
              onClick={() => setDashboardOpen(false)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-2xs font-semibold text-brand-200/80 hover:bg-white/5"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>
                {lang === "hi"
                  ? "अस्पताल लॉगिन"
                  : "Hospital login"}
              </span>
            </Link>}
          </div>
        </aside>
      </div>

      {/* PWA Install Guidance Modal */}
      {installHintOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInstallHintOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {lang === "hi" ? "SehatSaarthi ऐप इंस्टॉल करें" : "Install SehatSaarthi App"}
              </h3>
              <button
                type="button"
                onClick={() => setInstallHintOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {lang === "hi"
                ? "ऑफ़लाइन उपयोग के लिए अपने ब्राउज़र मेनू (⋮ या Share) में 'Add to Home Screen' / 'Install App' चुनें।"
                : "To install for offline access, open your browser menu and select 'Install App' or 'Add to Home Screen'."}
            </p>
            <button
              type="button"
              onClick={() => setInstallHintOpen(false)}
              className="w-full rounded-xl bg-brand-700 py-2 text-xs font-bold text-white"
            >
              {lang === "hi" ? "ठीक है" : "Done"}
            </button>
          </div>
        </div>
      )}

      {/* Sign In Modal */}
      {signInOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signin-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSignIn();
          }}
        >
          <div
            ref={signInModalRef}
            className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl sm:max-w-md sm:rounded-3xl sm:p-7"
          >
            <button
              type="button"
              onClick={closeSignIn}
              aria-label={lang === "hi" ? "बंद करें" : "Close sign in"}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
            <SignInPanel
              lang={lang === "hi" ? "hi" : "en"}
              nextUrl={pathname}
              headingId="signin-modal-title"
              autoFocus
              onGuest={closeSignIn}
              onSignedIn={(user, target) => {
                if (target !== pathname) return false;
                // Signed in from the page you were on: stay here, no reload.
                setAuthUser({
                  id: user.id,
                  email: user.email,
                  role: user.role,
                  fullName: user.fullName,
                  facilityId: user.facilityId,
                });
                window.setTimeout(() => {
                  setSignInOpen(false);
                  setAuthToast(
                    lang === "hi"
                      ? `साइन इन हो गया: ${user.fullName?.trim() || user.email}`
                      : `Signed in as ${user.fullName?.trim() || user.email}`
                  );
                  void refreshAuth();
                }, 600);
                return true;
              }}
            />
          </div>
        </div>
      )}

      {authToast && (
        <div
          role="status"
          className="fixed left-1/2 top-20 z-[60] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xl motion-safe:animate-page-in"
        >
          <span className="inline-flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-brand-300" />
            {authToast}
          </span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="mx-auto min-h-[100svh] w-full max-w-shell flex-1 px-4 py-6 sm:px-6 md:py-10 lg:px-8">
        {/* Keyed by route so each feature slides in as its own screen instead of swapping in place */}
        <SmoothMotion />
        <div key={pathname} className="motion-safe:animate-page-in">
          {children}
        </div>
      </main>

      {/* Clean Modern Footer */}
      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-shell flex-col items-start justify-between gap-5 px-4 py-8 text-sm text-slate-600 sm:px-6 md:text-xs md:flex-row md:items-center lg:px-8">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 font-medium md:gap-x-3 md:gap-y-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
              <Activity className="h-4 w-4 text-brand-700" />
              {t.brandName}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-semibold ring-1 ${
                dataMode === "live"
                  ? "bg-emerald-50 text-emerald-900 ring-emerald-200"
                  : "bg-slate-100 text-slate-700 ring-slate-200"
              }`}
            >
              <Database className="h-3 w-3" />
              <span>
                {dataMode === "live"
                  ? lang === "hi"
                    ? `लाइव डेटा (${trustCounts.totalFacilities.toLocaleString("en-IN")})`
                    : `Live data (${trustCounts.totalFacilities.toLocaleString("en-IN")})`
                  : lang === "hi"
                  ? "ऑफ़लाइन डेटा"
                  : "Offline mode"}
              </span>
            </span>
            <Link href="/trust" className="font-semibold text-brand-700 hover:underline">
              {t.trustPage.trustLinkLabel}
            </Link>
            <Link href="/health" className="hover:text-brand-700 hover:underline">
              {lang === "hi" ? "हेल्थ बुक" : "Health Book"}
            </Link>
            <Link href="/insights" className="hover:text-brand-700 hover:underline">
              {lang === "hi" ? "शहर अंतर्दृष्टि" : "City Insights"}
            </Link>
            <Link href="/demo" className="text-brand-700 hover:underline">
              {lang === "hi" ? "गाइडेड डेमो" : "Demo"}
            </Link>
            <Link href="/emergency" className="font-semibold text-red-600 hover:underline">
              {lang === "hi" ? "आपातकाल" : "Emergency"}
            </Link>
            <Link href="/account" className="hover:text-brand-700 hover:underline">
              {lang === "hi" ? "अकाउंट" : "Account"}
            </Link>
            <Link href={isTeam ? teamHome : "/partners"} className="hover:text-brand-700 hover:underline">
              {lang === "hi" ? "अस्पतालों के लिए" : "For hospitals"}
            </Link>
            <Link href="/admin" className="hover:text-brand-700 hover:underline">
              {lang === "hi" ? "एडमिन" : "Admin"}
            </Link>
          </div>
          <p className="text-slate-500">{t.footerNote}</p>
          <details className="w-full md:hidden">
            <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-brand-700">{lang === "hi" ? "हमारे डेटा के बारे में" : "About our data"}</summary>
            <ul className="space-y-2 pb-2 text-sm">
              {infoFacts.map((f) => (
                <li key={f.id}>{lang === "hi" ? f.hi : f.en}</li>
              ))}
            </ul>
            <DataSources variant="footer" className="text-slate-600" />
          </details>
          <DataSources variant="footer" className="hidden text-slate-600 md:block" />
        </div>
      </footer>

      {/* Floating Saarthi AI chat (hidden on /assistant) */}
      <ChatWidget />
    </div>
  );
}
