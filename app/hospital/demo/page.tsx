"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Repeat, RotateCcw, Siren, UserPlus } from "lucide-react";
import { HospitalDashboard } from "@/components/hospital/HospitalDashboard";
import { playBeep } from "@/components/hospital/sound";
import type { DashTab } from "@/components/hospital/types";
import { primaryBtn, quietBtn } from "@/components/hospital/ui";
import { activePlan } from "@/lib/business";
import { canComeBack, demoArrival, demoBusinessAction, demoExpire, demoPortalAction, newDemoHospital, type DemoHospital } from "@/lib/hospitalDemo";
import { useLang } from "@/lib/i18n";

/** A working dashboard for a made-up hospital. It opens without a password and saves nothing. */
export default function HospitalDemoPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const [demo, setDemo] = useState<DemoHospital | null>(null);
  const [tab, setTab] = useState<DashTab>("home");
  const [message, setMessage] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  // Times are relative to now, so the demo is made in the browser only.
  useEffect(() => {
    setDemo(newDemoHospital());
    const id = window.setInterval(() => setDemo((d) => d && demoExpire(d)), 15_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), 6000);
    return () => window.clearTimeout(id);
  }, [message]);

  if (!demo) return <div className="h-96 animate-pulse rounded-2xl bg-slate-100" />;

  const go = (next: DashTab) => {
    setTab(next);
    setMessage(null);
    window.scrollTo({ top: 0 });
  };
  const arrive = (kind: "request" | "emergency" | "followup") => {
    setDemo((d) => d && demoArrival(d, kind));
    playBeep();
    go(kind === "emergency" ? "emergency" : "requests");
    setMessage(
      kind === "followup"
        ? hi ? "एक मरीज़ फ़ॉलो-अप चाहता है। नाम दबाकर दोनों रिपोर्ट देखें।" : "A patient asked for a follow-up. Open the name to see both reports."
        : kind === "request"
        ? hi ? "नए मरीज़ का अनुरोध आया।" : "A new patient request came in."
        : hi ? "पास में इमरजेंसी है। जवाब दें।" : "There is an emergency nearby. Answer it."
    );
  };
  const paid = activePlan(demo.biz.partner) !== null;

  return (
    <HospitalDashboard
      key={round}
      portal={demo.portal}
      biz={demo.biz}
      tab={tab}
      mode="hospital"
      hi={hi}
      busy={false}
      go={go}
      savePortal={async (body, done) => {
        setDemo((d) => d && demoPortalAction(d, body));
        setMessage(done);
        return true;
      }}
      saveBusiness={async (_method, body, done) => {
        setDemo((d) => d && demoBusinessAction(d, body));
        setMessage(done);
        return true;
      }}
      tools={
        <Link href="/hospital/register" className={primaryBtn}>
          {hi ? "अपना अस्पताल जोड़ें" : "Enroll your hospital"} <ArrowRight className="h-4 w-4" />
        </Link>
      }
      notice={
        <>
          <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-950">
              {hi
                ? "यह डेमो है। अस्पताल, मरीज़ और आँकड़े बनाए हुए हैं, कुछ सेव नहीं होता। इनमें से कुछ भेजकर देखें:"
                : "This is a demo. The hospital, patients and numbers are made up, and nothing is saved. Send one of these and see it arrive:"}
            </p>
            <div className="grid gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap">
              <button type="button" className={quietBtn} disabled={!paid} onClick={() => arrive("request")}>
                <UserPlus className="h-4 w-4" /> {hi ? "नया मरीज़" : "New patient"}
              </button>
              <button type="button" className={quietBtn} disabled={!paid || !canComeBack(demo)} onClick={() => arrive("followup")}>
                <Repeat className="h-4 w-4" /> {hi ? "फ़ॉलो-अप" : "Follow-up"}
              </button>
              <button type="button" className={quietBtn} onClick={() => arrive("emergency")}>
                <Siren className="h-4 w-4 text-red-700" /> {hi ? "इमरजेंसी" : "Emergency"}
              </button>
              <button
                type="button"
                className={quietBtn}
                onClick={() => {
                  setDemo(newDemoHospital());
                  setRound((n) => n + 1);
                  go("home");
                }}
              >
                <RotateCcw className="h-4 w-4" /> {hi ? "शुरू से" : "Start over"}
              </button>
            </div>
            {!paid && (
              <p className="text-xs text-amber-950">
                {hi ? "मुफ़्त लिस्टिंग पर ऐप से अनुरोध नहीं आते। प्लान चालू करके देखें।" : "The free listing gets no requests from the app. Turn on a plan to try it."}
              </p>
            )}
          </section>
          {message && (
            <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
            </p>
          )}
        </>
      }
    />
  );
}
