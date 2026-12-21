"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";

export type SignInRole = "patient" | "hospital" | "admin";

export interface SignedInUser {
  id: string;
  email: string;
  role: "patient" | "hospital_staff" | "admin";
  fullName: string;
  facilityId: string | null;
}

type ErrorCode =
  | "invalid_credentials"
  | "email_not_confirmed"
  | "rate_limited"
  | "unavailable"
  | "bad_request"
  | "network"
  | "empty"
  | "bad_email";

const ERRORS: Record<ErrorCode, { en: string; hi: string }> = {
  invalid_credentials: {
    en: "Email or password is wrong. Please check and try again.",
    hi: "ईमेल या पासवर्ड गलत है। कृपया जाँचकर फिर से कोशिश करें।",
  },
  email_not_confirmed: {
    en: "Please confirm your email first. Check your inbox for the link.",
    hi: "पहले अपना ईमेल कन्फ़र्म करें। लिंक के लिए अपना इनबॉक्स देखें।",
  },
  rate_limited: {
    en: "Too many attempts. For your safety, please wait 15 minutes.",
    hi: "बहुत ज़्यादा कोशिशें हुईं। सुरक्षा के लिए 15 मिनट बाद कोशिश करें।",
  },
  unavailable: {
    en: "Sign-in is not available right now. Everything else still works as a guest.",
    hi: "अभी साइन इन उपलब्ध नहीं है। बाकी सब गेस्ट के रूप में चलता रहेगा।",
  },
  bad_request: {
    en: "Something went wrong. Please try again.",
    hi: "कुछ गड़बड़ हुई। कृपया फिर से कोशिश करें।",
  },
  network: {
    en: "No internet connection. Please check your network and try again.",
    hi: "इंटरनेट नहीं है। नेटवर्क जाँचकर फिर से कोशिश करें।",
  },
  empty: {
    en: "Please enter your email and password.",
    hi: "कृपया ईमेल और पासवर्ड डालें।",
  },
  bad_email: {
    en: "This email doesn't look right (example: name@gmail.com).",
    hi: "ईमेल सही नहीं लग रहा (उदाहरण: name@gmail.com)।",
  },
};

/** Only allow same-site paths, never "//evil.com" or "/\evil.com". */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (next.startsWith("/login") || next.startsWith("/signup")) return null;
  return next;
}

/** Where to go after sign-in: the asked-for page if the role may open it, else the role's home. */
export function resolveSignInTarget(
  user: SignedInUser,
  intent: SignInRole,
  nextUrl: string | null
): string {
  const roleHome =
    user.role === "admin" ? "/admin" : user.role === "hospital_staff" ? "/portal" : "/account";
  const next = safeNextPath(nextUrl);
  // Chose the Hospital / Admin tab? Open the portal, unless a portal page was asked for.
  const nextIsPortal = Boolean(next && (next.startsWith("/portal") || next.startsWith("/admin")));
  if (intent === "admin" && user.role === "admin" && !nextIsPortal) return "/admin";
  if (intent === "hospital" && user.role !== "patient" && !nextIsPortal) return "/portal";
  if (next) {
    if (next.startsWith("/admin") && user.role !== "admin") return roleHome;
    if (next.startsWith("/portal") && user.role === "patient") return roleHome;
    return next;
  }
  return roleHome;
}

interface Props {
  lang: "en" | "hi";
  intent?: SignInRole;
  nextUrl?: string | null;
  autoFocus?: boolean;
  initialError?: string | null;
  /**
   * Called after a successful sign-in. Return true if you handled it (for example,
   * closed a dialog and stayed on the page). Otherwise the form opens `target`.
   */
  onSignedIn?: (user: SignedInUser, target: string) => boolean | void;
}

export function SignInForm({
  lang,
  intent = "patient",
  nextUrl = null,
  autoFocus = false,
  initialError = null,
  onSignedIn,
}: Props) {
  const hi = lang === "hi";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [error, setError] = useState<ErrorCode | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(initialError);
  const [signedInName, setSignedInName] = useState("");
  // A ref, not state: two very fast clicks must never send two requests.
  const inFlight = useRef(false);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (autoFocus) emailRef.current?.focus();
  }, [autoFocus]);

  const busy = status !== "idle";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current || status === "success") return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("empty");
      setServerMessage(null);
      (cleanEmail ? passwordRef : emailRef).current?.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError("bad_email");
      setServerMessage(null);
      emailRef.current?.focus();
      return;
    }

    inFlight.current = true;
    setError(null);
    setServerMessage(null);
    setStatus("loading");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password }),
        credentials: "same-origin",
      });
      let json: { ok?: boolean; code?: ErrorCode; error?: string; user?: SignedInUser } = {};
      try {
        json = await res.json();
      } catch {
        // Empty or non-JSON body
      }

      if (!res.ok || !json.ok || !json.user) {
        const code: ErrorCode =
          json.code && json.code in ERRORS ? json.code : res.status === 401 ? "invalid_credentials" : "bad_request";
        setError(code);
        setStatus("idle");
        inFlight.current = false;
        if (code === "invalid_credentials") {
          setPassword("");
          passwordRef.current?.focus();
        }
        return;
      }

      const user = json.user;
      const target = resolveSignInTarget(user, intent, nextUrl);
      setSignedInName(user.fullName?.trim() || user.email);
      setStatus("success");

      const handled = onSignedIn?.(user, target) === true;
      if (!handled) {
        // A full page load: the new cookies reach the server and every part of the
        // app (header, account, portal) shows the signed-in state at once.
        window.location.assign(target);
      }
      // Keep the button disabled while the next page opens.
    } catch {
      setError("network");
      setStatus("idle");
      inFlight.current = false;
    }
  };

  const message = error ? ERRORS[error][hi ? "hi" : "en"] : serverMessage;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-busy={status === "loading"}>
      <div aria-live="polite" className="empty:hidden">
        {status === "success" ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {hi ? `स्वागत है, ${signedInName}! खोल रहे हैं…` : `Welcome, ${signedInName}! Opening…`}
            </span>
          </div>
        ) : message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        ) : null}
      </div>

      <label className="block space-y-1.5">
        <span className="text-xs font-bold text-slate-700">{hi ? "ईमेल" : "Email"}</span>
        <span className="relative block">
          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={emailRef}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            disabled={busy}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error === "empty" || error === "bad_email") setError(null);
            }}
            placeholder="name@example.com"
            aria-invalid={error === "bad_email" || (error === "empty" && !email.trim())}
            className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 text-sm text-slate-900 transition focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-600/10 disabled:opacity-60 aria-[invalid=true]:border-red-300"
          />
        </span>
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-bold text-slate-700">{hi ? "पासवर्ड" : "Password"}</span>
        <span className="relative block">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={passwordRef}
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            disabled={busy}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error === "empty") setError(null);
            }}
            onKeyUp={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
            onBlur={() => setCapsLock(false)}
            placeholder="••••••••"
            aria-invalid={error === "invalid_credentials" || (error === "empty" && !password)}
            className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-12 text-sm text-slate-900 transition focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-600/10 disabled:opacity-60 aria-[invalid=true]:border-red-300"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? (hi ? "पासवर्ड छिपाएँ" : "Hide password") : hi ? "पासवर्ड दिखाएँ" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </span>
        {capsLock && (
          <span className="block text-xs font-semibold text-amber-700">
            {hi ? "Caps Lock चालू है" : "Caps Lock is on"}
          </span>
        )}
      </label>

      <button
        type="submit"
        disabled={busy}
        className={`inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold text-white shadow-sm transition disabled:cursor-wait ${
          status === "success" ? "bg-emerald-600" : "bg-brand-700 hover:bg-brand-800"
        }`}
      >
        {status === "loading" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {hi ? "साइन इन हो रहा है…" : "Signing in…"}
          </>
        ) : status === "success" ? (
          <>
            <CheckCircle2 className="h-4 w-4" />
            {hi ? "साइन इन हो गया" : "Signed in"}
          </>
        ) : (
          <>{hi ? "साइन इन करें" : "Sign in"}</>
        )}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-slate-500">
        {hi
          ? "इस डिवाइस पर आप 14 दिन तक साइन इन रहेंगे। अपना पासवर्ड किसी को न बताएँ।"
          : "You stay signed in on this device for 14 days. Never share your password with anyone."}
      </p>
    </form>
  );
}
