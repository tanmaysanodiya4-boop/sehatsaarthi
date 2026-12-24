"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Volume2, VolumeX } from "lucide-react";
import { DASH_TABS, HospitalDashboard } from "@/components/hospital/HospitalDashboard";
import { playBeep } from "@/components/hospital/sound";
import type { BusinessPayload, DashTab, PortalPayload } from "@/components/hospital/types";
import { openAlerts, quietBtn } from "@/components/hospital/ui";
import { useLang } from "@/lib/i18n";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

function Loading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
      <div className="h-80 animate-pulse rounded-2xl bg-slate-100" />
    </div>
  );
}

function Portal() {
  const { lang } = useLang();
  const hi = lang === "hi";
  const router = useRouter();
  const params = useSearchParams();
  const facilityId = params.get("facilityId");
  const rawTab = params.get("tab");
  const tab: DashTab = DASH_TABS.find((t) => t.id === rawTab)?.id ?? "home";
  const query = facilityId ? `?facilityId=${encodeURIComponent(facilityId)}` : "";

  const [portal, setPortal] = useState<PortalPayload | null>(null);
  const [biz, setBiz] = useState<BusinessPayload | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(true);
  const soundRef = useRef(true);
  const pending = useRef<number | null>(null);
  const patients = useRef<number | null>(null);
  soundRef.current = sound;
  const hiRef = useRef(hi);
  hiRef.current = hi;

  const loadBiz = useCallback(async () => {
    try {
      const res = await fetch(`/api/portal/business${query}`, { cache: "no-store" });
      if (res.ok) setBiz((await res.json()) as BusinessPayload);
      else setFailed((f) => f ?? res.status);
    } catch {
      setFailed((f) => f ?? 0);
    }
  }, [query]);

  const loadPortal = useCallback(async () => {
    try {
      const res = await fetch(`/api/portal${query}`, { cache: "no-store" });
      if (!res.ok) return setFailed((f) => f ?? res.status);
      const next = (await res.json()) as PortalPayload;
      const open = openAlerts(next).length;
      if (pending.current !== null && open > pending.current && soundRef.current && !next.adminView) playBeep();
      pending.current = open;
      if (typeof next.leadCount === "number") {
        if (patients.current !== null && next.leadCount > patients.current) {
          void loadBiz();
          if (soundRef.current && !next.adminView) playBeep();
          setMessage({ ok: true, text: hiRef.current ? "नए मरीज़ का अनुरोध आया।" : "A new patient request came in." });
        }
        patients.current = next.leadCount;
      }
      setPortal(next);
      setFailed(null);
    } catch {
      setFailed((f) => f ?? 0);
    }
  }, [query, loadBiz]);

  // Emergencies and new patients are checked every 5 seconds, everything else every 30.
  useEffect(() => {
    void loadPortal();
    void loadBiz();
    const fast = window.setInterval(loadPortal, 5_000);
    const slow = window.setInterval(loadBiz, 30_000);
    return () => {
      window.clearInterval(fast);
      window.clearInterval(slow);
    };
  }, [loadPortal, loadBiz]);

  const ownId = portal?.facility?.id;
  useEffect(() => {
    const sb = ownId ? createBrowserSupabaseClient() : null;
    if (!sb) return;
    const channel = sb
      .channel(`portal-alerts-${ownId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "alert_targets", filter: `facility_id=eq.${ownId}` }, () => void loadPortal())
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [ownId, loadPortal]);

  useEffect(() => {
    if (!message?.ok) return;
    const id = window.setTimeout(() => setMessage(null), 6000);
    return () => window.clearTimeout(id);
  }, [message]);

  const go = useCallback(
    (next: DashTab) => {
      const p = new URLSearchParams();
      if (facilityId) p.set("facilityId", facilityId);
      if (next !== "home") p.set("tab", next);
      setMessage(null);
      router.push(`/portal${p.size ? `?${p}` : ""}`, { scroll: false });
      window.scrollTo({ top: 0 });
    },
    [facilityId, router]
  );

  const save = async (url: string, method: string, payload: Record<string, unknown>, done: string) => {
    setBusy(true);
    setMessage(null);
    let ok = false;
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      ok = res.ok;
      setMessage({ ok, text: ok ? done : json.error ?? (hi ? "सेव नहीं हुआ। फिर कोशिश करें।" : "Not saved. Please try again.") });
    } catch {
      setMessage({ ok: false, text: hi ? "इंटरनेट नहीं है। सेव नहीं हुआ।" : "No internet. It was not saved." });
    }
    await Promise.all([loadPortal(), loadBiz()]);
    setBusy(false);
    return ok;
  };

  if (!portal || !biz) {
    if (failed === null) return <Loading />;
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">
          {failed === 403 ? (hi ? "पहले एक अस्पताल चुनें" : "Choose a hospital first") : hi ? "डैशबोर्ड नहीं खुला" : "The dashboard did not open"}
        </h1>
        <p className="text-sm text-slate-600">
          {failed === 403
            ? hi ? "एडमिन पेज से कोई भी अस्पताल का डैशबोर्ड खोल सकते हैं।" : "Admins can open any hospital's dashboard from the admin page."
            : hi ? "इंटरनेट देखें और फिर कोशिश करें।" : "Check your internet and try again."}
        </p>
        {failed === 403 ? (
          <Link href="/admin" className={quietBtn}>{hi ? "एडमिन पेज" : "Admin page"}</Link>
        ) : (
          <button type="button" className={quietBtn} onClick={() => { setFailed(null); void loadPortal(); void loadBiz(); }}>
            {hi ? "फिर कोशिश करें" : "Try again"}
          </button>
        )}
      </div>
    );
  }

  const admin = Boolean(portal.adminView);
  return (
    <HospitalDashboard
      key={portal.facility?.id}
      tab={tab}
      portal={portal}
      biz={biz}
      mode={admin ? "admin" : "hospital"}
      hi={hi}
      busy={busy}
      offline={failed !== null}
      go={go}
      savePortal={(payload, done) => save(`/api/portal${query}`, "POST", payload, done)}
      saveBusiness={(method, payload, done) => save(`/api/portal/business${query}`, method, payload, done)}
      tools={
        admin ? (
          <Link href="/admin" className={quietBtn}><ArrowLeft className="h-4 w-4" /> {hi ? "सभी अस्पताल" : "All hospitals"}</Link>
        ) : (
          <button type="button" aria-pressed={sound} onClick={() => setSound((v) => !v)} className={quietBtn}>
            {sound ? <Volume2 className="h-4 w-4 text-brand-700" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
            {sound ? (hi ? "अलर्ट की आवाज़ चालू" : "Alert sound on") : hi ? "आवाज़ बंद" : "Sound off"}
          </button>
        )
      }
      notice={
        <>
          {admin && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">
              {hi
                ? "आप एडमिन के रूप में देख रहे हैं। जानकारी ठीक कर सकते हैं, पर मरीज़ को जवाब सिर्फ़ अस्पताल देता है।"
                : "You are looking in as admin. You can correct details, but only the hospital answers patients."}
            </p>
          )}
          {message && (
            <p
              role={message.ok ? "status" : "alert"}
              className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ring-1 ${message.ok ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-red-50 text-red-800 ring-red-200"}`}
            >
              {message.ok && <CheckCircle2 className="h-4 w-4 shrink-0" />} {message.text}
            </p>
          )}
        </>
      }
    />
  );
}

export default function HospitalPortalPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Portal />
    </Suspense>
  );
}
