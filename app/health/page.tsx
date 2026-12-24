"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Search,
  Sparkles,
  Stethoscope,
  Wrench,
  X,
} from "lucide-react";
import {
  getAllConditions,
  getCommonConditions,
  getHealthCategories,
} from "@/lib/data";
import { useLang } from "@/lib/i18n";
import type { HealthCategory, HealthCondition } from "@/lib/types";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export default function HealthLibraryPage() {
  const { lang, t } = useLang();
  const hp = t.healthPage;

  const allConditions = useMemo(() => getAllConditions(), []);
  const commonConditions = useMemo(() => getCommonConditions(), []);
  const categories = useMemo(() => getHealthCategories(), []);

  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    HealthCategory | "ALL"
  >("ALL");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allConditions.filter((c) => {
      if (selectedCategory !== "ALL" && c.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        c.name.en,
        c.name.hi,
        c.slug,
        c.specialty,
        c.category,
        c.summary.en,
        c.summary.hi,
        ...c.symptoms.en,
        ...c.symptoms.hi,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allConditions, query, selectedCategory]);

  // Group filtered conditions by starting Latin letter (A-Z) of English name
  const groupedByLetter = useMemo(() => {
    const map = new Map<string, HealthCondition[]>();
    for (const c of filtered) {
      const first = (c.name.en.trim().charAt(0) || "#").toUpperCase();
      const letter = /[A-Z]/.test(first) ? first : "#";
      const arr = map.get(letter) ?? [];
      arr.push(c);
      map.set(letter, arr);
    }
    return map;
  }, [filtered]);

  const activeLetters = useMemo(
    () => LETTERS.filter((letter) => groupedByLetter.has(letter)),
    [groupedByLetter]
  );

  const handleReset = () => {
    setQuery("");
    setSelectedCategory("ALL");
  };

  return (
    <div className="space-y-8">
      {/* Visible Disclaimer */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm font-medium text-amber-900"
      >
        <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" />
        <p>{hp.disclaimer}</p>
      </div>

      {/* Hero + Instant Search */}
      <section className="rounded-2xl border border-brand-200/80 bg-gradient-to-br from-brand-700 to-brand-800 p-5 text-white sm:p-8">
        <div className="hidden items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-brand-50 sm:inline-flex">
          <BookOpen className="h-3.5 w-3.5" />
          <span>{hp.badge}</span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight sm:mt-3 sm:text-4xl">
          {hp.title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-brand-50/95 max-sm:hidden sm:text-base">
          {hp.subtitle}
        </p>

        <div className="mt-5 max-w-2xl">
          <label htmlFor="health-search" className="sr-only">
            {hp.searchPlaceholder}
          </label>
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-4 h-5 w-5 text-slate-400" />
            <input
              id="health-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={hp.searchPlaceholder}
              className="w-full rounded-2xl border border-brand-100 bg-white py-3.5 pl-12 pr-4 text-base text-slate-900 placeholder-slate-400 shadow-sm focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-200 sm:text-base"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                <X className="h-3.5 w-3.5" />
                <span>{hp.clearSearch}</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Chips */}
        <div
          className="-mx-5 mt-5 flex gap-2.5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
          role="group"
          aria-label={hp.allCategories}
        >
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors ${
              selectedCategory === "ALL"
                ? "bg-white text-brand-700 shadow-sm"
                : "bg-white/15 text-brand-50 hover:bg-white/25"
            }`}
          >
            {hp.allCategories} ({allConditions.length})
          </button>
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(active ? "ALL" : cat)}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-white text-brand-700 shadow-sm"
                    : "bg-white/15 text-brand-50 hover:bg-white/25"
                }`}
              >
                {hp.categories[cat]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Common in India Row (visible when unfiltered) */}
      {selectedCategory === "ALL" && !query.trim() && (
        <section aria-labelledby="common-india-heading" className="space-y-4">
          <div>
            <h2
              id="common-india-heading"
              className="text-lg font-bold text-slate-900 sm:text-xl"
            >
              {hp.commonTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 max-sm:hidden">{hp.commonSub}</p>
          </div>
          <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
            {commonConditions.map((condition) => (
              <Link
                key={condition.slug}
                href={`/health/${condition.slug}`}
                className="group flex min-w-[230px] max-w-[260px] shrink-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-brand-700 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-2xs font-semibold text-brand-700">
                      {hp.categories[condition.category]}
                    </span>
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  </div>
                  <h3 className="mt-2.5 text-base font-bold text-slate-900 group-hover:text-brand-700">
                    {condition.name[lang]}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                    {condition.summary[lang]}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                  <span>{condition.specialty}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Health Tools Strip */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-brand-200 bg-brand-50/70 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {hp.toolsStripTitle}
            </h2>
            <p className="text-sm text-slate-600">{hp.toolsStripSub}</p>
          </div>
        </div>
        <Link
          href="/tools"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-800"
        >
          <span>{hp.openToolsBtn}</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      {/* Alphabetical A-Z Index & Grid */}
      <section aria-labelledby="az-heading" className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <h2
            id="az-heading"
            className="text-xl font-bold text-slate-900 sm:text-2xl"
          >
            {hp.azTitle}
          </h2>
          <p className="text-sm font-medium text-slate-600">
            {filtered.length} {hp.countShowing}
          </p>
        </div>

        {/* Letter Jump Bar */}
        <nav
          aria-label={hp.jumpToLetter}
          className="flex flex-wrap gap-2 sm:rounded-2xl sm:border sm:border-slate-200 sm:bg-white sm:p-4"
        >
          {LETTERS.map((letter) => {
            const hasEntries = groupedByLetter.has(letter);
            return hasEntries ? (
              <a
                key={letter}
                href={`#letter-${letter}`}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-sm font-bold text-brand-700 ring-1 ring-slate-200 transition-colors hover:bg-brand-700 hover:text-white"
              >
                {letter}
              </a>
            ) : (
              <span
                key={letter}
                className="hidden h-11 w-11 items-center justify-center rounded-xl text-sm font-medium text-slate-300 sm:flex"
              >
                {letter}
              </span>
            );
          })}
        </nav>

        {/* Skeleton loading transition safeguard during hydration */}
        {!mounted ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-slate-100 p-5"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="text-base font-semibold text-slate-800">
              {hp.emptyTitle}
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              {hp.resetBtn}
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {activeLetters.map((letter) => {
              const items = groupedByLetter.get(letter) ?? [];
              return (
                <div
                  key={letter}
                  id={`letter-${letter}`}
                  className="scroll-mt-24 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-base font-bold text-white">
                      {letter}
                    </span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <div className="divide-y divide-slate-100 rounded-2xl bg-white ring-1 ring-slate-200 sm:grid sm:grid-cols-2 sm:gap-5 sm:divide-y-0 sm:bg-transparent sm:ring-0 lg:grid-cols-3">
                    {items.map((condition) => (
                      <Link
                        key={condition.slug}
                        href={`/health/${condition.slug}`}
                        className="group flex items-center gap-4 px-5 py-4 transition sm:flex-col sm:items-stretch sm:justify-between sm:gap-0 sm:rounded-2xl sm:border sm:border-slate-200 sm:bg-white sm:p-5 sm:hover:border-brand-700 sm:hover:shadow-md"
                      >
                        <div className="min-w-0 flex-1 sm:flex-none">
                          <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex">
                            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                              {hp.categories[condition.category]}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                              <Stethoscope className="h-3.5 w-3.5 text-slate-400" />
                              {condition.specialty}
                            </span>
                          </div>
                          <h3 className="font-sans text-base font-bold text-slate-900 group-hover:text-brand-700 sm:mt-3 sm:font-display sm:text-lg">
                            {condition.name[lang]}
                          </h3>
                          <p className="mt-0.5 text-sm text-slate-600 sm:hidden">{hp.categories[condition.category]}</p>
                          <p className="mt-1.5 text-sm text-slate-600 max-sm:hidden">
                            {condition.summary[lang]}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center justify-between text-sm font-semibold text-brand-700 sm:mt-4 sm:border-t sm:border-slate-100 sm:pt-3">
                          <span className="max-sm:hidden">
                            {lang === "hi" ? "पूरी गाइड पढ़ें" : "Read guide"}
                          </span>
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
