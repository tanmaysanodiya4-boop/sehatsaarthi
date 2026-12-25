"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ambulance,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileHeart,
  LogOut,
  ShieldCheck,
  Trash2,
  UploadCloud,
  User,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useAppointments } from "@/lib/appointments";
import { formatInr } from "@/components/CostCharts";
import { PremiumMember, ProBadge } from "@/components/PremiumMember";
import { usePremium } from "@/lib/usePremium";

interface AccountPayload {
  user: {
    id: string;
    email: string;
    role: "patient" | "hospital_staff" | "admin";
    fullName: string;
    phone: string | null;
    facilityId: string | null;
    facilityName: string | null;
  };
  plans: Array<{
    id: string;
    treatment_id: string;
    treatment_name: string;
    hospital_name: string | null;
    city: string;
    room_type: string;
    budget: number;
    target_date: string | null;
  }>;
  incomplete?: boolean;
  reports: Array<{
    id: string;
    title: string;
    top_specialty: string | null;
    has_critical: boolean;
    created_at: string;
    parsed_items: Array<{ normalizedName: string; value: number; unit: string }>;
  }>;
  alerts: Array<{
    id: string;
    condition_type: string;
    status: string;
    accepted_facility_name: string | null;
    created_at: string;
  }>;
  appointments: Array<{
    id: string;
    facility_name: string | null;
    specialty: string;
    preferred_time: string;
    status: string;
  }>;
}

export default function AccountPage() {
  const { lang } = useLang();
  const router = useRouter();
  const { isPremium } = usePremium();
  const { appointments: localPlans } = useAppointments();

  const [data, setData] = useState<AccountPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [migrateConsent, setMigrateConsent] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/account");
      if (res.status === 401) {
        router.push("/login?next=/account");
        return;
      }
      if (!res.ok) throw new Error("account load failed");
      const json = (await res.json()) as AccountPayload;
      setData(json);
      if (json.incomplete) {
        setErrorMsg(
          lang === "hi"
            ? "कुछ जानकारी नहीं खुली। पेज फिर से खोलें। आपका डेटा सुरक्षित है।"
            : "Some of your data could not be loaded. Please reload the page. Your data is safe."
        );
      }
    } catch {
      setErrorMsg(
        lang === "hi"
          ? "खाता विवरण लोड करने में समस्या आई।"
          : "Could not load account data."
      );
    } finally {
      setLoading(false);
    }
  }, [lang, router]);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  const handleMigratePlans = async () => {
    if (!migrateConsent || localPlans.length === 0) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "migrate_guest_plans",
        consentGiven: true,
        plans: localPlans,
      }),
    });
    const json = (await res.json()) as { ok?: boolean; migrated?: number; error?: string };
    if (!res.ok || !json.ok) {
      setErrorMsg(json.error || "Migration failed.");
      return;
    }
    setStatusMsg(
      lang === "hi"
        ? `${json.migrated ?? 0} गेस्ट हेल्थ प्लान आपके खाते में सिंक किए गए।`
        : `Migrated ${json.migrated ?? 0} guest plan(s) to your account.`
    );
    await loadAccount();
  };

  const handleDeleteSavedReport = async (reportId: string) => {
    const res = await fetch(`/api/patient-reports?id=${encodeURIComponent(reportId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadAccount();
    }
  };

  const handleLogoutEverywhere = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ everywhere: true }),
    });
    window.location.assign("/login");
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    const res = await fetch("/api/account", { method: "DELETE" }).catch(() => null);
    if (res?.ok) {
      window.location.assign("/");
      return;
    }
    setDeleting(false);
    setErrorMsg(
      lang === "hi"
        ? "खाता पूरा नहीं हट सका। कृपया फिर से कोशिश करें।"
        : "The account could not be fully deleted. Please try again."
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Profile Header */}
      {data?.user && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-700 text-white">
              <User className="h-6 w-6" />
            </div>
            <div>
              <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl">
                {data.user.fullName || data.user.email}
                {isPremium && <ProBadge />}
              </h1>
              <p className="text-xs text-slate-600">
                {data.user.email} ·{" "}
                <span className="font-bold text-brand-700">
                  {
                    {
                      patient: lang === "hi" ? "मरीज़" : "Patient",
                      hospital_staff: lang === "hi" ? "अस्पताल स्टाफ़" : "Hospital staff",
                      admin: lang === "hi" ? "एडमिन" : "Admin",
                    }[data.user.role]
                  }
                </span>
                {data.user.facilityName ? ` · ${data.user.facilityName}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {data.user.role === "admin" && (
              <Link
                href="/admin"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Admin Panel</span>
              </Link>
            )}
            {data.user.role === "hospital_staff" && (
              <Link
                href="/portal"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white"
              >
                <span>Hospital Portal</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogoutEverywhere}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
              <span>{lang === "hi" ? "सभी जगह से साइन आउट" : "Sign out everywhere"}</span>
            </button>
          </div>
        </section>
      )}

      <PremiumMember hi={lang === "hi"} />

      {/* Explicit Consent Migration Banner for Guest LocalStorage Plans */}
      {localPlans.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50/60 p-5">
          <div className="flex items-start gap-2.5 text-sm font-bold text-slate-900">
            <UploadCloud className="mt-0.5 h-5 w-5 text-brand-700" />
            <div>
              <p>
                {lang === "hi"
                  ? `इस ब्राउज़र में ${localPlans.length} गेस्ट हेल्थ प्लान मिले हैं`
                  : `Found ${localPlans.length} guest Health Plan(s) stored in this browser`}
              </p>
              <p className="mt-0.5 text-xs font-normal text-slate-700">
                {lang === "hi"
                  ? "बिना आपकी स्पष्ट अनुमति के ब्राउज़र का डेटा सर्वर पर नहीं भेजा जाता।"
                  : "Local guest data is never uploaded automatically without your explicit consent."}
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={migrateConsent}
              onChange={(e) => setMigrateConsent(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-700"
            />
            <span>
              {lang === "hi"
                ? "हाँ, मेरे स्थानीय गेस्ट हेल्थ प्लान को मेरे खाते में सिंक करें।"
                : "Yes, migrate my local browser guest plans to my synced account."}
            </span>
          </label>

          <button
            type="button"
            disabled={!migrateConsent}
            onClick={handleMigratePlans}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
          >
            {lang === "hi" ? "खाते में सिंक करें" : "Migrate Plans to Account"}
          </button>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Synced Plans */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ClipboardList className="h-4 w-4 text-brand-700" />
              <span>{lang === "hi" ? "सिंक किए गए हेल्थ प्लान" : "Saved Account Plans"}</span>
            </h2>
            <Link href="/appointments" className="text-xs font-semibold text-brand-700 hover:underline">
              {lang === "hi" ? "अपॉइंटमेंट्स खोलें" : "Open /appointments"}
            </Link>
          </div>
          {data?.plans.length === 0 ? (
            <p className="text-xs text-slate-500">
              {lang === "hi" ? "कोई सिंक किया हुआ प्लान नहीं।" : "No synced account plans yet."}
            </p>
          ) : (
            <div className="space-y-2">
              {data?.plans.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-bold text-slate-900">{p.treatment_name}</p>
                  <p className="text-slate-600">
                    {p.hospital_name || p.city} · Budget: {formatInr(p.budget)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Opt-In Saved Lab Reports */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <FileHeart className="h-4 w-4 text-brand-700" />
              <span>{lang === "hi" ? "सहेजी गई लैब रिपोर्ट (केवल मान)" : "Saved Lab Reports (Values Only)"}</span>
            </h2>
            <Link href="/scan?mode=report" className="text-xs font-semibold text-brand-700 hover:underline">
              {lang === "hi" ? "स्कैन टूल खोलें" : "Open /scan"}
            </Link>
          </div>
          {data?.reports.length === 0 ? (
            <p className="text-xs text-slate-500">
              {lang === "hi"
                ? "कोई रिपोर्ट सहेजी नहीं गई है। /scan में विकल्प चुनने पर ही सहेजी जाती है।"
                : "No reports saved. Reports are saved only when you opt in on /scan."}
            </p>
          ) : (
            <div className="space-y-2">
              {data?.reports.map((r) => (
                <div
                  key={r.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{r.title}</p>
                    <p className="text-slate-600">
                      {r.top_specialty || "General Medicine"} ·{" "}
                      {new Date(r.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSavedReport(r.id)}
                    aria-label="Delete saved report"
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Emergency Alert History */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Ambulance className="h-4 w-4 text-red-600" />
              <span>{lang === "hi" ? "आपातकालीन अलर्ट इतिहास" : "Emergency Alert History"}</span>
            </h2>
            <Link href="/emergency" className="text-xs font-semibold text-red-600 hover:underline">
              {lang === "hi" ? "नया अलर्ट" : "Open /emergency"}
            </Link>
          </div>
          {data?.alerts.length === 0 ? (
            <p className="text-xs text-slate-500">
              {lang === "hi" ? "अभी कोई आपातकालीन अलर्ट नहीं।" : "No emergency alerts sent."}
            </p>
          ) : (
            <div className="space-y-2">
              {data?.alerts.map((a) => (
                <Link
                  key={a.id}
                  href={`/emergency/${a.id}`}
                  className="block rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs hover:border-brand-700"
                >
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span className="capitalize">{a.condition_type}</span>
                    <span className="uppercase text-brand-700">{a.status}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600">
                    {a.accepted_facility_name || new Date(a.created_at).toLocaleString()}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Appointment Requests */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <CalendarClock className="h-4 w-4 text-brand-700" />
            <span>{lang === "hi" ? "अपॉइंटमेंट अनुरोध" : "Appointment Requests"}</span>
          </h2>
          {data?.appointments.length === 0 ? (
            <p className="text-xs text-slate-500">
              {lang === "hi" ? "कोई अपॉइंटमेंट अनुरोध नहीं।" : "No appointment requests yet."}
            </p>
          ) : (
            <div className="space-y-2">
              {data?.appointments.map((ap) => (
                <div key={ap.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{ap.facility_name || "Hospital"}</span>
                    <span className="uppercase text-brand-700">{ap.status}</span>
                  </div>
                  <p className="text-slate-600">
                    {ap.specialty} · {ap.preferred_time}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Delete Account & Data */}
      <section className="rounded-2xl border border-red-200 bg-red-50/70 p-5 space-y-3">
        <h2 className="text-sm font-bold text-red-900">
          {lang === "hi" ? "खतरा क्षेत्र — खाता और डेटा हटाएं" : "Danger Zone — Delete Account & Data"}
        </h2>
        <p className="text-xs text-red-800">
          {lang === "hi"
            ? "यह आपके लॉगिन खाते, प्रोफ़ाइल, सिंक किए गए प्लान और सहेजी गई रिपोर्ट मानों को स्थायी रूप से हटा देगा।"
            : "Permanently deletes your login account, profile, synced plans, and any opt-in saved lab report values."}
        </p>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-4 w-4" />
            <span>{lang === "hi" ? "मेरा खाता और डेटा हटाएं" : "Delete my account and data"}</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="disabled:opacity-60 min-h-[40px] rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white"
            >
              {lang === "hi" ? "हाँ, स्थायी रूप से हटाएं" : "Yes, permanently delete everything"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              {lang === "hi" ? "रद्द करें" : "Cancel"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
