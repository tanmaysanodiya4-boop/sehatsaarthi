"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  IndianRupee,
  Printer,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import ProvenanceBadge from "@/components/ProvenanceBadge";
import type { CityDeepReportPayload } from "@/lib/insightsServer";

const CityFacilityMap = dynamic(() => import("@/components/CityFacilityMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[320px] w-full animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
  ),
});

const SECTIONS = [
  { id: "overview", en: "Overview & Snapshot", hi: "सारांश व स्नैपशॉट" },
  { id: "facilities", en: "Facilities & Map", hi: "सुविधाएं व मानचित्र" },
  { id: "specialties", en: "Specialty Coverage", hi: "विशेषज्ञता कवरेज" },
  { id: "emergency", en: "Emergency Readiness", hi: "आपातकालीन तैयारी" },
  { id: "costs", en: "Procedure Costs vs HBP", hi: "प्रक्रिया लागत बनाम HBP" },
  { id: "quality", en: "Quality & Accreditation", hi: "गुणवत्ता व मान्यता" },
  { id: "doctors", en: "Doctors (Demo Profiles)", hi: "डॉक्टर (डेमो प्रोफ़ाइल)" },
  { id: "gaps", en: "Care Gaps & Travel Cost", hi: "देखभाल अंतराल व यात्रा खर्च" },
  { id: "provenance", en: "Data Quality & Sources", hi: "डेटा गुणवत्ता व स्रोत" },
  { id: "similar", en: "Similar Cities", hi: "समान शहर" },
] as const;

export default function CityDeepReportClient({
  report,
}: {
  report: CityDeepReportPayload;
}) {
  const { lang } = useLang();
  const { city, distances, completeness, specialties, prices, facilities, doctors, careGaps, similarCities, provenanceBreakdown } = report;

  const [openSections, setOpenSections] = useState<Set<string>>(
    () => new Set(["overview", "facilities", "emergency", "gaps"])
  );
  const [facPage, setFacPage] = useState(1);
  const [docPage, setDocPage] = useState(1);
  const PAGE_SIZE = 20;

  // Open hash-targeted section automatically on load/hashchange
  useEffect(() => {
    // Phones start with the overview only. Everything else opens on tap.
    if (window.innerWidth < 768) setOpenSections(new Set(["overview"]));
    const syncHash = () => {
      const h = window.location.hash.replace("#", "");
      if (h && SECTIONS.some((s) => s.id === h)) {
        setOpenSections((prev) => new Set(prev).add(h));
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const toggleSection = (id: string) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setOpenSections(new Set(SECTIONS.map((s) => s.id)));
  const collapseAll = () => setOpenSections(new Set());

  const pagedFacilities = facilities.slice(
    (facPage - 1) * PAGE_SIZE,
    facPage * PAGE_SIZE
  );
  const totalFacPages = Math.max(1, Math.ceil(facilities.length / PAGE_SIZE));

  const pagedDoctors = doctors.slice(
    (docPage - 1) * PAGE_SIZE,
    docPage * PAGE_SIZE
  );
  const totalDocPages = Math.max(1, Math.ceil(doctors.length / PAGE_SIZE));

  const handlePrint = () => {
    expandAll();
    setTimeout(() => window.print(), 150);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Top Breadcrumb + Print Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/insights?cities=${encodeURIComponent(city.slug)}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-800 hover:text-brand-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {lang === "hi" ? "शहर तुलना पर लौटें" : "Back to City Compare"}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {lang === "hi" ? "सभी खोलें" : "Expand all"}
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {lang === "hi" ? "सभी बंद करें" : "Collapse all"}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
          >
            <Printer className="h-3.5 w-3.5" />
            {lang === "hi" ? "प्रिंट / PDF सहेजें" : "Print / Save PDF"}
          </button>
        </div>
      </div>

      {/* Header Hero */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-800">
                HBP Tier {city.tier_label}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                {city.district_name} District
              </span>
              <ProvenanceBadge provenance={city.provenance} />
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              {city.city_name}{" "}
              <span className="text-lg font-normal text-slate-500">
                {lang === "hi" ? "गहन स्वास्थ्य रिपोर्ट" : "City Health Insights"}
              </span>
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              {city.tier_basis ??
                "HBP city tier assignment documented with confidence < 1 where census population was unavailable."}
            </p>
          </div>
          <Link
            href={`/find-care?tab=hospitals&city=${encodeURIComponent(city.city_name)}`}
            className="rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-800 print:hidden"
          >
            {lang === "hi" ? "यहाँ अस्पताल खोजें" : `Browse ${city.city_name} Hospitals`}
          </Link>
        </div>

        {/* Honesty Banner */}
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>{lang === "hi" ? "ईमानदार डेटा नोट:" : "Honesty Note:"}</strong>{" "}
            {lang === "hi"
              ? "सुविधाओं की गिनती केवल मैप किए गए रिकॉर्ड दिखाती है (बेड क्षमता नहीं)। प्रति-व्यक्ति आंकड़े नहीं दिखाए गए हैं।"
              : "Counts reflect mapped OpenStreetMap & derived records, not hospital bed capacity. No per-capita metrics are shown without verified city-boundary population data."}
            {completeness?.limited_map_data && (
              <strong className="ml-1 text-red-700">
                {lang === "hi"
                  ? " · इस शहर के लिए मैप डेटा सीमित है।"
                  : " · Limited map data flagged for this town."}
              </strong>
            )}
          </span>
        </div>
      </div>

      {/* Main layout: Sticky Index + Accordions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sticky section index */}
        <aside className="hidden lg:col-span-3 lg:block print:hidden">
          <nav
            aria-label="Report Sections"
            className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {lang === "hi" ? "रिपोर्ट अनुभाग" : "Report Index"}
            </h2>
            <ul className="mt-3 space-y-1.5 text-xs">
              {SECTIONS.map((sec) => (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    onClick={() =>
                      setOpenSections((prev) => new Set(prev).add(sec.id))
                    }
                    className={`block rounded-lg px-2.5 py-1.5 font-medium transition ${
                      openSections.has(sec.id)
                        ? "bg-brand-50 text-brand-800"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {lang === "hi" ? sec.hi : sec.en}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* Accordions */}
        <div className="space-y-4 lg:col-span-9 print:col-span-12">
          {/* 1. Overview */}
          <AccordionSection
            id="overview"
            title={lang === "hi" ? SECTIONS[0].hi : SECTIONS[0].en}
            icon={<Activity className="h-4 w-4 text-brand-700" />}
            open={openSections.has("overview")}
            onToggle={() => toggleSection("overview")}
            badge={<ProvenanceBadge provenance="derived" compact />}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label={lang === "hi" ? "कुल मैप सुविधाएं" : "Mapped Facilities"}
                value={city.total_facilities}
                sub={completeness ? `${completeness.completeness_level} map data` : undefined}
              />
              <StatTile
                label={lang === "hi" ? "24x7 इमरजेंसी" : "24x7 Emergency"}
                value={city.emergency_count}
                sub={`ICU: ${city.icu_count} · Blood Bank: ${city.blood_bank_count}`}
              />
              <StatTile
                label={lang === "hi" ? "औसत गुणवत्ता (मॉडल)" : "Avg Quality (Modeled)"}
                value={city.avg_quality_index !== null ? `${city.avg_quality_index}/100` : "—"}
                sub={
                  city.avg_quality_confidence !== null
                    ? `Confidence ${Math.round(city.avg_quality_confidence * 100)}%`
                    : undefined
                }
              />
              <StatTile
                label={lang === "hi" ? "डेमो डॉक्टर प्रोफ़ाइल" : "Doctors (Demo)"}
                value={city.total_doctors}
                sub="Labeled Demo"
              />
            </div>
          </AccordionSection>

          {/* 2. Facilities + Map */}
          <AccordionSection
            id="facilities"
            title={lang === "hi" ? SECTIONS[1].hi : SECTIONS[1].en}
            icon={<Building2 className="h-4 w-4 text-brand-700" />}
            open={openSections.has("facilities")}
            onToggle={() => toggleSection("facilities")}
            badge={<ProvenanceBadge provenance="osm" compact />}
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-slate-500">Medical Colleges</div>
                  <div className="text-base font-bold text-slate-900">{city.medical_college_count}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-slate-500">District Hospitals</div>
                  <div className="text-base font-bold text-slate-900">{city.district_hospital_count}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-slate-500">Private Multispecialty</div>
                  <div className="text-base font-bold text-slate-900">{city.private_multispecialty_count}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-slate-500">Trust / Nursing / Clinic</div>
                  <div className="text-base font-bold text-slate-900">
                    {city.trust_hospital_count + city.nursing_home_count + city.clinic_count}
                  </div>
                </div>
              </div>

              <CityFacilityMap
                centerLat={city.lat}
                centerLng={city.lng}
                facilities={facilities}
              />

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Facility</th>
                      <th className="px-3 py-3 font-semibold max-sm:hidden">Type</th>
                      <th className="px-3 py-3 font-semibold max-sm:hidden">PM-JAY</th>
                      <th className="px-3 py-3 font-semibold">Quality</th>
                      <th className="px-3 py-3 font-semibold max-sm:hidden">Provenance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedFacilities.map((f) => (
                      <tr key={f.id}>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {f.name}
                          <span className="mt-0.5 block text-xs font-normal capitalize text-slate-500 sm:hidden">
                            {f.facility_type.replace(/_/g, " ")} · PM-JAY {f.pmjay_empanelled === true ? "yes" : f.pmjay_empanelled === false ? "no" : "not known"}
                          </span>
                          {f.location_approximate && (
                            <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-2xs text-amber-800">
                              Approx location
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 capitalize text-slate-600 max-sm:hidden">
                          {f.facility_type.replace(/_/g, " ")}
                        </td>
                        <td className="px-3 py-2 max-sm:hidden">
                          {f.pmjay_empanelled === true
                            ? "Empanelled"
                            : f.pmjay_empanelled === false
                            ? "No"
                            : "Unknown"}
                        </td>
                        <td className="px-3 py-2">
                          {f.quality_index !== null ? `${f.quality_index}/100` : "—"}
                        </td>
                        <td className="px-3 py-2 max-sm:hidden">
                          <ProvenanceBadge provenance={f.provenance} compact />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalFacPages > 1 && (
                <div className="flex items-center justify-between gap-3 text-sm text-slate-600 print:hidden">
                  <span>
                    Page {facPage} of {totalFacPages} ({facilities.length} facilities)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={facPage <= 1}
                      onClick={() => setFacPage((p) => Math.max(1, p - 1))}
                      className="min-h-[40px] rounded-lg border border-slate-200 px-4 disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={facPage >= totalFacPages}
                      onClick={() => setFacPage((p) => Math.min(totalFacPages, p + 1))}
                      className="min-h-[40px] rounded-lg border border-slate-200 px-4 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </AccordionSection>

          {/* 3. Specialty Coverage */}
          <AccordionSection
            id="specialties"
            title={lang === "hi" ? SECTIONS[2].hi : SECTIONS[2].en}
            icon={<Stethoscope className="h-4 w-4 text-brand-700" />}
            open={openSections.has("specialties")}
            onToggle={() => toggleSection("specialties")}
            badge={<ProvenanceBadge provenance="modeled" compact />}
          >
            {specialties.length === 0 ? (
              <p className="text-xs text-slate-500">
                No specialty records indexed for this city snapshot yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {specialties.map((s) => (
                  <div
                    key={s.specialty}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-800">{s.specialty}</span>
                    <span className="text-slate-600">
                      {s.facility_count} fac · {s.doctor_count} doc
                    </span>
                  </div>
                ))}
              </div>
            )}
          </AccordionSection>

          {/* 4. Emergency Readiness */}
          <AccordionSection
            id="emergency"
            title={lang === "hi" ? SECTIONS[3].hi : SECTIONS[3].en}
            icon={<AlertTriangle className="h-4 w-4 text-red-600" />}
            open={openSections.has("emergency")}
            onToggle={() => toggleSection("emergency")}
            badge={<ProvenanceBadge provenance="derived" compact />}
          >
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
                <div className="text-slate-600">24x7 Emergency</div>
                <div className="text-lg font-bold text-red-700">{city.emergency_count}</div>
                <div className="text-2xs text-slate-500">
                  Nearest: {distances?.nearest_emergency_km ?? "—"} km
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-600">ICU Units</div>
                <div className="text-lg font-bold text-slate-900">{city.icu_count}</div>
                <div className="text-2xs text-slate-500">
                  Nearest: {distances?.nearest_icu_km ?? "—"} km
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-600">Blood Banks</div>
                <div className="text-lg font-bold text-slate-900">{city.blood_bank_count}</div>
                <div className="text-2xs text-slate-500">
                  Nearest: {distances?.nearest_blood_bank_km ?? "—"} km
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-600">Cath Lab Distance</div>
                <div className="text-lg font-bold text-slate-900">
                  {distances?.nearest_cath_lab_km !== null &&
                  distances?.nearest_cath_lab_km !== undefined
                    ? `${distances.nearest_cath_lab_km} km`
                    : "—"}
                </div>
                <div className="text-2xs text-slate-500">PostGIS straight-line</div>
              </div>
            </div>
          </AccordionSection>

          {/* 5. Costs vs HBP */}
          <AccordionSection
            id="costs"
            title={lang === "hi" ? SECTIONS[4].hi : SECTIONS[4].en}
            icon={<IndianRupee className="h-4 w-4 text-brand-700" />}
            open={openSections.has("costs")}
            onToggle={() => toggleSection("costs")}
            badge={<ProvenanceBadge provenance="modeled" compact />}
          >
            {prices.length === 0 ? (
              <p className="text-xs text-slate-500">
                No procedure price benchmarks recorded for this city snapshot.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Procedure</th>
                      <th className="px-3 py-2 font-semibold">HBP Tier {city.tier_label} Ref</th>
                      <th className="px-3 py-2 font-semibold">Modeled Range (Low – High)</th>
                      <th className="px-3 py-2 font-semibold">Samples</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {prices.map((p) => (
                      <tr key={p.procedure_id}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {p.procedure_name}
                        </td>
                        <td className="px-3 py-2 font-semibold text-emerald-800">
                          ₹{p.hbp_reference.toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          ₹{p.modeled_low.toLocaleString("en-IN")} – ₹
                          {p.modeled_high.toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {p.facility_sample_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AccordionSection>

          {/* 6. Quality & Accreditation */}
          <AccordionSection
            id="quality"
            title={lang === "hi" ? SECTIONS[5].hi : SECTIONS[5].en}
            icon={<ShieldCheck className="h-4 w-4 text-brand-700" />}
            open={openSections.has("quality")}
            onToggle={() => toggleSection("quality")}
            badge={<ProvenanceBadge provenance="derived" compact />}
          >
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="text-emerald-900 font-semibold">PM-JAY Verified Empanelled</div>
                <div className="mt-1 text-xl font-extrabold text-emerald-800">
                  {city.pmjay_yes_count}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-700 font-semibold">PM-JAY Verified Not Empanelled</div>
                <div className="mt-1 text-xl font-extrabold text-slate-800">
                  {city.pmjay_no_count}
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="text-amber-900 font-semibold">PM-JAY Unknown (Unverified)</div>
                <div className="mt-1 text-xl font-extrabold text-amber-800">
                  {city.pmjay_unknown_count}
                </div>
                <div className="text-2xs text-amber-800">Kept distinct from &quot;No&quot;</div>
              </div>
            </div>
          </AccordionSection>

          {/* 7. Doctors (Demo) */}
          <AccordionSection
            id="doctors"
            title={lang === "hi" ? SECTIONS[6].hi : SECTIONS[6].en}
            icon={<UserCheck className="h-4 w-4 text-purple-700" />}
            open={openSections.has("doctors")}
            onToggle={() => toggleSection("doctors")}
            badge={<ProvenanceBadge provenance="demo" compact />}
          >
            {doctors.length === 0 ? (
              <p className="text-xs text-slate-500">
                No demo doctor schedules loaded in offline mode for this city. Run with Postgres live connection or search `/doctors`.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {pagedDoctors.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {doc.display_name}
                        </span>
                        <ProvenanceBadge provenance="demo" compact />
                      </div>
                      <div className="mt-0.5 text-brand-800 font-medium">
                        {doc.specialty} {doc.qualification ? `· ${doc.qualification}` : ""}
                      </div>
                      <div className="mt-1 text-slate-600">{doc.facility_name}</div>
                      <div className="mt-1 flex items-center justify-between text-slate-500">
                        <span>
                          {doc.experience_years ? `${doc.experience_years} yrs exp` : ""}
                        </span>
                        {doc.consultation_fee !== null && (
                          <span className="font-semibold text-slate-800">
                            ~₹{doc.consultation_fee} OPD (Modeled)
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {totalDocPages > 1 && (
                  <div className="flex items-center justify-between text-xs text-slate-600 print:hidden">
                    <span>
                      Page {docPage} of {totalDocPages} ({doctors.length} profiles)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={docPage <= 1}
                        onClick={() => setDocPage((p) => Math.max(1, p - 1))}
                        className="min-h-[40px] rounded-lg border border-slate-200 px-4 disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={docPage >= totalDocPages}
                        onClick={() => setDocPage((p) => Math.min(totalDocPages, p + 1))}
                        className="min-h-[40px] rounded-lg border border-slate-200 px-4 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </AccordionSection>

          {/* 8. Care Gaps & Alternatives */}
          <AccordionSection
            id="gaps"
            title={lang === "hi" ? SECTIONS[7].hi : SECTIONS[7].en}
            icon={<Compass className="h-4 w-4 text-brand-700" />}
            open={openSections.has("gaps")}
            onToggle={() => toggleSection("gaps")}
            badge={<ProvenanceBadge provenance="derived" compact />}
          >
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Capability</th>
                    <th className="px-3 py-2 font-semibold">Local Status</th>
                    <th className="px-3 py-2 font-semibold">Nearest Recorded Distance</th>
                    <th className="px-3 py-2 font-semibold">Approx. Round-Trip Travel (Asli Kharcha)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {careGaps.map((g) => (
                    <tr key={g.serviceKey}>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {lang === "hi" ? g.labelHi : g.labelEn}
                      </td>
                      <td className="px-3 py-2">
                        {g.isMissingLocally ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-2xs font-semibold text-amber-800">
                            Not recorded locally
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-2xs font-semibold text-emerald-800">
                            Available locally
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {g.distanceKm !== null ? `${g.distanceKm} km` : "—"}
                        {g.isMissingLocally && g.nearestAlternativeCity
                          ? ` (e.g. towards ${g.nearestAlternativeCity})`
                          : ""}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {g.approxRoundTripTravelInr !== null
                          ? `~₹${g.approxRoundTripTravelInr.toLocaleString("en-IN")}`
                          : "Local (<10 km)"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AccordionSection>

          {/* 9. Provenance */}
          <AccordionSection
            id="provenance"
            title={lang === "hi" ? SECTIONS[8].hi : SECTIONS[8].en}
            icon={<Database className="h-4 w-4 text-brand-700" />}
            open={openSections.has("provenance")}
            onToggle={() => toggleSection("provenance")}
          >
            <div className="space-y-2 text-xs text-slate-700">
              {completeness && (
                <p>
                  Completeness level: <strong className="uppercase">{completeness.completeness_level}</strong>{" "}
                  ({completeness.osm_count} OSM mapped · {completeness.derived_count} derived ·{" "}
                  {completeness.approximate_share_pct}% approximate pin coordinates).
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {provenanceBreakdown.map((pb) => (
                  <div
                    key={pb.provenance}
                    className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5"
                  >
                    <ProvenanceBadge provenance={pb.provenance} compact />
                    <span className="font-bold text-slate-900">{pb.count}</span>
                  </div>
                ))}
              </div>
              <p className="text-2xs text-slate-500">
                Facility names &amp; coordinates © OpenStreetMap contributors (ODbL). Reference package rates from Ayushman Bharat PM-JAY HBP 2022 where mapped. Modeled Quality Index &amp; hospital-level price estimates are indicative synthetic baselines.
              </p>
            </div>
          </AccordionSection>

          {/* 10. Similar Cities */}
          <AccordionSection
            id="similar"
            title={lang === "hi" ? SECTIONS[9].hi : SECTIONS[9].en}
            icon={<Compass className="h-4 w-4 text-brand-700" />}
            open={openSections.has("similar")}
            onToggle={() => toggleSection("similar")}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {similarCities.map((sim) => (
                <div
                  key={sim.city_id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {sim.city_name}{" "}
                      <span className="text-2xs font-normal text-slate-500">
                        (Tier {sim.tier_label})
                      </span>
                    </div>
                    <div className="text-slate-600">
                      {sim.total_facilities} facilities · Quality{" "}
                      {sim.avg_quality_index ?? "—"}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/insights?cities=${encodeURIComponent(city.slug)},${encodeURIComponent(sim.slug)}`}
                      className="rounded-lg bg-brand-700 px-2.5 py-1.5 font-semibold text-white hover:bg-brand-800"
                    >
                      Compare
                    </Link>
                    <Link
                      href={`/insights/city/${encodeURIComponent(sim.slug)}`}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Report
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </AccordionSection>
        </div>
      </div>
    </div>
  );
}

function AccordionSection({
  id,
  title,
  icon,
  open,
  onToggle,
  badge,
  children,
}: {
  id: string;
  title: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-[60px] w-full items-center justify-between gap-3 px-5 py-4 text-left"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {icon}
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <span className="max-sm:hidden">{badge}</span>
        </div>
        <span className="print:hidden text-slate-500">
          {open ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </span>
      </button>
      <div className={`${open ? "block" : "hidden"} border-t border-slate-100 px-5 py-5 print:block`}>
        {children}
      </div>
    </section>
  );
}

function StatTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <div className="text-sm text-slate-600">{label}</div>
      <div className="mt-1.5 text-2xl font-bold text-slate-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}
