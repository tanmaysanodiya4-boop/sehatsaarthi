"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Notice, PasswordField, SubmitButton, type Lang } from "@/components/auth/AuthUi";
import { AUTH_ERRORS, authRequest, passwordRules, type AuthMessageCode } from "@/components/auth/messages";
import type { SignedInUser } from "@/components/auth/SignInForm";

const RESEND_WAIT = 45;

/**
 * "Enter the code we mailed you". Used after creating an account, when signing in to an
 * account that is not confirmed yet, and for a new password (then it asks for that too).
 */
export function CodeStep({
  lang,
  email,
  purpose,
  password: knownPassword = "",
  onDone,
  onBack,
}: {
  lang: Lang;
  email: string;
  purpose: "signup" | "reset";
  /** The password typed on the previous step (not used for "reset"). */
  password?: string;
  onDone: (user: SignedInUser) => void;
  onBack: () => void;
}) {
  const hi = lang === "hi";
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "success">("idle");
  const [error, setError] = useState<AuthMessageCode | null>(null);
  const [resent, setResent] = useState(false);
  const [wait, setWait] = useState(RESEND_WAIT);
  const inFlight = useRef(false);
  const codeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => codeRef.current?.focus(), []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    if (code.length < 6) {
      setError("bad_code");
      codeRef.current?.focus();
      return;
    }
    if (purpose === "reset" && passwordRules(newPassword).some((r) => !r.ok)) {
      setError("weak_password");
      return;
    }
    inFlight.current = true;
    setError(null);
    setResent(false);
    setState("loading");
    const reply = await authRequest<SignedInUser>("/api/auth/verify", {
      email,
      code,
      purpose,
      password: purpose === "reset" ? newPassword : knownPassword,
    });
    if (!reply.ok || !reply.user) {
      setError(reply.code ?? "bad_request");
      setState("idle");
      inFlight.current = false;
      if (reply.code === "bad_code") codeRef.current?.select();
      return;
    }
    setState("success");
    onDone(reply.user);
  };

  const resend = async () => {
    setError(null);
    setResent(false);
    setWait(RESEND_WAIT);
    const reply =
      purpose === "reset"
        ? await authRequest("/api/auth/password", { email, lang })
        : await authRequest("/api/auth/signup", { email, password: knownPassword, lang, resend: true });
    if (reply.ok) setResent(true);
    else setError(reply.code ?? "bad_request");
    setCode("");
    codeRef.current?.focus();
  };

  return (
    <form onSubmit={submit} noValidate className="sehat-appear space-y-5" aria-busy={state === "loading"}>
      <div className="space-y-2">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-800 ring-1 ring-brand-900/10">
          <MailCheck className="h-6 w-6" />
        </span>
        <h2 className="text-2xl font-bold text-slate-900">{hi ? "अपना मेल देखें" : "Check your mail"}</h2>
        <p className="text-sm leading-relaxed text-slate-600">
          {purpose === "reset"
            ? hi
              ? "अगर इस ईमेल पर खाता है, तो हमने यहाँ कोड भेजा है: "
              : "If this email has an account, we sent a code to "
            : hi
            ? "हमने यहाँ कोड भेजा है: "
            : "We sent a code to "}
          <strong className="break-all text-slate-900">{email}</strong>
          {hi ? "। न मिले तो Spam फ़ोल्डर भी देखें।" : ". Can't find it? Look in Spam too."}
        </p>
      </div>

      {error && <Notice kind="error">{AUTH_ERRORS[error][lang]}</Notice>}
      {resent && <Notice kind="success">{hi ? "नया कोड भेज दिया।" : "New code sent."}</Notice>}

      <label className="block space-y-1.5">
        <span className="text-xs font-bold text-slate-700">{hi ? "मेल में आया कोड" : "Code from the mail"}</span>
        <input
          ref={codeRef}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={10}
          value={code}
          disabled={state !== "idle"}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, ""));
            if (error === "bad_code") setError(null);
          }}
          aria-invalid={error === "bad_code" || undefined}
          className="min-h-[60px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-center font-mono text-2xl font-bold tracking-[0.35em] text-slate-900 transition focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-600/10 disabled:opacity-60 aria-[invalid=true]:border-red-400"
        />
      </label>

      {purpose === "reset" && (
        <PasswordField
          lang={lang}
          label={hi ? "नया पासवर्ड" : "New password"}
          value={newPassword}
          onValue={(v) => {
            setNewPassword(v);
            if (error === "weak_password") setError(null);
          }}
          invalid={error === "weak_password"}
          disabled={state !== "idle"}
          autoComplete="new-password"
          showRules
        />
      )}

      <SubmitButton
        state={state}
        idle={
          purpose === "reset"
            ? hi ? "पासवर्ड बदलें और साइन इन करें" : "Save password and sign in"
            : hi ? "ईमेल पक्का करें" : "Confirm email"
        }
        loading={hi ? "जाँच रहे हैं…" : "Checking…"}
        done={hi ? "हो गया" : "Done"}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button
          type="button"
          onClick={onBack}
          disabled={state !== "idle"}
          className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {hi ? "ईमेल बदलें" : "Change email"}
        </button>
        <button
          type="button"
          onClick={resend}
          disabled={wait > 0 || state !== "idle"}
          className="min-h-[44px] font-bold text-brand-800 hover:underline disabled:text-slate-500 disabled:no-underline"
        >
          {wait > 0
            ? hi ? `नया कोड ${wait} सेकंड में` : `New code in ${wait}s`
            : hi ? "नया कोड भेजें" : "Send a new code"}
        </button>
      </div>
    </form>
  );
}
