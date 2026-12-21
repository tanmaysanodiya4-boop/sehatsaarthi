"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Building2,
  CheckCircle2,
  IndianRupee,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Users,
  Wallet,
} from "lucide-react";
import {
  getAllHospitals,
  getAllTreatments,
  getHomeTownById,
  getHomeTowns,
  getHospitalById,
  getTreatmentById,
} from "@/lib/data";
import {
  calculateRealCost,
  type AyushmanCardStatus,
  type CostReductionLever,
  type IncomeBand,
} from "@/lib/realCost";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { PENDING_PLAN_KEY } from "@/lib/planStore";
import type { RoomType } from "@/lib/types";
import { TreatmentPicker } from "@/components/TreatmentPicker";
import { RealCostWaterfallChart } from "@/components/RealCostWaterfallChart";
import { formatInr } from "@/components/CostCharts";
import { SensitiveCareBanner } from "@/components/SensitiveCareBanner";

const ROOM_TYPES: RoomType[] = ["general", "semi-private", "private"];

function AsliKharchaContent() {
  const { lang, t } = useLang();
  const ak = t.asliKharchaPage;
  const cp = t.costPage;
  const searchParams = useSearchParams();
  const {
    facilities: liveFacilities,
    treatments: liveTreatments,
    towns: liveTowns,
  } = useDataTrust();

  const treatments = useMemo(
    () => (liveTreatments.length > 0 ? liveTreatments : getAllTreatments()),
    [liveTreatments]
  );
  const hospitals = useMemo(
    () => (liveFacilities.length > 0 ? liveFacilities : getAllHospitals()),
    [liveFacilities]
  );
  const towns = useMemo(
    () => (liveTowns.length > 0 ? liveTowns : getHomeTowns()),
    [liveTowns]
  );

  const urlTreatment = searchParams.get("treatment");
  const urlHospital = searchParams.get("hospital");

  // Stepper state (0..3)
  const [step, setStep] = useState<number>(0);

  // Step 1 inputs
  const [treatmentId, setTreatmentId] = useState<string>(
    urlTreatment && getTreatmentById(urlTreatment) ? urlTreatment : "trt-09"
  );
  const [hospitalId, setHospitalId] = useState<string>(
    urlHospital && getHospitalById(urlHospital) ? urlHospital : "ind-03"
  );
  const [roomType, setRoomType] = useState<RoomType>("semi-private");

  // Step 2 inputs
  const [homeTownId, setHomeTownId] = useState<string>("twn-dewas");
  const [attendants, setAttendants] = useState<number>(2);
  const [dailyWageLost, setDailyWageLost] = useState<string>("600");
  const [savingsInput, setSavingsInput] = useState<string>("45000");

  // Step 3 inputs
  const [hasAyushmanCard, setHasAyushmanCard] =
    useState<AyushmanCardStatus>("yes");
  const [age70Plus, setAge70Plus] = useState<boolean>(false);
  const [incomeBand, setIncomeBand] = useState<IncomeBand>("low");
  const [privateInsurance, setPrivateInsurance] = useState<string>("0");

  // Step 4 controls
  const [worstCase, setWorstCase] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  useEffect(() => {
    if (urlTreatment && treatments.some((tr) => tr.id === urlTreatment)) {
      setTreatmentId(urlTreatment);
    }
    if (urlHospital && hospitals.some((h) => h.id === urlHospital)) {
      setHospitalId(urlHospital);
    }
  }, [urlTreatment, urlHospital, treatments, hospitals]);

  // Keep valid defaults if snapshot swapped in live DB hospitals/towns
  useEffect(() => {
    if (
      hospitals.length > 0 &&
      !hospitals.some((h) => h.id === hospitalId)
    ) {
      setHospitalId(hospitals[0].id);
    }
  }, [hospitals, hospitalId]);

  const selectedTreatment = useMemo(
    () =>
      treatments.find((tr) => tr.id === treatmentId) ??
      getTreatmentById(treatmentId) ??
      treatments[0],
    [treatments, treatmentId]
  );

  const selectedHospital = useMemo(
    () =>
      hospitals.find((h) => h.id === hospitalId) ??
      getHospitalById(hospitalId) ??
      hospitals[0],
    [hospitals, hospitalId]
  );

  const selectedHomeTown = useMemo(
    () =>
      towns.find((tw) => tw.id === homeTownId) ??
      getHomeTownById(homeTownId) ??
      towns[0],
    [towns, homeTownId]
  );

  const result = useMemo(
    () =>
      calculateRealCost({
        treatmentId: selectedTreatment?.id ?? treatmentId,
        hospitalId: selectedHospital?.id ?? hospitalId,
        roomType,
        homeTownId: selectedHomeTown?.id ?? homeTownId,
        attendants,
        dailyWageLost: Math.max(0, Number(dailyWageLost) || 0),
        savings: Math.max(0, Number(savingsInput) || 0),
        eligibility: {
          hasAyushmanCard,
          age70Plus,
          incomeBand,
        },
        privateInsuranceCover: Math.max(0, Number(privateInsurance) || 0),
        treatmentOverride: selectedTreatment,
        hospitalOverride: selectedHospital,
        homeTownOverride: selectedHomeTown,
        allHospitalsOverride: hospitals,
      }),
    [
      selectedTreatment,
      selectedHospital,
      selectedHomeTown,
      hospitals,
      treatmentId,
      hospitalId,
      roomType,
      homeTownId,
      attendants,
      dailyWageLost,
      savingsInput,
      hasAyushmanCard,
      age70Plus,
      incomeBand,
      privateInsurance,
    ]
  );

  useEffect(() => {
    setSavedNotice(false);
  }, [treatmentId, hospitalId, roomType, worstCase]);

  const handleApplyLever = (lever: CostReductionLever) => {
    if (lever.targetHospitalId) {
      setHospitalId(lever.targetHospitalId);
    }
    if (lever.targetRoomType) {
      setRoomType(lever.targetRoomType);
    }
  };

  const handleSaveToPlan = () => {
    if (!result) return;
    const budgetToSave = worstCase
      ? result.realOutOfPocket.p90
      : result.realOutOfPocket.high;
    try {
      window.localStorage.setItem(
        PENDING_PLAN_KEY,
        JSON.stringify({
          treatmentId: result.treatmentId,
          hospitalId: result.hospitalId,
          city: selectedHospital?.city ?? "Bhopal",
          roomType: result.roomType,
          estimatedCost: budgetToSave,
          savedAt: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage errors
    }
    setSavedNotice(true);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-teal-200/80 bg-white p-6 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#0F766E] px-3.5 py-1 text-xs font-bold text-white">
          <Sparkles className="h-3.5 w-3.5" />
          <span>{ak.badge}</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {ak.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
          {ak.subtitle}
        </p>

        {/* Interactive 4-Step Stepper Bar */}
        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ak.steps.map((label, idx) => {
            const active = step === idx;
            const completed = step > idx;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx)}
                className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                  active
                    ? "border-[#0F766E] bg-[#0F766E] text-white shadow-sm"
                    : completed
                    ? "border-teal-200 bg-teal-50 text-[#0F766E]"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    active
                      ? "bg-white text-[#0F766E]"
                      : completed
                      ? "bg-[#0F766E] text-white"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="line-clamp-2">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 1: Treatment, Hospital & Room */}
      {step === 0 && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">{ak.step1Title}</h2>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">
              {cp.treatmentLabel}
            </label>
            <TreatmentPicker
              treatments={treatments}
              value={treatmentId}
              onChange={setTreatmentId}
              searchPlaceholder={cp.treatmentSearchPlaceholder}
              emptyLabel={cp.noTreatmentMatch}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">
              {ak.hospitalLabel}
            </label>
            <select
              value={hospitalId}
              onChange={(e) => setHospitalId(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-[#0F766E] focus:outline-none"
            >
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.cityName ?? h.city} · {cp.hospitalTypes[h.type]}
                  {h.pmjayEmpanelled ? " · PM-JAY" : ""})
                </option>
              ))}
            </select>

            {selectedHospital && (
              <div className="pt-1">
                {selectedHospital.pmjayEmpanelled ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {ak.empanelledBadge}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {ak.notEmpanelledBadge}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700">
              {cp.roomTypeLabel}
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {ROOM_TYPES.map((rt) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => setRoomType(rt)}
                  className={`min-h-[48px] rounded-xl border px-3 py-2 text-xs font-bold sm:text-sm ${
                    roomType === rt
                      ? "border-[#0F766E] bg-[#0F766E] text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50/50"
                  }`}
                >
                  {cp.roomTypes[rt]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#0F766E] px-6 py-3 text-sm font-bold text-white hover:bg-[#115E59]"
            >
              <span>{ak.nextStep}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 2: Home Town, Attendants, Wages & Savings */}
      {step === 1 && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">{ak.step2Title}</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-700">
                {ak.homeTownLabel}
              </label>
              <select
                value={homeTownId}
                onChange={(e) => setHomeTownId(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-[#0F766E] focus:outline-none"
              >
                {towns.map((tw) => (
                  <option key={tw.id} value={tw.id}>
                    {tw.name} ({tw.district} · {tw.kind})
                  </option>
                ))}
              </select>
              {result && (
                <p className="flex items-center gap-1 text-xs font-semibold text-[#0F766E]">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>
                    {result.distanceKm} km → {result.hospitalName}
                  </span>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-700">
                {ak.attendantsLabel}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[0, 1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAttendants(n)}
                    className={`min-h-[48px] rounded-xl border text-sm font-bold ${
                      attendants === n
                        ? "border-[#0F766E] bg-[#0F766E] text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-700">
                {ak.dailyWageLabel}
              </label>
              <input
                type="number"
                min={0}
                step={50}
                value={dailyWageLost}
                onChange={(e) => setDailyWageLost(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-700">
                {ak.savingsLabel}
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={savingsInput}
                onChange={(e) => setSavingsInput(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(0)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{ak.prevStep}</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#0F766E] px-6 py-3 text-sm font-bold text-white hover:bg-[#115E59]"
            >
              <span>{ak.nextStep}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 3: Ayushman PM-JAY Self-Check & Private Insurance */}
      {step === 2 && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">{ak.step3Title}</h2>

          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-700">
              {ak.ayushmanCardLabel}
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  ["yes", ak.cardYes],
                  ["no", ak.cardNo],
                  ["not_sure", ak.cardNotSure],
                ] as Array<[AyushmanCardStatus, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setHasAyushmanCard(val)}
                  className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-bold ${
                    hasAyushmanCard === val
                      ? "border-[#0F766E] bg-[#0F766E] text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={age70Plus}
              onChange={(e) => setAge70Plus(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
            />
            <span>{ak.age70Label}</span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-700">
                {ak.incomeBandLabel}
              </label>
              <select
                value={incomeBand}
                onChange={(e) => setIncomeBand(e.target.value as IncomeBand)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900"
              >
                <option value="low">{ak.incomeLow}</option>
                <option value="lower_middle">{ak.incomeLowerMid}</option>
                <option value="middle">{ak.incomeMid}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-700">
                {ak.privateInsLabel}
              </label>
              <input
                type="number"
                min={0}
                step={5000}
                value={privateInsurance}
                onChange={(e) => setPrivateInsurance(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{ak.prevStep}</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#0F766E] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#115E59]"
            >
              <Sparkles className="h-4 w-4" />
              <span>{ak.viewResult}</span>
            </button>
          </div>
        </section>
      )}

      {/* Step 4: Full Results Dashboard */}
      {step === 3 && result && (
        <div className="space-y-6">
          {selectedTreatment?.sensitive && <SensitiveCareBanner />}

          {/* Hero: Sticker vs Real Cost + Worst-Case P90 Toggle */}
          <section className="rounded-2xl border-2 border-[#0F766E] bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {result.treatmentName} · {result.hospitalName} (
                  {cp.roomTypes[result.roomType]})
                </p>

                <div className="flex flex-wrap items-baseline gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-slate-500">
                      {ak.heroStickerLabel}
                    </span>
                    <span className="text-xl font-bold text-slate-400 line-through sm:text-2xl">
                      {formatInr(
                        worstCase
                          ? result.stickerPrice.p90
                          : result.stickerPrice.expected
                      )}
                    </span>
                  </div>

                  <ArrowRight className="h-5 w-5 text-[#0F766E]" />

                  <div>
                    <span className="block text-xs font-bold text-[#0F766E]">
                      {ak.heroRealLabel}
                    </span>
                    <span className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
                      {worstCase
                        ? formatInr(result.realOutOfPocket.p90)
                        : `${formatInr(result.realOutOfPocket.low)} – ${formatInr(
                            result.realOutOfPocket.high
                          )}`}
                    </span>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-600">
                  {lang === "hi"
                    ? result.schemeCoverage.statusNoteHi
                    : result.schemeCoverage.statusNoteEn}
                </p>
              </div>

              {/* Worst-Case Toggle */}
              <div className="flex flex-col gap-2.5 sm:items-end">
                <label className="flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900">
                  <input
                    type="checkbox"
                    checked={worstCase}
                    onChange={(e) => setWorstCase(e.target.checked)}
                    className="h-4 w-4 rounded border-amber-400 text-amber-600"
                  />
                  <span>{ak.worstCaseToggle}</span>
                </label>

                <button
                  type="button"
                  onClick={handleSaveToPlan}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#115E59]"
                >
                  {savedNotice ? (
                    <BookmarkCheck className="h-4 w-4" />
                  ) : (
                    <BookmarkPlus className="h-4 w-4" />
                  )}
                  <span>{ak.saveToPlanBtn}</span>
                </button>

                {savedNotice && (
                  <Link
                    href="/plan"
                    className="text-xs font-bold text-[#0F766E] underline"
                  >
                    {ak.savedToPlanNotice} →
                  </Link>
                )}
              </div>
            </div>

            {worstCase && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs font-medium text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{ak.worstCaseExplain}</span>
              </div>
            )}
          </section>

          {/* Waterfall Chart + Indirect Breakdown & Affordability */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
              <h2 className="mb-3 text-base font-bold text-slate-900">
                {ak.waterfallTitle}
              </h2>
              <RealCostWaterfallChart
                result={result}
                worstCase={worstCase}
                labels={ak.waterfallSteps}
              />
              <p className="mt-2 text-xs text-slate-500">
                {lang === "hi"
                  ? result.medicinesSaving.noteHi
                  : result.medicinesSaving.noteEn}
              </p>
            </section>

            <div className="space-y-6 lg:col-span-5">
              {/* Indirect Costs Breakdown */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Users className="h-4 w-4 text-[#0F766E]" />
                  <span>{ak.indirectBreakdownTitle}</span>
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between rounded-xl bg-slate-50 px-3 py-2">
                    <span className="text-slate-600">
                      {ak.travelLabel} ({result.distanceKm} km ·{" "}
                      {result.indirectCosts.trips} {ak.tripsUnit})
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatInr(result.indirectCosts.travel)}
                    </span>
                  </div>
                  <div className="flex justify-between rounded-xl bg-slate-50 px-3 py-2">
                    <span className="text-slate-600">{ak.lodgingLabel}</span>
                    <span className="font-bold text-slate-900">
                      {formatInr(result.indirectCosts.lodgingAndFood)}
                    </span>
                  </div>
                  <div className="flex justify-between rounded-xl bg-slate-50 px-3 py-2">
                    <span className="text-slate-600">{ak.wagesLabel}</span>
                    <span className="font-bold text-slate-900">
                      {formatInr(result.indirectCosts.lostWages)}
                    </span>
                  </div>
                </div>
              </section>

              {/* Affordability Meter */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Wallet className="h-4 w-4 text-[#0F766E]" />
                    <span>{ak.affordabilityTitle}</span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      result.affordability.status === "Comfortable"
                        ? "bg-emerald-100 text-emerald-800"
                        : result.affordability.status === "Tight"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {result.affordability.status}
                  </span>
                </div>

                <p className="mt-2 text-xs font-medium text-slate-700">
                  {ak.affordabilityStatuses[result.affordability.status]}
                </p>

                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      result.affordability.status === "Comfortable"
                        ? "bg-emerald-600"
                        : result.affordability.status === "Tight"
                        ? "bg-amber-500"
                        : "bg-red-600"
                    }`}
                    style={{
                      width: `${
                        result.realOutOfPocket.p90 > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (result.affordability.savings /
                                  result.realOutOfPocket.p90) *
                                  100
                              )
                            )
                          : 100
                      }%`,
                    }}
                  />
                </div>

                {result.affordability.shortfallP90 > 0 && (
                  <p className="mt-2 text-xs font-bold text-red-700">
                    {ak.shortfallLabel}:{" "}
                    {formatInr(result.affordability.shortfallP90)}
                  </p>
                )}
              </section>
            </div>
          </div>

          {/* Ranked Ways to Reduce Your Cost */}
          {result.levers.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-5 w-5 text-[#0F766E]" />
                <h2 className="text-lg font-bold text-slate-900">
                  {ak.leversTitle}
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">{ak.leversSub}</p>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {result.levers.map((lever) => (
                  <div
                    key={lever.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-teal-200/80 bg-teal-50/40 p-4"
                  >
                    <p className="text-sm font-semibold text-slate-800">
                      {lang === "hi" ? lever.titleHi : lever.titleEn}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                        <IndianRupee className="h-3 w-3" />−
                        {formatInr(lever.savingsInr)}
                      </span>
                      {(lever.targetHospitalId || lever.targetRoomType) && (
                        <button
                          type="button"
                          onClick={() => handleApplyLever(lever)}
                          className="min-h-[36px] rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#115E59]"
                        >
                          {ak.applyLever}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="flex justify-start">
            <button
              type="button"
              onClick={() => setStep(0)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Building2 className="h-4 w-4 text-[#0F766E]" />
              <span>{ak.steps[0]}</span>
            </button>
          </div>
        </div>
      )}

      {/* Required Disclaimers Footer */}
      <div
        role="note"
        className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs font-medium text-amber-900"
      >
        <div className="flex items-center gap-2 font-bold">
          <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" />
          <span>SYNTHETIC DATA & ELIGIBILITY NOTICE</span>
        </div>
        <ul className="list-disc space-y-1 pl-5">
          {ak.disclaimers.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function AsliKharchaPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      }
    >
      <AsliKharchaContent />
    </Suspense>
  );
}
