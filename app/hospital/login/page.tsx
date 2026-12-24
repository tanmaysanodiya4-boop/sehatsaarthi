"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { Notice } from "@/components/auth/AuthUi";
import { safeNextPath, SignInForm } from "@/components/auth/SignInForm";
import { primaryBtn, quietBtn } from "@/components/hospital/ui";
import { useLang } from "@/lib/i18n";

interface Me {
  email: string;
  role: "patient" | "hospital_staff" | "admin";
}

const STEPS = [
  { en: "Make your account", hi: "अपना खाता बनाएँ", noteEn: "Name, email and password", noteHi: "नाम, ईमेल और पासवर्ड" },
  { en: "Pick your hospital", hi: "अपना अस्पताल चुनें", noteEn: "With its registration number and phone", noteHi: "रजिस्ट्रेशन नंबर और फ़ोन के साथ" },
  { en: "We check it", hi: "हम जाँचते हैं", noteEn: "You get an email when it is approved", noteHi: "मंज़ूरी पर आपको ईमेल मिलता है" },
  { en: "Your dashboard opens", hi: "आपका डैशबोर्ड खुलता है", noteEn: "Free. Take a plan only if you want", noteHi: "मुफ़्त। प्लान चाहें तभी लें" },
];

function HospitalLogin() {
  const { lang } = useLang();
  const l = lang === "hi" ? "hi" : "en";
  const hi = l === "hi";
  const params = useSearchParams();
  const nextUrl = safeNextPath(params.get("next"));
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { authenticated?: boolean; user?: Me } | null) => alive && setMe(b?.authenticated && b.user ? b.user : null))
      .catch(() => alive && setMe(null));
    return () => {
      alive = false;
    };
  }, []);

  const signOut = async () => {
    setLeaving(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.reload();
  };

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{hi ? "अस्पताल लॉगिन" : "Hospital login"}</h1>
        <p className="mb-5 mt-1 text-sm text-slate-600">
          {hi ? "मरीज़ों के अनुरोध, इमरजेंसी, बेड, कीमतें और रिपोर्ट एक जगह।" : "Patient requests, emergencies, beds, prices and reports in one place."}
        </p>
        {me === undefined ? (
          <div className="flex min-h-[300px] items-center justify-center text-slate-400" role="status" aria-label={hi ? "खुल रहा है" : "Loading"}>
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : me ? (
          <div className="space-y-4">
            <Notice kind="success">{hi ? `आप ${me.email} से साइन इन हैं।` : `You are signed in as ${me.email}.`}</Notice>
            <Link href={me.role === "admin" ? "/admin" : me.role === "hospital_staff" ? "/portal" : "/hospital/register"} className={`${primaryBtn} w-full`}>
              {me.role === "admin"
                ? hi ? "एडमिन पेज खोलें" : "Open admin page"
                : me.role === "hospital_staff"
                ? hi ? "मेरा डैशबोर्ड खोलें" : "Open my dashboard"
                : hi ? "अस्पताल जोड़ें या अनुरोध देखें" : "Enroll a hospital or see my request"}{" "}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button type="button" onClick={signOut} disabled={leaving} className={`${quietBtn} w-full`}>
              {hi ? "दूसरे खाते से साइन इन करें" : "Use another account"}
            </button>
          </div>
        ) : (
          <SignInForm
            lang={l}
            intent="hospital"
            nextUrl={nextUrl}
            initialError={
              params.get("auth_unavailable") === "1"
                ? hi ? "साइन इन अभी नहीं चल रहा। थोड़ी देर में कोशिश करें।" : "Sign-in is not working right now. Please try again soon."
                : null
            }
          />
        )}
      </section>

      <div className="space-y-8">
        <section className="rounded-3xl bg-night p-6 text-white sm:p-7">
          <h2 className="text-xl font-bold">{hi ? "पहले देखना चाहते हैं?" : "Want to look first?"}</h2>
          <p className="mt-1 text-sm text-white/80">
            {hi ? "डेमो अस्पताल खोलें और हर बटन चलाकर देखें। पासवर्ड नहीं चाहिए।" : "Open the demo hospital and try every button. No password needed."}
          </p>
          <Link href="/hospital/demo" className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#ffffff] px-5 text-sm font-extrabold text-[#1f4a2c]">
            {hi ? "डेमो अस्पताल खोलें" : "Open demo hospital"} <ArrowRight className="h-4 w-4" />
          </Link>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900">{hi ? "नया अस्पताल? ऐसे जुड़ें" : "New hospital? Enroll in 4 steps"}</h2>
          <ol className="mt-4 space-y-4">
            {STEPS.map((s, i) => (
              <li key={s.en} className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-extrabold text-white">{i + 1}</span>
                <span className="text-sm">
                  <span className="block font-bold text-slate-900">{hi ? s.hi : s.en}</span>
                  <span className="block text-slate-600">{hi ? s.noteHi : s.noteEn}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/hospital/register" className={primaryBtn}>{hi ? "अस्पताल जोड़ें, मुफ़्त" : "Enroll for free"} <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/partners" className={quietBtn}>{hi ? "प्लान और फ़ीस" : "Plans and fees"}</Link>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function HospitalLoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-[480px] max-w-5xl animate-pulse rounded-3xl bg-slate-100" />}>
      <HospitalLogin />
    </Suspense>
  );
}
