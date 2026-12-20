"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  Ambulance,
  CheckCircle2,
  Clock,
  Navigation,
  PhoneCall,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

interface AlertStatePayload {
  alert: {
    id: string;
    condition_type: string;
    notes_short: string;
    lat: number;
    lng: number;
    status: "open" | "accepted" | "expired" | "cancelled";
    accepted_facility_id: string | null;
    accepted_facility_name: string | null;
    accepted_facility_phone: string | null;
    accepted_facility_lat: number | null;
    accepted_facility_lng: number | null;
    accepted_facility_address: string | null;
    created_at: string;
    expires_at: string;
  };
  targets: Array<{
    facility_id: string;
    facility_name: string;
    distance_km: number;
    status: string;
    reason: string | null;
  }>;
}

export default function EmergencyAlertStatusPage() {
  const { lang } = useLang();
  const params = useParams();
  const alertId = String(params?.id ?? "");

  const [data, setData] = useState<AlertStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const fetchStatus = useCallback(async () => {
    if (!alertId) return;
    try {
      const res = await fetch(`/api/emergency/${encodeURIComponent(alertId)}`);
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to fetch alert.");
        return;
      }
      setData(json as AlertStatePayload);
    } catch {
      setErrorMsg("Network error polling alert status.");
    } finally {
      setLoading(false);
    }
  }, [alertId]);

  useEffect(() => {
    fetchStatus();

    // 5-second polling fallback guaranteed even without browser Realtime key
    const poll = setInterval(fetchStatus, 5_000);

    // Optional Supabase Realtime subscription when NEXT_PUBLIC_SUPABASE_ANON_KEY is present
    const sb = createBrowserSupabaseClient();
    const channel = sb
      ? sb
          .channel(`emergency-${alertId}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "emergency_alerts",
              filter: `id=eq.${alertId}`,
            },
            () => fetchStatus()
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "alert_targets",
              filter: `alert_id=eq.${alertId}`,
            },
            () => fetchStatus()
          )
          .subscribe()
      : null;

    return () => {
      clearInterval(poll);
      if (sb && channel) {
        sb.removeChannel(channel);
      }
    };
  }, [alertId, fetchStatus]);

  useEffect(() => {
    const exp = data?.alert.expires_at;
    if (!exp) return;
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(exp).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [data?.alert.expires_at]);

  const handleCancel = async () => {
    await fetch(`/api/emergency/${encodeURIComponent(alertId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    });
    await fetchStatus();
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 space-y-4">
        <p className="font-bold">{errorMsg || "Alert unavailable."}</p>
        <a
          href="tel:108"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 font-bold text-white"
        >
          <PhoneCall className="h-4 w-4" /> Call 108 Now
        </a>
      </div>
    );
  }

  const { alert, targets } = data;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
        <span>
          Prototype. No real hospital is contacted. In a real emergency call 108.
        </span>
      </div>

      {/* Main Live Status Card */}
      {alert.status === "open" && (
        <section className="rounded-2xl border-2 border-amber-400 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Ambulance className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  {lang === "hi"
                    ? "अस्पताल की स्वीकृति की प्रतीक्षा हो रही है..."
                    : "Waiting for Hospital Acceptance..."}
                </h1>
                <p className="text-xs text-slate-600">
                  Condition: <strong className="capitalize">{alert.condition_type}</strong> · Alert ID:{" "}
                  <span className="font-mono">{alert.id.slice(0, 8)}</span>
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3.5 py-2 text-sm font-extrabold text-amber-900 ring-1 ring-amber-200">
              <Clock className="h-4 w-4" />
              <span>{formatTimer(secondsLeft)}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="tel:108"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white"
            >
              <PhoneCall className="h-4 w-4" />
              <span>Call 108 Immediately</span>
            </a>
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <XCircle className="h-4 w-4" />
              <span>{lang === "hi" ? "अलर्ट रद्द करें" : "Cancel Alert"}</span>
            </button>
            <button
              type="button"
              onClick={fetchStatus}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </section>
      )}

      {alert.status === "accepted" && (
        <section className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-6 shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-700" />
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Alert Accepted (First-Accept-Wins)
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900">
                {alert.accepted_facility_name || alert.accepted_facility_id}
              </h1>
              {alert.accepted_facility_address && (
                <p className="mt-1 text-xs text-slate-700">
                  {alert.accepted_facility_address}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {alert.accepted_facility_phone && (
              <a
                href={`tel:${alert.accepted_facility_phone}`}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs"
              >
                <PhoneCall className="h-4 w-4" />
                <span>Call Hospital ({alert.accepted_facility_phone})</span>
              </a>
            )}
            {alert.accepted_facility_lat !== null &&
              alert.accepted_facility_lng !== null && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${alert.accepted_facility_lat},${alert.accepted_facility_lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-emerald-300 bg-white px-5 py-2.5 text-sm font-bold text-emerald-900"
                >
                  <Navigation className="h-4 w-4" />
                  <span>Open Directions</span>
                </a>
              )}
          </div>
        </section>
      )}

      {(alert.status === "expired" || alert.status === "cancelled") && (
        <section className="rounded-2xl border-2 border-red-400 bg-red-50 p-6 shadow-sm space-y-4">
          <h1 className="text-xl font-extrabold text-red-900">
            {alert.status === "expired"
              ? lang === "hi"
                ? "अलर्ट की समय सीमा (10 मिनट) समाप्त हो गई — तुरंत 108 पर कॉल करें"
                : "Alert Expired (10 min window ended) — Call 108 Immediately"
              : lang === "hi"
              ? "अलर्ट रद्द कर दिया गया"
              : "Alert Cancelled"}
          </h1>
          <div className="flex flex-wrap gap-3">
            <a
              href="tel:108"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white"
            >
              <PhoneCall className="h-4 w-4" />
              <span>Call 108</span>
            </a>
            <Link
              href="/hospitals?mode=emergency"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2.5 text-sm font-bold text-red-800"
            >
              Find Nearest ER Hospitals
            </Link>
          </div>
        </section>
      )}

      {/* Notified Targets Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          Notified Nearby Hospitals ({targets.length})
        </h2>
        {targets.length === 0 ? (
          <p className="text-xs text-slate-600">
            No staff-enabled portal facilities found nearby; please call 108 directly.
          </p>
        ) : (
          <div className="space-y-2">
            {targets.map((t) => (
              <div
                key={t.facility_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">{t.facility_name}</p>
                  <p className="text-slate-600">Distance: {t.distance_km} km</p>
                </div>
                <div className="text-right">
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                      t.status === "accepted"
                        ? "bg-emerald-100 text-emerald-800"
                        : t.status === "declined"
                        ? "bg-red-100 text-red-800"
                        : t.status === "expired"
                        ? "bg-slate-200 text-slate-700"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {t.status}
                  </span>
                  {t.reason && (
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Reason: {t.reason}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
