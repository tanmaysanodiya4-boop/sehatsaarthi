"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  HeartHandshake,
  IndianRupee,
  PhoneCall,
  Printer,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import type { HealthCondition, Treatment } from "@/lib/types";

interface Props {
  condition: HealthCondition;
  relatedConditions: HealthCondition[];
  linkedTreatments: Treatment[];
}

export function ConditionDetailClient({
  condition,
  relatedConditions,
  linkedTreatments,
}: Props) {
  const { lang, t } = useLang();
  const hp = t.healthPage;
  const d = hp.detail;

  const primaryTreatment = linkedTreatments[0];
  const assistantQuestion = encodeURIComponent(
    lang === "hi"
      ? `${condition.name.hi} के बारे में मुझे किस डॉक्टर को दिखाना चाहिए और क्या जांच होती है?`
      : `What doctor should I consult for ${condition.name.en} and what are the warning signs?`
  );

  const sectionLinks = [
    { id: "overview", label: d.sections.overview },
    { id: "symptoms", label: d.sections.symptoms },
    { id: "causes", label: d.sections.causes },
    { id: "treatment", label: d.sections.treatment },
    { id: "when-to-see-doctor", label: d.sections.whenToSeeDoctor },
    { id: "prevention", label: d.sections.prevention },
  ];

  const handlePrint = () => {
    window.print();
  };

  return (
    <article className="space-y-6">
      {/* Top Back + Print Bar (hidden when printing) */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/health"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:border-brand-700 hover:text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{d.backToLibrary}</span>
        </Link>

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:border-brand-700 hover:text-brand-700"
        >
          <Printer className="h-4 w-4" />
          <span>{d.printBtn}</span>
        </button>
      </div>

      {/* Mandatory Disclaimer */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" />
        <p>{d.disclaimer}</p>
      </div>

      {/* Header Card */}
      <header className="rounded-2xl border border-brand-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            {hp.categories[condition.category]}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            <Stethoscope className="h-3.5 w-3.5 text-brand-700" />
            {condition.specialty}
          </span>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
            {d.aiDraftBadge} · {d.lastUpdated}: {condition.lastUpdated}
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {condition.name[lang]}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600">
          {condition.summary[lang]}
        </p>
      </header>

      {/* Sticky Section Tabs */}
      <nav
        aria-label={d.sections.overview}
        className="sticky top-16 z-20 flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur print:hidden"
      >
        {sectionLinks.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-brand-50 hover:text-brand-700 sm:text-sm"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* Mental Health Support Note (Depression & Anxiety) */}
      {condition.supportNote && (
        <section
          aria-labelledby="support-note-heading"
          className="rounded-2xl border-2 border-indigo-200 bg-indigo-50 p-5 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <HeartHandshake className="mt-0.5 h-6 w-6 shrink-0 text-indigo-700" />
            <div className="space-y-3">
              <h2
                id="support-note-heading"
                className="text-lg font-bold text-indigo-950"
              >
                {d.supportTitle}
              </h2>
              <p className="text-sm leading-relaxed text-indigo-900">
                {condition.supportNote[lang]}
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="tel:14416"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-800"
                >
                  <PhoneCall className="h-4 w-4" />
                  <span>Tele-MANAS 14416</span>
                </a>
                <a
                  href="tel:112"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
                >
                  <PhoneCall className="h-4 w-4" />
                  <span>{d.call112}</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Content Grid + Action Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 cols: Condition Knowledge Sections */}
        <div className="space-y-6 lg:col-span-2">
          {/* Overview */}
          <section
            id="overview"
            className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-bold text-slate-900">
              {d.sections.overview}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
              {condition.overview[lang]}
            </p>
          </section>

          {/* Red Flags Emergency Box */}
          {condition.redFlags[lang].length > 0 && (
            <section
              aria-labelledby="red-flags-heading"
              className="rounded-2xl border-2 border-red-300 bg-red-50 p-6 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
                <div className="flex-1">
                  <h2
                    id="red-flags-heading"
                    className="text-lg font-bold text-red-900"
                  >
                    {d.redFlagsTitle}
                  </h2>
                  <p className="mt-1 text-xs font-medium text-red-800 sm:text-sm">
                    {d.redFlagsSub}
                  </p>
                  <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm font-medium text-red-900">
                    {condition.redFlags[lang].map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-3 print:hidden">
                    <a
                      href="tel:108"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
                    >
                      <PhoneCall className="h-4 w-4" />
                      <span>{d.call108}</span>
                    </a>
                    <a
                      href="tel:112"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-100"
                    >
                      <PhoneCall className="h-4 w-4" />
                      <span>{d.call112}</span>
                    </a>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Symptoms */}
          <section
            id="symptoms"
            className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-bold text-slate-900">
              {d.sections.symptoms}
            </h2>
            <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {condition.symptoms[lang].map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Causes */}
          <section
            id="causes"
            className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-bold text-slate-900">
              {d.sections.causes}
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700 sm:text-base">
              {condition.causes[lang].map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>

          {/* Treatment Approaches */}
          <section
            id="treatment"
            className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-bold text-slate-900">
              {d.sections.treatment}
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-700 sm:text-base">
              {condition.treatmentApproaches[lang].map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                >
                  <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* When to See a Doctor */}
          <section
            id="when-to-see-doctor"
            className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-bold text-slate-900">
              {d.sections.whenToSeeDoctor}
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700 sm:text-base">
              {condition.whenToSeeDoctor[lang].map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>

          {/* Prevention */}
          <section
            id="prevention"
            className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-bold text-slate-900">
              {d.sections.prevention}
            </h2>
            <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {condition.prevention[lang].map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl bg-brand-50/60 p-3 text-sm text-slate-700"
                >
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* References to Cross-Check */}
          <section
            aria-labelledby="references-heading"
            className="rounded-2xl border border-slate-200 bg-slate-50 p-5"
          >
            <h2
              id="references-heading"
              className="flex items-center gap-2 text-base font-bold text-slate-900"
            >
              <BookOpen className="h-4 w-4 text-brand-700" />
              <span>{d.referencesTitle}</span>
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
              {d.referencesList.map((org, idx) => (
                <li key={idx}>{org}</li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right Col: Sticky Action Panel */}
        <aside className="space-y-5 lg:sticky lg:top-32 lg:self-start print:hidden">
          <div className="rounded-2xl border border-brand-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              {d.actionPanelTitle}
            </h2>

            <div className="mt-4 space-y-3">
              {/* Find Specialty Hospitals */}
              <Link
                href={`/find-care?tab=hospitals&specialty=${encodeURIComponent(
                  condition.specialty
                )}`}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-800"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0" />
                  <span>
                    {d.findHospitalsPrefix} {condition.specialty}{" "}
                    {d.findHospitalsSuffix}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>

              {/* Find Specialty Doctors */}
              <Link
                href={`/find-care?tab=doctors&specialty=${encodeURIComponent(
                  condition.specialty
                )}&condition=${encodeURIComponent(condition.slug)}`}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700 hover:bg-brand-100"
              >
                <span className="flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 shrink-0" />
                  <span>
                    {lang === "hi"
                      ? `${condition.specialty} डॉक्टर खोजें`
                      : `Find ${condition.specialty} doctors`}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>

              {/* Cost & Asli Kharcha ONLY when matching treatmentIds exist */}
              {primaryTreatment && (
                <>
                  <Link
                    href={`/cost?treatment=${encodeURIComponent(
                      primaryTreatment.id
                    )}`}
                    className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    <span className="flex items-center gap-2">
                      <IndianRupee className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span>
                        {d.estimateCostBtn} ({primaryTreatment.name})
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </Link>

                  <Link
                    href={`/cost?view=real&treatment=${encodeURIComponent(
                      primaryTreatment.id
                    )}`}
                    className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>{d.realCostBtn}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </Link>
                </>
              )}

              {/* Ask Assistant Prefilled */}
              <Link
                href={`/assistant?q=${assistantQuestion}`}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 hover:border-brand-700 hover:bg-brand-50 hover:text-brand-700"
              >
                <span className="flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 shrink-0 text-brand-700" />
                  <span>{d.askAssistantBtn}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Related Conditions Row */}
      {relatedConditions.length > 0 && (
        <section
          aria-labelledby="related-heading"
          className="space-y-3 border-t border-slate-200 pt-6 print:hidden"
        >
          <h2 id="related-heading" className="text-xl font-bold text-slate-900">
            {d.relatedTitle}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedConditions.map((rel) => (
              <Link
                key={rel.slug}
                href={`/health/${rel.slug}`}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-brand-700 hover:shadow-md"
              >
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                  {hp.categories[rel.category]}
                </span>
                <h3 className="mt-2.5 text-base font-bold text-slate-900 group-hover:text-brand-700">
                  {rel.name[lang]}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {rel.summary[lang]}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
