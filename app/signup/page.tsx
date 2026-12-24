"use client";

import React, { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Mail, Phone, UserRound } from "lucide-react";
import { useLang } from "@/lib/i18n";
import {
  AudienceTabs,
  AuthFrame,
  Field,
  Notice,
  PasswordField,
  SubmitButton,
  type Audience,
} from "@/components/auth/AuthUi";
import { CodeStep } from "@/components/auth/CodeStep";
import {
  AUTH_ERRORS,
  authRequest,
  EMAIL_PATTERN,
  passwordRules,
  type AuthMessageCode,
} from "@/components/auth/messages";
import { safeNextPath, type SignedInUser } from "@/components/auth/SignInForm";

function SignupContent() {
  const { lang } = useLang();
  const l = lang === "hi" ? "hi" : "en";
  const hi = l === "hi";
  const params = useSearchParams();
  const nextUrl = safeNextPath(params.get("next"));

  const [audience, setAudience] = useState<Audience>(
    params.get("for") === "hospital" || nextUrl?.startsWith("/hospital") ? "hospital" : "patient"
  );
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "success">("idle");
  const [error, setError] = useState<AuthMessageCode | null>(null);
  const [step, setStep] = useState<"details" | "code">("details");
  const inFlight = useRef(false);

  const hospital = audience === "hospital";
  const busy = state !== "idle";
  const clear = (...codes: AuthMessageCode[]) => {
    if (error && codes.includes(error)) setError(null);
  };

  // Full page load, so the new session is used everywhere at once.
  const finish = () => {
    window.location.assign(hospital ? "/hospital/register" : nextUrl ?? "/account");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    const problem: AuthMessageCode | null =
      fullName.trim().length < 2
        ? "bad_name"
        : !EMAIL_PATTERN.test(email.trim())
        ? "bad_email"
        : passwordRules(password).some((r) => !r.ok)
        ? "weak_password"
        : !consent
        ? "consent_required"
        : null;
    if (problem) {
      setError(problem);
      return;
    }

    inFlight.current = true;
    setError(null);
    setState("loading");
    const reply = await authRequest<SignedInUser>("/api/auth/signup", {
      fullName,
      phone,
      email: email.trim(),
      password,
      privacyConsent: consent,
      lang: l,
    });
    if (reply.ok && reply.signedIn && reply.user) {
      setState("success");
      finish();
      return;
    }
    if (reply.ok) setStep("code");
    else setError(reply.code ?? "bad_request");
    setState("idle");
    inFlight.current = false;
  };

  return (
    <AuthFrame lang={l} audience={audience}>
      {step === "code" ? (
        <CodeStep
          lang={l}
          email={email.trim()}
          password={password}
          purpose="signup"
          onDone={finish}
          onBack={() => setStep("details")}
        />
      ) : (
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {hospital
                ? hi ? "अस्पताल के लिए खाता" : "Account for your hospital"
                : hi ? "मुफ़्त खाता बनाएँ" : "Create a free account"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {hospital
                ? hi
                  ? "पहले अपना खाता बनाएँ। फिर सूची से अपना अस्पताल चुनें।"
                  : "First make your own account. Then pick your hospital from our list."
                : hi
                ? "खाता ज़रूरी नहीं है। इससे आपके प्लान हर डिवाइस पर मिलते हैं।"
                : "You don't have to. It keeps your plans on every device."}
            </p>
          </div>

          <AudienceTabs lang={l} value={audience} onChange={setAudience} disabled={busy} />

          <form onSubmit={submit} noValidate className="space-y-4" aria-busy={state === "loading"}>
            {error && (
              <Notice kind="error">
                {AUTH_ERRORS[error][l]}{" "}
                {error === "cannot_create" && (
                  <Link href={hospital ? "/hospital/login?next=/hospital/register" : "/login"} className="font-extrabold underline">
                    {hi ? "साइन इन" : "Sign in"}
                  </Link>
                )}
              </Notice>
            )}

            <Field
              label={hospital ? (hi ? "आपका नाम" : "Your name") : hi ? "पूरा नाम" : "Full name"}
              icon={UserRound}
              autoComplete="name"
              maxLength={80}
              value={fullName}
              disabled={busy}
              onValue={(v) => {
                setFullName(v);
                clear("bad_name");
              }}
              invalid={error === "bad_name"}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={hospital ? (hi ? "काम का ईमेल" : "Work email") : hi ? "ईमेल" : "Email"}
                icon={Mail}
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
                  clear("bad_email", "cannot_create", "mail_failed");
                }}
                invalid={error === "bad_email" || error === "mail_failed"}
              />
              <Field
                label={hi ? "मोबाइल (ज़रूरी नहीं)" : "Mobile (optional)"}
                icon={Phone}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                value={phone}
                disabled={busy}
                onValue={(v) => {
                  setPhone(v);
                  clear("bad_phone");
                }}
                invalid={error === "bad_phone"}
              />
            </div>
            <PasswordField
              lang={l}
              label={hi ? "पासवर्ड बनाएँ" : "Choose a password"}
              autoComplete="new-password"
              value={password}
              disabled={busy}
              onValue={(v) => {
                setPassword(v);
                clear("weak_password");
              }}
              invalid={error === "weak_password"}
              showRules
            />

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700 ${
                error === "consent_required" ? "border-red-400" : "border-slate-200"
              }`}
            >
              <input
                type="checkbox"
                checked={consent}
                disabled={busy}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  clear("consent_required");
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-brand-700"
              />
              <span>
                {hi
                  ? "मेरा नाम, ईमेल और मोबाइल मेरे खाते के लिए सेव करें। मैं इन्हें 'मेरा खाता' से कभी भी मिटा सकता/सकती हूँ।"
                  : "Save my name, email and mobile for my account. I can delete them any time from My account."}
              </span>
            </label>

            <SubmitButton
              state={state}
              idle={hi ? "खाता बनाएँ" : "Create account"}
              loading={hi ? "खाता बन रहा है…" : "Creating account…"}
              done={hi ? "खाता बन गया" : "Account ready"}
            />
          </form>

          <p className="border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
            {hi ? "पहले से खाता है?" : "Already have an account?"}{" "}
            <Link
              href={
                hospital
                  ? "/hospital/login?next=/hospital/register"
                  : nextUrl
                  ? `/login?next=${encodeURIComponent(nextUrl)}`
                  : "/login"
              }
              className="font-extrabold text-brand-800 hover:underline"
            >
              {hi ? "साइन इन करें" : "Sign in"}
            </Link>
          </p>
        </div>
      )}
    </AuthFrame>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-[560px] max-w-5xl animate-pulse rounded-3xl bg-slate-100" />}>
      <SignupContent />
    </Suspense>
  );
}
