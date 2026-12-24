"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { Field, Notice, PasswordField, SubmitButton } from "@/components/auth/AuthUi";
import { CodeStep } from "@/components/auth/CodeStep";
import { AUTH_ERRORS, authRequest, EMAIL_PATTERN, type AuthMessageCode } from "@/components/auth/messages";

export type SignInRole = "patient" | "hospital" | "admin";

export interface SignedInUser {
  id: string;
  email: string;
  role: "patient" | "hospital_staff" | "admin";
  fullName: string;
  facilityId: string | null;
}

/** Only allow same-site paths, never "//evil.com" or "/\evil.com". */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (next.startsWith("/login") || next.startsWith("/hospital/login") || next.startsWith("/signup") || next.startsWith("/reset-password")) return null;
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
  if (user.role === "admin" && intent !== "patient" && !nextIsPortal) return "/admin";
  if (intent === "hospital" && !nextIsPortal) {
    // Hospital staff without an approved hospital yet: show their request, not a patient page.
    return user.role === "patient" ? "/hospital/register" : "/portal";
  }
  if (next) {
    if (next.startsWith("/admin") && user.role !== "admin") return roleHome;
    if (next.startsWith("/portal") && user.role === "patient") return "/hospital/register";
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
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const [error, setError] = useState<AuthMessageCode | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(initialError);
  const [signedInName, setSignedInName] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  // A ref, not state: two very fast clicks must never send two requests.
  const inFlight = useRef(false);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (autoFocus) emailRef.current?.focus();
  }, [autoFocus]);

  const finish = (user: SignedInUser) => {
    const target = resolveSignInTarget(user, intent, nextUrl);
    setSignedInName(user.fullName?.trim() || user.email);
    setStatus("success");
    if (onSignedIn?.(user, target) !== true) {
      // A full page load: the new cookies reach the server and every part of the
      // app (header, account, portal) shows the signed-in state at once.
      window.location.assign(target);
    }
    // The button stays disabled while the next page opens.
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;

    const cleanEmail = email.trim();
    setServerMessage(null);
    if (!cleanEmail || !password) {
      setError("empty");
      (cleanEmail ? passwordRef : emailRef).current?.focus();
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("bad_email");
      emailRef.current?.focus();
      return;
    }

    inFlight.current = true;
    setError(null);
    setStatus("loading");
    const reply = await authRequest<SignedInUser>("/api/auth/login", { email: cleanEmail, password });

    if (reply.ok && reply.user) {
      finish(reply.user);
      return;
    }
    if (reply.code === "email_not_confirmed") {
      // Right password, but the email was never confirmed: send a new code now.
      const sent = await authRequest("/api/auth/signup", { email: cleanEmail, password, lang, resend: true });
      if (sent.ok) setNeedsCode(true);
      else setError(sent.code ?? "email_not_confirmed");
    } else {
      setError(reply.code ?? "bad_request");
      if (reply.code === "invalid_credentials") passwordRef.current?.select();
    }
    setStatus("idle");
    inFlight.current = false;
  };

  if (needsCode) {
    return (
      <CodeStep
        lang={lang}
        email={email.trim()}
        password={password}
        purpose="signup"
        onDone={finish}
        onBack={() => setNeedsCode(false)}
      />
    );
  }

  const message = error ? AUTH_ERRORS[error][lang] : serverMessage;
  const busy = status !== "idle";

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-busy={status === "loading"}>
      {status === "success" ? (
        <Notice kind="success">
          {hi ? `स्वागत है, ${signedInName}! खोल रहे हैं…` : `Welcome, ${signedInName}! Opening…`}
        </Notice>
      ) : message ? (
        <Notice kind="error">{message}</Notice>
      ) : null}

      <Field
        label={hi ? "ईमेल" : "Email"}
        icon={Mail}
        inputRef={emailRef}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="name@example.com"
        value={email}
        disabled={busy}
        onValue={(v) => {
          setEmail(v);
          if (error === "empty" || error === "bad_email") setError(null);
        }}
        invalid={error === "bad_email" || (error === "empty" && !email.trim())}
      />

      <PasswordField
        lang={lang}
        label={hi ? "पासवर्ड" : "Password"}
        inputRef={passwordRef}
        autoComplete="current-password"
        value={password}
        disabled={busy}
        onValue={(v) => {
          setPassword(v);
          if (error === "empty") setError(null);
        }}
        invalid={error === "invalid_credentials" || (error === "empty" && !password)}
      />

      <div className="-mt-1 flex justify-end">
        <Link
          href={intent === "hospital" ? "/reset-password?for=hospital" : "/reset-password"}
          className="inline-flex min-h-[36px] items-center text-sm font-bold text-brand-800 hover:underline"
        >
          {hi ? "पासवर्ड भूल गए?" : "Forgot password?"}
        </Link>
      </div>

      <SubmitButton
        state={status}
        idle={hi ? "साइन इन करें" : "Sign in"}
        loading={hi ? "साइन इन हो रहा है…" : "Signing in…"}
        done={hi ? "साइन इन हो गया" : "Signed in"}
      />

      <p className="text-center text-xs leading-relaxed text-slate-500">
        {hi
          ? "इस डिवाइस पर आप 14 दिन तक साइन इन रहेंगे।"
          : "You stay signed in on this device for 14 days."}
      </p>
    </form>
  );
}
