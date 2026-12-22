"use client";

import React, { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { AuthFrame, Field, Notice, SubmitButton } from "@/components/auth/AuthUi";
import { CodeStep } from "@/components/auth/CodeStep";
import { AUTH_ERRORS, authRequest, EMAIL_PATTERN, type AuthMessageCode } from "@/components/auth/messages";
import { resolveSignInTarget } from "@/components/auth/SignInForm";

function ResetContent() {
  const { lang } = useLang();
  const l = lang === "hi" ? "hi" : "en";
  const hi = l === "hi";
  const hospital = useSearchParams().get("for") === "hospital";

  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading">("idle");
  const [error, setError] = useState<AuthMessageCode | null>(null);
  const [step, setStep] = useState<"email" | "code">("email");
  const inFlight = useRef(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError("bad_email");
      return;
    }
    inFlight.current = true;
    setError(null);
    setState("loading");
    const reply = await authRequest("/api/auth/password", { email: email.trim(), lang: l });
    if (reply.ok) setStep("code");
    else setError(reply.code ?? "bad_request");
    setState("idle");
    inFlight.current = false;
  };

  return (
    <AuthFrame lang={l} audience={hospital ? "hospital" : "patient"}>
      {step === "code" ? (
        <CodeStep
          lang={l}
          email={email.trim()}
          purpose="reset"
          onDone={(user) =>
            window.location.assign(resolveSignInTarget(user, hospital ? "hospital" : "patient", null))
          }
          onBack={() => setStep("email")}
        />
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5" aria-busy={state === "loading"}>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {hi ? "पासवर्ड भूल गए?" : "Forgot your password?"}
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              {hi
                ? "अपना ईमेल डालें। हम एक कोड भेजेंगे, जिससे आप नया पासवर्ड बना सकेंगे।"
                : "Enter your email. We will send a code that lets you set a new password."}
            </p>
          </div>
          {error && <Notice kind="error">{AUTH_ERRORS[error][l]}</Notice>}
          <Field
            label={hi ? "ईमेल" : "Email"}
            icon={Mail}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            value={email}
            disabled={state !== "idle"}
            onValue={(v) => {
              setEmail(v);
              setError(null);
            }}
            invalid={error === "bad_email"}
          />
          <SubmitButton
            state={state}
            idle={hi ? "कोड भेजें" : "Send code"}
            loading={hi ? "भेज रहे हैं…" : "Sending…"}
            done=""
          />
          <Link
            href={hospital ? "/login?next=/portal" : "/login"}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            {hi ? "साइन इन पर लौटें" : "Back to sign in"}
          </Link>
        </form>
      )}
    </AuthFrame>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-[420px] max-w-5xl animate-pulse rounded-3xl bg-slate-100" />}>
      <ResetContent />
    </Suspense>
  );
}
