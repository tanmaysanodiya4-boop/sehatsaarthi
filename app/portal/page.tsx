"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ambulance,
  BarChart3,
  BedDouble,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  IndianRupee,
  MapPin,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Volume2,
  VolumeX,
  Handshake,
} from "lucide-react";
import { PortalPartnerPanel } from "@/components/PortalPartnerPanel";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatInr } from "@/components/CostCharts";

type PortalTab =
  | "overview"
  | "inbox"
  | "profile"
  | "prices"
  | "analytics"
  | "subscription"
  | "partner";

interface PortalPayload {
  user: { id: string; email: string; role: string };
  facility: {
    id: string;
    name_display: string;
    facility_type: string;
    care_level: number;
    phone: string | null;
    website: string | null;
    address: string | null;
    provenance: string;
    tier_label: string | null;
  } | null;
  availability: {
    icu_beds_free: number;
    general_beds_free: number;
    er_status: "open" | "busy" | "diverted";
    updated_at: string;
  } | null;
  alerts: Array<{
    alert_id: string;
    distance_km: number;
    target_status: string;
    reason: string | null;
    condition_type: string;
    notes_short: string;
    lat: number;
    lng: number;
    contact_phone: string;
    alert_status: string;
    created_at: string;
    expires_at: string;
  }>;
  appointments: Array<{
    id: string;
    patient_name: string;
    phone: string;
    specialty: string;
    preferred_time: string;
    status: string;
    notes: string | null;
    created_at: string;
  }>;
  services: Array<{ service: string; available: boolean | null }>;
  doctors: Array<{
    id: string;
    display_name: string;
    specialty: string;
    qualification: string;
    consultation_fee: number;
    languages: string[];
    is_demo: boolean;
  }>;
  priceOverrides: Array<{
    procedure_id: string;
    procedure_name: string;
    room_type: string;
    price_low: number;
    price_high: number;
    hbp_reference: number | null;
    deviation_flag: boolean;
    provenance: string;
    updated_at: string;
  }>;
  treatments: Array<{
    id: string;
    name: string;
    specialty: string;
    base_price: number;
  }>;
  analytics: {
    events: Record<string, number>;
    priceComparison: Array<{
      procedureId: string;
      name: string;
      yourPrice: number;
      tierMedian: number;
    }>;
  };
}

function formatFreshness(iso?: string): string {
  if (!iso) return "Not updated yet";
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "Updated just now";
  if (mins < 60) return `Updated ${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return `Updated ${hrs} hr ago`;
}

function playBeepSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 220);
  } catch {
    // Ignore autoplay restriction
  }
}

export default function HospitalPortalPage() {
  const [tab, setTab] = useState<PortalTab>("overview");
  const [data, setData] = useState<PortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Availability form state
  const [icuBeds, setIcuBeds] = useState("4");
  const [genBeds, setGenBeds] = useState("20");
  const [erStatus, setErStatus] = useState<"open" | "busy" | "diverted">("open");

  // Profile editor state
  const [facPhone, setFacPhone] = useState("");
  const [facWebsite, setFacWebsite] = useState("");
  const [docName, setDocName] = useState("Dr. A. Deshmukh");
  const [docSpec, setDocSpec] = useState("Cardiology");
  const [docFee, setDocFee] = useState("450");

  // Price override form state
  const [procId, setProcId] = useState("trt-07");
  const [roomType, setRoomType] = useState("general");
  const [priceLow, setPriceLow] = useState("75000");
  const [priceHigh, setPriceHigh] = useState("105000");

  // Decline modal/reason map per alert
  const [declineReasons, setDeclineReasons] = useState<Record<string, string>>({});

  const loadPortal = useCallback(async () => {
    try {
      const res = await fetch("/api/portal");
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to load Hospital Portal.");
        return;
      }
      const payload = json as PortalPayload;
      setData((prev) => {
        const prevPending =
          prev?.alerts.filter((a) => a.target_status === "pending" && a.alert_status === "open").length ?? 0;
        const nextPending =
          payload.alerts.filter((a) => a.target_status === "pending" && a.alert_status === "open").length;
        if (prev && nextPending > prevPending && soundEnabled) {
          playBeepSound();
        }
        return payload;
      });
      if (payload.availability) {
        setIcuBeds(String(payload.availability.icu_beds_free));
        setGenBeds(String(payload.availability.general_beds_free));
        setErStatus(payload.availability.er_status);
      }
      if (payload.facility) {
        setFacPhone(payload.facility.phone ?? "");
        setFacWebsite(payload.facility.website ?? "");
      }
    } catch {
      setErrorMsg("Network error loading Hospital Portal.");
    } finally {
      setLoading(false);
    }
  }, [soundEnabled]);

  useEffect(() => {
    loadPortal();
    const poll = setInterval(loadPortal, 5_000);
    return () => clearInterval(poll);
  }, [loadPortal]);

  // Realtime listener on alert_targets scoped to own facility_id
  useEffect(() => {
    const facId = data?.facility?.id;
    if (!facId) return;
    const sb = createBrowserSupabaseClient();
    if (!sb) return;
    const channel = sb
      .channel(`portal-alerts-${facId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "alert_targets",
          filter: `facility_id=eq.${facId}`,
        },
        () => {
          if (soundEnabled) playBeepSound();
          loadPortal();
        }
      )
      .subscribe();
    return () => {
      sb.removeChannel(channel);
    };
  }, [data?.facility?.id, soundEnabled, loadPortal]);

  const mutatePortal = async (
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "Operation failed.");
      await loadPortal();
      return;
    }
    if (json.deviationFlag) {
      setStatusMsg(`${successMsg} Warning: Price exceeds 3x HBP reference and was flagged.`);
    } else {
      setStatusMsg(successMsg);
    }
    await loadPortal();
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-72 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  const pendingAlerts =
    data?.alerts.filter(
      (a) => a.target_status === "pending" && a.alert_status === "open"
    ) ?? [];
  const pendingAppts =
    data?.appointments.filter((ap) => ap.status === "pending") ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
        <span>
          Prototype Hospital Portal — Demo Simulation Only. Verified edits update the Hospital-verified / Hospital-reported badges.
        </span>
      </div>

      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-200 bg-white p-6 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              {data?.facility?.provenance === "hospital_verified"
                ? "Hospital-verified"
                : data?.facility?.provenance ?? "Portal"}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {data?.user.email}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {data?.facility?.name_display || "Hospital Portal"}
          </h1>
          <p className="text-xs text-slate-600">
            ID: <span className="font-mono">{data?.facility?.id}</span> ·{" "}
            {formatFreshness(data?.availability?.updated_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-brand-700" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
            <span>{soundEnabled ? "Alert Sound On" : "Muted"}</span>
          </button>
          <button
            type="button"
            onClick={loadPortal}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
          {statusMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["overview", "Overview & Beds", Activity],
            ["partner", "Patient Leads & Partner", Handshake],
            ["inbox", `Emergency Inbox (${pendingAlerts.length})`, Ambulance],
            ["profile", "Profile & Doctors", Building2],
            ["prices", "Price Editor", IndianRupee],
            ["analytics", "Hospital Analytics", BarChart3],
            ["subscription", "Subscription (Mock)", CreditCard],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              tab === id
                ? "bg-brand-700 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-brand-50"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === "partner" && <PortalPartnerPanel />}

      {/* 1. OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Live Pending Alerts</p>
              <p className="mt-1 text-2xl font-extrabold text-red-600">{pendingAlerts.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">ER Status</p>
              <p className="mt-1 text-2xl font-extrabold uppercase text-brand-700">
                {data?.availability?.er_status ?? "open"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Free ICU / General</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {data?.availability?.icu_beds_free ?? 0} / {data?.availability?.general_beds_free ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Pending Appointments</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">{pendingAppts.length}</p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* ER Status & Bed Availability Form */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <BedDouble className="h-4 w-4 text-brand-700" />
                  <span>ER &amp; Bed Availability</span>
                </h2>
                <span className="text-[11px] font-semibold text-slate-500">
                  {formatFreshness(data?.availability?.updated_at)}
                </span>
              </div>

              <div className="flex gap-2">
                {(["open", "busy", "diverted"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setErStatus(st)}
                    className={`flex-1 rounded-xl py-2 text-xs font-bold uppercase ${
                      erStatus === st
                        ? st === "open"
                          ? "bg-emerald-600 text-white"
                          : st === "busy"
                          ? "bg-amber-500 text-white"
                          : "bg-red-600 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-semibold text-slate-700">
                  <span>ICU Beds Free</span>
                  <input
                    type="number"
                    min={0}
                    value={icuBeds}
                    onChange={(e) => setIcuBeds(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs font-semibold text-slate-700">
                  <span>General Beds Free</span>
                  <input
                    type="number"
                    min={0}
                    value={genBeds}
                    onChange={(e) => setGenBeds(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() =>
                  mutatePortal(
                    {
                      action: "update_availability",
                      icuBedsFree: Number(icuBeds),
                      generalBedsFree: Number(genBeds),
                      erStatus,
                    },
                    "Updated live ER status and bed count."
                  )
                }
                className="min-h-[44px] w-full rounded-xl bg-brand-700 px-4 text-xs font-bold text-white"
              >
                Save Live Availability
              </button>
            </section>

            {/* Appointment Requests */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <CalendarClock className="h-4 w-4 text-brand-700" />
                <span>Appointment Requests ({data?.appointments.length ?? 0})</span>
              </h2>
              {data?.appointments.length === 0 ? (
                <p className="text-xs text-slate-500">No appointment requests yet.</p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {data?.appointments.map((ap) => (
                    <div
                      key={ap.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2"
                    >
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>
                          {ap.patient_name} ({ap.specialty})
                        </span>
                        <span className="uppercase text-brand-700">{ap.status}</span>
                      </div>
                      <p className="text-slate-600">
                        Phone: {ap.phone} · Preferred: {ap.preferred_time}
                      </p>
                      {ap.status === "pending" && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              mutatePortal(
                                {
                                  action: "update_appointment",
                                  appointmentId: ap.id,
                                  status: "confirmed",
                                },
                                `Confirmed appointment #${ap.id}.`
                              )
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              mutatePortal(
                                {
                                  action: "update_appointment",
                                  appointmentId: ap.id,
                                  status: "declined",
                                },
                                `Declined appointment #${ap.id}.`
                              )
                            }
                            className="rounded-lg border border-red-200 bg-white px-3 py-1 font-bold text-red-700"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* 2. EMERGENCY INBOX */}
      {tab === "inbox" && (
        <section className="space-y-4">
          {data?.alerts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-600">
              No incoming emergency alerts targeted to your hospital yet.
            </div>
          ) : (
            data?.alerts.map((a) => {
              const isLiveOpen =
                a.target_status === "pending" && a.alert_status === "open";
              const minsLeft = Math.max(
                0,
                Math.ceil((new Date(a.expires_at).getTime() - Date.now()) / 60_000)
              );
              const reasonVal = declineReasons[a.alert_id] || "no beds";
              return (
                <div
                  key={a.alert_id}
                  className={`rounded-2xl border p-5 shadow-sm space-y-3 ${
                    isLiveOpen
                      ? "border-red-400 bg-red-50/40"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-extrabold uppercase text-white">
                        {a.condition_type}
                      </span>
                      <span className="text-xs font-bold text-slate-700">
                        {a.distance_km} km away
                      </span>
                      {isLiveOpen && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                          <Clock className="h-3 w-3" /> {minsLeft} min left
                        </span>
                      )}
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-700">
                      Target: {a.target_status} · Alert: {a.alert_status}
                    </span>
                  </div>

                  {a.notes_short && (
                    <p className="text-sm font-medium text-slate-800">{a.notes_short}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    {a.contact_phone?.trim() ? (
                      <a
                        href={`tel:${a.contact_phone}`}
                        className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline"
                      >
                        <PhoneCall className="h-3.5 w-3.5" /> {a.contact_phone}
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-100/70 px-2 py-0.5 text-[11px] font-bold text-red-800">
                        Location-only ambulance dispatch
                      </span>
                    )}
                    <a
                      href={`https://www.google.com/maps?q=${a.lat},${a.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline"
                    >
                      <MapPin className="h-3.5 w-3.5" /> Patient Pin ({a.lat.toFixed(3)}, {a.lng.toFixed(3)})
                    </a>
                  </div>

                  {isLiveOpen && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-red-200/70">
                      <button
                        type="button"
                        onClick={() =>
                          mutatePortal(
                            { action: "accept_alert", alertId: a.alert_id },
                            "Emergency alert accepted! Other hospitals have been marked expired."
                          )
                        }
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Accept Patient
                      </button>

                      <select
                        value={reasonVal}
                        onChange={(e) =>
                          setDeclineReasons((prev) => ({
                            ...prev,
                            [a.alert_id]: e.target.value,
                          }))
                        }
                        className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                      >
                        <option value="no beds">Decline reason: No beds</option>
                        <option value="no specialist">Decline reason: No specialist</option>
                        <option value="diverted">Decline reason: Diverted</option>
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          mutatePortal(
                            {
                              action: "decline_alert",
                              alertId: a.alert_id,
                              reason: reasonVal,
                            },
                            `Declined alert (${reasonVal}).`
                          )
                        }
                        className="min-h-[42px] rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      )}

      {/* 3. PROFILE & DOCTORS */}
      {tab === "profile" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Facility Contact &amp; Verified Services
            </h2>
            <div className="space-y-3">
              <input
                type="text"
                value={facPhone}
                onChange={(e) => setFacPhone(e.target.value)}
                placeholder="Official Helpline Phone"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
              />
              <input
                type="text"
                value={facWebsite}
                onChange={(e) => setFacWebsite(e.target.value)}
                placeholder="Website URL"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
              />
              <button
                type="button"
                onClick={() =>
                  mutatePortal(
                    { action: "update_profile", phone: facPhone, website: facWebsite },
                    "Updated contact details with Hospital-verified badge."
                  )
                }
                className="min-h-[42px] rounded-xl bg-brand-700 px-4 text-xs font-bold text-white"
              >
                Save Contact Profile
              </button>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-bold text-slate-700">Services</p>
              <div className="flex flex-wrap gap-2">
                {(data?.services ?? []).map((s) => (
                  <button
                    key={s.service}
                    type="button"
                    onClick={() =>
                      mutatePortal(
                        {
                          action: "update_profile",
                          toggleService: s.service,
                          toggleAvailable: !s.available,
                        },
                        `Toggled ${s.service} to ${!s.available}.`
                      )
                    }
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      s.available
                        ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-300"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {s.service}: {s.available ? "Yes" : "No/Unknown"}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Stethoscope className="h-4 w-4 text-brand-700" />
              <span>Doctors (Demo Profiles Only)</span>
            </h2>
            <div className="max-h-56 space-y-2 overflow-y-auto">
              {(data?.doctors ?? []).map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {d.display_name}{" "}
                      <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        Demo profile
                      </span>
                    </p>
                    <p className="text-slate-600">
                      {d.specialty} · {d.qualification}
                    </p>
                  </div>
                  <span className="font-bold text-brand-700">
                    {formatInr(d.consultation_fee)}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="Dr. X. Surname"
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs"
              />
              <input
                type="text"
                value={docSpec}
                onChange={(e) => setDocSpec(e.target.value)}
                placeholder="Specialty"
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs"
              />
              <input
                type="number"
                value={docFee}
                onChange={(e) => setDocFee(e.target.value)}
                placeholder="Fee INR"
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                mutatePortal(
                  {
                    action: "add_portal_demo_doctor",
                    displayName: docName,
                    specialty: docSpec,
                    fee: Number(docFee),
                  },
                  `Added demo doctor ${docName}.`
                )
              }
              className="min-h-[40px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white"
            >
              Add Demo Doctor
            </button>
          </section>
        </div>
      )}

      {/* 4. PRICE EDITOR */}
      {tab === "prices" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Hospital-Reported Procedure Prices
            </h2>
            <p className="text-xs text-slate-600">
              Overrides feed /cost and /compare with a &ldquo;Hospital-reported&rdquo; badge. Prices exceeding 3x HBP reference are automatically flagged.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-5">
            <select
              value={procId}
              onChange={(e) => setProcId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs sm:col-span-2"
            >
              {(data?.treatments ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} (Base: {formatInr(t.base_price)})
                </option>
              ))}
            </select>
            <select
              value={roomType}
              onChange={(e) => setRoomType(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            >
              <option value="general">General</option>
              <option value="semi-private">Semi-private</option>
              <option value="private">Private</option>
            </select>
            <input
              type="number"
              value={priceLow}
              onChange={(e) => setPriceLow(e.target.value)}
              placeholder="Low INR"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
            <input
              type="number"
              value={priceHigh}
              onChange={(e) => setPriceHigh(e.target.value)}
              placeholder="High INR"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              mutatePortal(
                {
                  action: "upsert_price_override",
                  procedureId: procId,
                  roomType,
                  priceLow: Number(priceLow),
                  priceHigh: Number(priceHigh),
                },
                "Saved Hospital-reported price override."
              )
            }
            className="min-h-[42px] rounded-xl bg-brand-700 px-5 text-xs font-bold text-white"
          >
            Save Hospital-Reported Price
          </button>

          {data?.priceOverrides.length ? (
            <div className="space-y-2">
              {data.priceOverrides.map((o) => (
                <div
                  key={`${o.procedure_id}-${o.room_type}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {o.procedure_name} ({o.room_type})
                    </p>
                    <p className="text-slate-600">
                      Reported: {formatInr(o.price_low)} – {formatInr(o.price_high)} · HBP ref:{" "}
                      {o.hbp_reference ? formatInr(o.hbp_reference) : "N/A"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-brand-700 ring-1 ring-brand-200">
                      Hospital-reported
                    </span>
                    {o.deviation_flag && (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-bold text-red-800">
                        &gt;3x HBP Warning
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      )}

      {/* 5. ANALYTICS */}
      {tab === "analytics" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            {[
              ["Profile Views", data?.analytics.events.profile_view ?? 0],
              ["Search Impressions", data?.analytics.events.search_impression ?? 0],
              ["Compare Selections", data?.analytics.events.compare_select ?? 0],
              ["Appointment Requests", data?.analytics.events.appointment_request ?? 0],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="text-xs font-semibold text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-extrabold text-brand-700">{val}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Your Price vs Tier-Matched Median (Non-Personal Aggregate)
            </h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.analytics.priceComparison ?? []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="yourPrice" name="Your Price (INR)" fill="#275636" />
                  <Bar dataKey="tierMedian" name="Tier Median (INR)" fill="#94A3B8" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* 6. SUBSCRIPTION (MOCK) */}
      {tab === "subscription" && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950">
            Mock Billing &amp; Tiers (Demo Only — No Payment Collected). Sponsored placement NEVER alters recommendation scores and is always clearly labelled.
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                name: "Free",
                price: "INR 0 / mo",
                features: [
                  "Hospital-verified badge",
                  "Live ER & bed availability status",
                  "Emergency inbox participation",
                ],
              },
              {
                name: "Pro (Demo)",
                price: "INR 4,999 / mo",
                features: [
                  "Everything in Free",
                  "Hospital-reported procedure pricing",
                  "Aggregated analytics & median charts",
                ],
              },
              {
                name: "Enterprise (Demo)",
                price: "INR 14,999 / mo",
                features: [
                  "Multi-branch facility management",
                  "Appointment inbox SLA tools",
                  "Labelled featured directory card (never alters scores)",
                ],
              },
            ].map((tier) => (
              <div
                key={tier.name}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
              >
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-slate-900">{tier.name}</h3>
                  <p className="text-xl font-extrabold text-brand-700">{tier.price}</p>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {tier.features.map((f) => (
                      <li key={f}>• {f}</li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setStatusMsg(`Demo preview only: ${tier.name} tier selected (no billing).`)
                  }
                  className="min-h-[40px] rounded-xl border border-brand-700 px-4 py-2 text-xs font-bold text-brand-700 hover:bg-brand-50"
                >
                  Select Demo Plan
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
