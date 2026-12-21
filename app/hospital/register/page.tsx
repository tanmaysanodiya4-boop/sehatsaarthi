"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useLang } from "@/lib/i18n";

interface FacilityOption {
  id: string;
  name_display: string;
  city_name: string | null;
  district_name: string | null;
  facility_type: string;
  provenance: string;
}

interface ClaimItem {
  id: string;
  facility_id: string;
  facility_name: string | null;
  registration_no: string;
  contact_phone: string;
  status: string;
  note: string | null;
  created_at: string;
}

export default function HospitalRegisterPage() {
  const { lang } = useLang();

  const [query, setQuery] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [myClaims, setMyClaims] = useState<ClaimItem[]>([]);
  const [selectedFacilityId, setSelectedFacilityId] = useState("");
  const [registrationNo, setRegistrationNo] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFacilitiesAndClaims = useCallback(async (searchText: string) => {
    try {
      const res = await fetch(
        `/api/hospital/claim?q=${encodeURIComponent(searchText)}`
      );
      const json = await res.json();
      setAuthenticated(Boolean(json.authenticated));
      setUserRole(json.user?.role ?? null);
      setFacilities(json.facilities ?? []);
      setMyClaims(json.myClaims ?? []);
    } catch {
      setErrorMsg(
        lang === "hi"
          ? "अस्पताल सूची लोड नहीं हो सकी।"
          : "Unable to load facility directory."
      );
    }
  }, [lang]);

  useEffect(() => {
    loadFacilitiesAndClaims("");
  }, [loadFacilitiesAndClaims]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authenticated || loading) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/hospital/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facilityId: selectedFacilityId,
          registrationNo,
          contactPhone,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || "Unable to submit claim.");
        return;
      }
      setStatusMsg(
        lang === "hi"
          ? "आपका दावा एडमिन समीक्षा कतार (/admin/claims) में भेज दिया गया है।"
          : "Claim submitted! It is now pending admin review in /admin/claims."
      );
      setRegistrationNo("");
      setContactPhone("");
      await loadFacilitiesAndClaims(query);
    } catch {
      setErrorMsg("Network error submitting claim.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
        {lang === "hi"
          ? "डेमो ऑनबोर्डिंग: पंजीकरण संख्या केवल प्रदर्शन (demo) के लिए दर्ज की जाती है और आधिकारिक सत्यापन नहीं करती।"
          : "Demo onboarding workflow: Registration numbers are stored for admin demo review and are not externally verified."}
      </div>

      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-brand-700">
            <Building2 className="h-4 w-4" />
            <span>
              {lang === "hi" ? "अस्पताल पोर्टल ऑनबोर्डिंग" : "Hospital Listing Onboarding"}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            {lang === "hi" ? "अपना अस्पताल लिस्टिंग दावा करें" : "Claim Your Hospital Listing"}
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            {lang === "hi"
              ? "एडमिन स्वीकृति के बाद आपका खाता Hospital Staff बन जाएगा और अस्पताल पर 'Hospital-verified' बैज दिखेगा।"
              : "Once approved by an admin, your account gains Hospital Portal (/portal) access and displays the 'Hospital-verified' provenance badge."}
          </p>
        </div>

        {userRole === "hospital_staff" && (
          <Link
            href="/portal"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{lang === "hi" ? "अस्पताल पोर्टल खोलें" : "Open Hospital Portal"}</span>
          </Link>
        )}
      </header>

      {!authenticated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 p-4 text-xs text-brand-950">
          <span>
            {lang === "hi"
              ? "दावा जमा करने के लिए कृपया पहले साइन इन या नया खाता बनाएं।"
              : "Please sign in or create an account before submitting a hospital claim."}
          </span>
          <div className="flex gap-2">
            <Link
              href="/login?next=/hospital/register"
              className="rounded-xl bg-brand-700 px-3.5 py-2 font-bold text-white"
            >
              {lang === "hi" ? "साइन इन" : "Sign in"}
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-brand-300 bg-white px-3.5 py-2 font-bold text-brand-700"
            >
              {lang === "hi" ? "खाता बनाएं" : "Sign up"}
            </Link>
          </div>
        </div>
      )}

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

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Step 1: Search & Select Facility */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
          <h2 className="text-base font-bold text-slate-900">
            {lang === "hi" ? "1. अपना अस्पताल खोजें" : "1. Search Facility (Name or City)"}
          </h2>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadFacilitiesAndClaims(query);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === "hi"
                    ? "अस्पताल का नाम या शहर (भोपाल, इंदौर, विदिशा)..."
                    : "Hospital name or city (Bhopal, Indore, Vidisha)..."
                }
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
            >
              {lang === "hi" ? "खोजें" : "Search"}
            </button>
          </form>

          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {facilities.map((f) => {
              const selected = selectedFacilityId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFacilityId(f.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? "border-brand-700 bg-brand-50/70"
                      : "border-slate-200 bg-slate-50/50 hover:border-brand-300"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {f.name_display}
                    </p>
                    <p className="text-xs text-slate-600">
                      {f.city_name || f.district_name || "MP"} · {f.facility_type}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                    {f.provenance}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2: Claim Submission */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">
            {lang === "hi" ? "2. विवरण जमा करें" : "2. Submit Claim Details"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700 ring-1 ring-slate-200">
              <span className="font-semibold">
                {lang === "hi" ? "चयनित अस्पताल:" : "Selected facility:"}
              </span>{" "}
              {facilities.find((f) => f.id === selectedFacilityId)?.name_display ||
                (lang === "hi" ? "बाएं सूची से चुनें" : "Choose from list")}
            </div>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>
                {lang === "hi"
                  ? "अस्पताल पंजीकरण संख्या (डेमो)"
                  : "Registration Number (Demo)"}
              </span>
              <input
                type="text"
                required
                value={registrationNo}
                onChange={(e) => setRegistrationNo(e.target.value)}
                placeholder="e.g. MP-CEA-2026-114"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-slate-700">
              <span>{lang === "hi" ? "संपर्क फ़ोन" : "Official Contact Phone"}</span>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="9893XXXXXX"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={!authenticated || !selectedFacilityId || loading}
              className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50"
            >
              {loading
                ? lang === "hi"
                  ? "भेजा जा रहा है..."
                  : "Submitting..."
                : lang === "hi"
                ? "दावा जमा करें"
                : "Submit Claim"}
            </button>
          </form>

          {myClaims.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-bold text-slate-700">
                {lang === "hi" ? "आपके दावे" : "Your Submitted Claims"}
              </p>
              {myClaims.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 truncate">
                      {c.facility_name || c.facility_id}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold uppercase text-slate-700 ring-1 ring-slate-200">
                      <Clock className="h-3 w-3 text-brand-700" />
                      {c.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Reg: {c.registration_no}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
