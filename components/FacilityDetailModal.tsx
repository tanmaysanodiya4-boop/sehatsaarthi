"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Flag,
  HelpCircle,
  IndianRupee,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  X,
} from "lucide-react";
import { FollowupTag, OfferTag, PatientRating, TrustedTag } from "@/components/TrustedPartner";
import type { PremiumOffer, RatingSummary } from "@/lib/business";
import { useLang } from "@/lib/i18n";
import { countFacilityEvent } from "@/lib/facilityEvents";
import { formatInr } from "@/components/CostCharts";

interface QualityComponent {
  key: string;
  earned: number;
  max: number;
  status: string;
}

interface DoctorItem {
  id: string;
  display_name: string;
  gender: string;
  specialty: string;
  qualification: string;
  experience_years: number;
  languages: string[];
  consultation_fee: number;
  is_demo: boolean;
  role: string;
  opd_schedule: string | null;
}

interface ServiceItem {
  service: string;
  available: boolean | null;
  provenance: string;
  notes?: string | null;
}

interface PriceItem {
  procedure_id: string;
  procedure_name: string;
  specialty: string;
  room_type: string;
  price_low: number;
  price_mid: number;
  price_high: number;
  hbp_reference: number;
  provenance: string;
}

interface DetailResponse {
  mode: "live" | "offline";
  facility: {
    id: string;
    name_display?: string;
    name?: string;
    facility_type?: string;
    care_level?: number;
    district_name?: string;
    city_name?: string | null;
    provenance?: string;
    confidence?: number;
    quality_index?: number | null;
    quality_confidence?: number | null;
    quality_components?: QualityComponent[];
    pmjay_empanelled?: boolean | null;
    nabh_status?: string | null;
    demo_rating?: number | null;
    demo_rating_count?: number | null;
    address?: string | null;
    phone?: string | null;
  };
  services: ServiceItem[];
  departments: Array<{ specialty: string; fee_min: number | null; fee_max: number | null }>;
  doctors: DoctorItem[];
  prices: PriceItem[];
}

export function FacilityDetailModal({
  facilityId,
  facilityName,
  treatment,
  onRequest,
  partner,
  rating,
  onClose,
}: {
  facilityId: string;
  facilityName: string;
  /** The treatment the user came for, so its cost is one tap away. */
  treatment?: { id: string; name: string };
  /** Set for partner hospitals, which take appointment requests in the app. */
  onRequest?: () => void;
  partner?: { trusted: boolean; is_demo: boolean; offer: PremiumOffer | null; followupPct: number | null };
  /** From patients who visited, not the demo rating. */
  rating?: RatingSummary;
  onClose: () => void;
}) {
  const { lang } = useLang();
  const [data, setData] = useState<DetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview" | "doctors" | "prices" | "report">("overview");

  // D6 Report form state
  const [reportField, setReportField] = useState("phone");
  const [reportMsg, setReportMsg] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportOutcome, setReportOutcome] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    countFacilityEvent("profile_view", [facilityId]);
    fetch(`/api/facilities/${encodeURIComponent(facilityId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: DetailResponse | null) => {
        if (active) {
          setData(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [facilityId]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportMsg.trim() || submittingReport) return;
    setSubmittingReport(true);
    setReportOutcome(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facilityId,
          field: reportField,
          message: reportMsg.trim(),
        }),
      });
      const json = await res.json();
      if (json.saved) {
        setReportOutcome(
          lang === "hi"
            ? "धन्यवाद! आपकी रिपोर्ट समीक्षा कतार में जोड़ दी गई है।"
            : "Submitted! Your correction report is queued in the Admin review panel."
        );
        setReportMsg("");
      } else {
        setReportOutcome(
          json.offlineNote ||
            json.error ||
            "Unable to save report right now."
        );
      }
    } catch {
      setReportOutcome("Network error submitting report.");
    } finally {
      setSubmittingReport(false);
    }
  };

  const fac = data?.facility;
  const knownServices = (data?.services ?? []).filter((s) => s.available === true);
  const unknownServices = (data?.services ?? []).filter((s) => s.available === null);

  // Drawn on <body>: the page has moving parts, and "fixed" inside those would slide off screen.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="facility-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs sm:p-6"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 p-4 sm:p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {fac?.provenance && (
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-brand-700 ring-1 ring-brand-200">
                  {fac.provenance}
                </span>
              )}
              {partner?.trusted && <TrustedTag hi={lang === "hi"} demo={partner.is_demo} />}
              {rating && <PatientRating rating={rating} hi={lang === "hi"} />}
              {partner?.offer && <OfferTag offer={partner.offer} hi={lang === "hi"} />}
              {typeof partner?.followupPct === "number" && <FollowupTag pct={partner.followupPct} hi={lang === "hi"} />}
              {typeof fac?.care_level === "number" && (
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                  Care Level {fac.care_level}
                </span>
              )}
              {fac?.quality_index !== null && fac?.quality_index !== undefined && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                  Quality Index {fac.quality_index}/100 (Modeled)
                </span>
              )}
            </div>
            <h2
              id="facility-modal-title"
              className="mt-2 text-lg font-bold text-slate-900 sm:text-xl"
            >
              {fac?.name_display || fac?.name || facilityName || (lang === "hi" ? "अस्पताल खुल रहा है…" : "Opening hospital…")}
            </h2>
            {(fac?.district_name || fac?.city_name || fac?.address) && (
              <p className="mt-0.5 text-xs text-slate-600">
                {[fac?.city_name, fac?.district_name, fac?.address].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close facility details"
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* What the user can do now */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          {treatment && (
            <Link
              href={`/cost?view=real&treatment=${encodeURIComponent(treatment.id)}&hospital=${encodeURIComponent(facilityId)}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 text-sm font-bold text-white hover:bg-brand-800"
            >
              <IndianRupee className="h-4 w-4" aria-hidden />
              {lang === "hi" ? `खर्च देखें: ${treatment.name}` : `See cost: ${treatment.name}`}
            </Link>
          )}
          {onRequest && (
            <button type="button" onClick={onRequest} className="min-h-[44px] rounded-xl px-3.5 text-sm font-bold text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50">
              {lang === "hi" ? "अपॉइंटमेंट मांगें" : "Request appointment"}
            </button>
          )}
          {fac?.phone ? (
            <a href={`tel:${fac.phone.split(/[;,/]/)[0].replace(/[^\d+]/g, "")}`} className="inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-bold text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50">
              {lang === "hi" ? "कॉल करें" : "Call"} {fac.phone.split(/[;,/]/)[0].trim()}
            </a>
          ) : (
            data && <span className="text-xs text-slate-600">{lang === "hi" ? "फोन नंबर अभी हमारे पास नहीं है" : "We do not have the phone number yet"}</span>
          )}
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([fac?.name_display ?? facilityName, fac?.city_name ?? fac?.district_name].filter(Boolean).join(", "))}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-bold text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50"
          >
            {lang === "hi" ? "रास्ता देखें" : "Directions"}
          </a>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2">
          {(
            [
              ["overview", lang === "hi" ? "गुणवत्ता एवं सेवाएं" : "Quality & Services"],
              [
                "doctors",
                `${lang === "hi" ? "डॉक्टर (डेमो)" : "Doctors"} (${data?.doctors?.length ?? 0})`,
              ],
              [
                "prices",
                `${lang === "hi" ? "अनुमानित शुल्क" : "Modeled Prices"} (${data?.prices?.length ?? 0})`,
              ],
              ["report", lang === "hi" ? "त्रुटि रिपोर्ट करें" : "Report Error"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[38px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                tab === id
                  ? "bg-brand-700 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : tab === "overview" ? (
            <>
              {/* Trust & Verification Statuses */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <p className="font-bold text-slate-500">PM-JAY Empanelment</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {fac?.pmjay_empanelled === true
                      ? "Verified Empanelled"
                      : fac?.pmjay_empanelled === false
                      ? "Verified Not Empanelled"
                      : lang === "hi" ? "अभी पक्का नहीं" : "Not confirmed yet"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <p className="font-bold text-slate-500">NABH Accreditation</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {fac?.nabh_status || (lang === "hi" ? "अभी पक्का नहीं" : "Not confirmed yet")}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <p className="font-bold text-slate-500">Data Confidence</p>
                  <p className="mt-1 font-bold text-brand-700">
                    {fac?.quality_confidence !== null && fac?.quality_confidence !== undefined
                      ? `${Math.round(fac.quality_confidence * 100)}%`
                      : fac?.confidence
                      ? `${Math.round(fac.confidence * 100)}%`
                      : "—"}
                  </p>
                </div>
              </div>

              {/* Quality Components Breakdown */}
              {Array.isArray(fac?.quality_components) && fac.quality_components.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-brand-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Quality Index Breakdown (Modeled · Confidence{" "}
                      {fac.quality_confidence !== null && fac.quality_confidence !== undefined
                        ? `${Math.round(fac.quality_confidence * 100)}%`
                        : "—"}
                      )
                    </h3>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {fac.quality_components.map((c) => (
                      <div
                        key={c.key}
                        className="rounded-xl border border-slate-200/80 bg-white p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-700">
                            {c.key.replace(/_/g, " ")}
                          </span>
                          <span className="font-bold text-slate-900">
                            {c.earned}/{c.max}{" "}
                            <span className="text-[10px] font-medium text-slate-500">
                              ({c.status})
                            </span>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Services */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Recorded Services ({knownServices.length} available · {unknownServices.length} unknown)
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {knownServices.map((s) => (
                    <span
                      key={s.service}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{s.service}</span>
                      <span className="text-[10px] opacity-75">({s.provenance})</span>
                    </span>
                  ))}
                  {unknownServices.map((s) => (
                    <span
                      key={s.service}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
                    >
                      <HelpCircle className="h-3 w-3 text-slate-400" />
                      <span>{s.service}: unknown</span>
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : tab === "doctors" ? (
            <div className="space-y-3">
              <div
                role="note"
                className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Demo Profiles Only — Fictional &apos;Dr. X. Surname&apos; entries reflecting staffing patterns by care level.
                </span>
              </div>

              {(data?.doctors ?? []).length === 0 ? (
                <p className="text-sm text-slate-600">
                  No doctor roster loaded for offline fallback entry.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data?.doctors.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-bold text-slate-900 text-sm">
                          <UserCheck className="h-4 w-4 text-brand-700" />
                          {doc.display_name}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          Demo profile
                        </span>
                      </div>
                      <p className="font-semibold text-brand-700">
                        <Stethoscope className="mr-1 inline h-3.5 w-3.5" />
                        {doc.specialty} · {doc.qualification}
                      </p>
                      <p className="text-slate-600">
                        {doc.experience_years} yrs exp · {doc.languages.join(", ")}
                      </p>
                      <div className="flex items-center justify-between pt-1 text-slate-700 font-semibold">
                        <span>{doc.opd_schedule || "Mon–Sat OPD"}</span>
                        <span>
                          {doc.consultation_fee === 0
                            ? "Govt OPD Receipt"
                            : formatInr(doc.consultation_fee)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === "prices" ? (
            <div className="space-y-3">
              <div
                role="note"
                className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900"
              >
                <IndianRupee className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Modeled Estimates Only (not a binding hospital quote). Official HBP references are shown alongside.
                </span>
              </div>

              {(data?.prices ?? []).length === 0 ? (
                <p className="text-sm text-slate-600">
                  Run Cost Estimator for procedure benchmarks at this facility.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 font-bold text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Procedure</th>
                        <th className="px-3 py-2">Room</th>
                        <th className="px-3 py-2 text-right">Modeled Range</th>
                        <th className="px-3 py-2 text-right">HBP Ref</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data?.prices.map((p, idx) => (
                        <tr key={`${p.procedure_id}-${p.room_type}-${idx}`}>
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {p.procedure_name}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{p.room_type}</td>
                          <td className="px-3 py-2 text-right font-bold text-brand-700">
                            {formatInr(p.price_low)} – {formatInr(p.price_high)}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-600">
                            {formatInr(p.hbp_reference)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmitReport} className="space-y-4">
              <div className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-xs text-brand-950">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                <span>
                  Notice a wrong phone number, closed facility, missing ICU/Blood Bank tag, or outdated price? Report it directly to the review queue (no login needed).
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Field to correct
                </label>
                <select
                  value={reportField}
                  onChange={(e) => setReportField(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                >
                  <option value="phone">Phone number</option>
                  <option value="location">Coordinates / Address</option>
                  <option value="services">ICU / Emergency / Blood Bank availability</option>
                  <option value="pmjay_empanelment">PM-JAY / NABH verification</option>
                  <option value="pricing">Procedure price accuracy</option>
                  <option value="other">Other facility info</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  What needs correction?
                </label>
                <textarea
                  rows={3}
                  value={reportMsg}
                  onChange={(e) => setReportMsg(e.target.value)}
                  placeholder="Describe the updated detail (e.g. Correct helpline is 0755-..., or emergency ward is 24x7)..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-brand-700 focus:bg-white"
                  required
                />
              </div>

              {reportOutcome && (
                <p className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                  {reportOutcome}
                </p>
              )}

              <button
                type="submit"
                disabled={submittingReport}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50"
              >
                <Flag className="h-4 w-4" />
                <span>{submittingReport ? "Submitting..." : "Submit Report"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
