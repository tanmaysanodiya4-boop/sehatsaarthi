"use client";

import React, { useMemo, useState } from "react";
import {
  Edit3,
  IndianRupee,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Sliders,
  UserCheck,
  X,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { getAllTreatments, getHomeTowns } from "@/lib/data";
import { inferHubCityFromTownName, useSituation } from "@/lib/situation";
import { TreatmentPicker } from "@/components/TreatmentPicker";
import { CityTownPicker } from "@/components/CityTownPicker";
import type { RoomType } from "@/lib/types";
import type { AyushmanCardStatus, IncomeBand } from "@/lib/realCost";

/**
 * Compact shared situation bar + slide-over drawer so the patient answers
 * their treatment, town, room, Ayushman, age 70+, wage & savings ONCE
 * across Cost, Compare, Find Care, Scan & Assistant.
 */
export function SituationBar({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { lang, t } = useLang();
  const cp = t.costPage;
  const { treatments: liveTreatments, towns: liveTowns } = useDataTrust();
  const { situation, updateSituation, resetSituation } = useSituation();

  const [drawerOpen, setDrawerOpen] = useState(false);

  const treatments = useMemo(
    () => (liveTreatments.length > 0 ? liveTreatments : getAllTreatments()),
    [liveTreatments]
  );
  const towns = useMemo(
    () => (liveTowns.length > 0 ? liveTowns : getHomeTowns()),
    [liveTowns]
  );

  const activeTreatment = treatments.find((x) => x.id === situation.treatmentId);
  const activeTown = towns.find((x) => x.id === situation.homeTownId);

  const ayushmanLabel =
    situation.hasAyushmanCard === "yes"
      ? lang === "hi"
        ? "आयुष्मान: हाँ"
        : "Ayushman: Yes"
      : situation.hasAyushmanCard === "no"
      ? lang === "hi"
        ? "आयुष्मान: नहीं"
        : "Ayushman: No"
      : lang === "hi"
      ? "आयुष्मान: अनिश्चित"
      : "Ayushman: Unsure";

  return (
    <>
      <div
        className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-brand-200/80 bg-brand-50/70 px-4 py-3 text-xs shadow-xs ${className}`}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 font-bold text-brand-700">
            <Sliders className="h-3.5 w-3.5 shrink-0" />
            <span>
              {lang === "hi" ? "आपकी स्थिति:" : "Your Situation:"}
            </span>
          </span>

          <span className="inline-flex max-w-[220px] items-center truncate rounded-full bg-white px-2.5 py-1 font-semibold text-slate-800 ring-1 ring-slate-200">
            {activeTreatment?.name ?? situation.treatmentId}
          </span>

          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-semibold text-slate-800 ring-1 ring-slate-200">
            <MapPin className="h-3 w-3 text-brand-700" />
            {activeTown?.name ?? situation.city}
          </span>

          {!compact && (
            <>
              <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200">
                {cp.roomTypes[situation.roomType]}
              </span>

              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200">
                <ShieldCheck className="h-3 w-3 text-emerald-700" />
                {ayushmanLabel}
              </span>

              {situation.age70Plus && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-900">
                  <UserCheck className="h-3 w-3" />
                  70+ Senior
                </span>
              )}

              <span className="inline-flex items-center gap-0.5 rounded-full bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200">
                <IndianRupee className="h-3 w-3 text-slate-500" />
                {lang === "hi" ? "बचत" : "Savings"}: ₹
                {situation.savings.toLocaleString("en-IN")}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800"
        >
          <Edit3 className="h-3.5 w-3.5" />
          <span>{lang === "hi" ? "स्थिति बदलें" : "Edit situation"}</span>
        </button>
      </div>

      {/* Edit Drawer Modal */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {lang === "hi"
                    ? "अपनी साझा स्थिति संपादित करें"
                    : "Edit Your Shared Situation"}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === "hi"
                    ? "केवल आपके डिवाइस (localStorage) पर सहेजा जाता है — खर्च, तुलना, खोज और स्कैन में स्वतः भरता है।"
                    : "Stored only on your device — prefills Cost, Compare, Find Care, and Scan."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close situation editor"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-bold uppercase tracking-wider text-slate-600">
                  {cp.treatmentLabel}
                </label>
                <TreatmentPicker
                  treatments={treatments}
                  value={situation.treatmentId}
                  onChange={(treatmentId) => updateSituation({ treatmentId })}
                  searchPlaceholder={cp.treatmentSearchPlaceholder}
                  emptyLabel={cp.noTreatmentMatch}
                />
              </div>

              <CityTownPicker
                value={situation.homeTownId}
                label={lang === "hi" ? "आपका शहर / कस्बा" : "Home Town / City"}
                onChange={(tw) =>
                  updateSituation({
                    homeTownId: tw.id,
                    city: inferHubCityFromTownName(tw.name),
                  })
                }
              />

              {/* Room preference */}
              <div>
                <label className="mb-1 block font-bold uppercase tracking-wider text-slate-600">
                  {cp.roomTypeLabel}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["general", "semi-private", "private"] as RoomType[]).map(
                    (rt) => (
                      <button
                        key={rt}
                        type="button"
                        onClick={() => updateSituation({ roomType: rt })}
                        className={`min-h-[42px] rounded-xl border px-3 py-2 font-bold ${
                          situation.roomType === rt
                            ? "border-brand-700 bg-brand-700 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                        }`}
                      >
                        {cp.roomTypes[rt]}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Ayushman + Senior 70+ + Income */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wider text-slate-600">
                    {lang === "hi" ? "आयुष्मान कार्ड (PM-JAY)" : "Ayushman Card"}
                  </label>
                  <select
                    value={situation.hasAyushmanCard}
                    onChange={(e) =>
                      updateSituation({
                        hasAyushmanCard: e.target.value as AyushmanCardStatus,
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-semibold"
                  >
                    <option value="yes">{lang === "hi" ? "हाँ" : "Yes"}</option>
                    <option value="no">{lang === "hi" ? "नहीं" : "No"}</option>
                    <option value="not_sure">
                      {lang === "hi" ? "पक्का नहीं" : "Not sure"}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-bold uppercase tracking-wider text-slate-600">
                    {lang === "hi" ? "परिवार की आय श्रेणी" : "Household Income Band"}
                  </label>
                  <select
                    value={situation.incomeBand}
                    onChange={(e) =>
                      updateSituation({
                        incomeBand: e.target.value as IncomeBand,
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 font-semibold"
                  >
                    <option value="low">
                      {lang === "hi" ? "कम आय (बीपीएल / अंत्योदय)" : "Low income"}
                    </option>
                    <option value="lower_middle">
                      {lang === "hi" ? "निम्न-मध्यम आय" : "Lower-middle income"}
                    </option>
                    <option value="middle">
                      {lang === "hi" ? "मध्यम आय" : "Middle income"}
                    </option>
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold text-slate-800">
                <span>
                  {lang === "hi"
                    ? "मरीज़ की उम्र 70 वर्ष या अधिक (PM-JAY वरिष्ठ टॉप-अप)"
                    : "Patient age 70+ (Eligible check for senior top-up)"}
                </span>
                <input
                  type="checkbox"
                  checked={situation.age70Plus}
                  onChange={(e) =>
                    updateSituation({ age70Plus: e.target.checked })
                  }
                  className="h-4 w-4 accent-brand-700"
                />
              </label>

              {/* Savings, Insurance, Attendants, Wage */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {lang === "hi" ? "उपलब्ध बचत (INR)" : "Available Savings (INR)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={situation.savings}
                    onChange={(e) =>
                      updateSituation({
                        savings: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {lang === "hi"
                      ? "निजी बीमा कवर (INR)"
                      : "Private Insurance Cover (INR)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={situation.privateInsuranceCover}
                    onChange={(e) =>
                      updateSituation({
                        privateInsuranceCover: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {lang === "hi" ? "साथ जाने वाले परिजन (0–3)" : "Attendants (0–3)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    value={situation.attendants}
                    onChange={(e) =>
                      updateSituation({
                        attendants: Math.min(
                          3,
                          Math.max(0, Number(e.target.value) || 0)
                        ),
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {lang === "hi"
                      ? "दैनिक मज़दूरी नुकसान (INR/दिन)"
                      : "Daily Wage Lost (INR/day)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={situation.dailyWageLost}
                    onChange={(e) =>
                      updateSituation({
                        dailyWageLost: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 font-semibold"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={resetSituation}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{lang === "hi" ? "रीसेट करें" : "Reset defaults"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-xl bg-brand-700 px-5 py-2 font-bold text-white hover:bg-brand-800"
                >
                  {lang === "hi" ? "सहेजें और बंद करें" : "Save & Apply"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
