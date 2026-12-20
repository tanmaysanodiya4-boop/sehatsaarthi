"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Circle,
  ClipboardList,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  getAllHospitals,
  getAllTreatments,
  getHospitalById,
  getTreatmentById,
} from "@/lib/data";
import { estimate } from "@/lib/costEstimator";
import { useLang } from "@/lib/i18n";
import {
  buildIcsCalendar,
  usePlans,
  type ExpenseCategory,
  type HealthPlan,
  type PlanCheckpoint,
} from "@/lib/planStore";
import { buildInitialChecklist } from "@/lib/planTemplates";
import type { AgeBand } from "@/lib/costModel";
import type { City, HospitalType, RoomType } from "@/lib/types";
import { TreatmentPicker } from "@/components/TreatmentPicker";
import { ExpenseCategoryDonut } from "@/components/PlanCharts";
import { UpcomingRemindersBanner } from "@/components/UpcomingRemindersBanner";
import { formatInr } from "@/components/CostCharts";

const CITIES: City[] = ["Bhopal", "Indore", "Jabalpur"];
const ROOM_TYPES: RoomType[] = ["general", "semi-private", "private"];
const AGE_BANDS: AgeBand[] = ["0-17", "18-35", "36-55", "56+"];
const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "consultation",
  "diagnostics",
  "procedure",
  "medicines",
  "travel",
  "other",
];

function getDefaultTargetDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d.toISOString().slice(0, 10);
}

function getTodayDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function downloadIcsFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function PlanPage() {
  const { lang, t } = useLang();
  const pp = t.planPage;
  const cp = t.costPage;

  const {
    plans,
    profile,
    pendingPlan,
    hydrated,
    createPlan,
    deletePlan,
    addExpense,
    removeExpense,
    addCheckpoint,
    removeCheckpoint,
    toggleCheckpoint,
    saveProfile,
    clearPendingPlan,
    clearAllPlanData,
  } = usePlans();

  const treatments = useMemo(() => getAllTreatments(), []);
  const hospitals = useMemo(() => getAllHospitals(), []);

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create Plan Form State
  const [treatmentId, setTreatmentId] = useState<string>(
    treatments[3]?.id ?? "trt-04"
  );
  const [hospitalId, setHospitalId] = useState<string>("");
  const [city, setCity] = useState<City>("Bhopal");
  const [roomType, setRoomType] = useState<RoomType>("general");
  const [budgetInput, setBudgetInput] = useState<string>("55000");
  const [targetDate, setTargetDate] = useState<string>(getDefaultTargetDate());
  const [formError, setFormError] = useState<string | null>(null);

  // Add Checkpoint State
  const [newChkTitle, setNewChkTitle] = useState("");
  const [newChkDate, setNewChkDate] = useState(getTodayDate());
  const [newChkTime, setNewChkTime] = useState("10:00");
  const [newChkCost, setNewChkCost] = useState("0");

  // Add Expense State
  const [expCategory, setExpCategory] =
    useState<ExpenseCategory>("consultation");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(getTodayDate());
  const [expNote, setExpNote] = useState("");
  const [expError, setExpError] = useState<string | null>(null);

  // Notifications State
  const [notifStatus, setNotifStatus] = useState<
    "idle" | "granted" | "denied"
  >("idle");

  // Local Health Profile State (only persisted when consentGiven is checked)
  const [consentGiven, setConsentGiven] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileAge, setProfileAge] = useState<AgeBand>("18-35");
  const [profileCity, setProfileCity] = useState<City>("Bhopal");
  const [profileConditions, setProfileConditions] = useState("");
  const [profileInsurance, setProfileInsurance] = useState(false);
  const [profileToast, setProfileToast] = useState<string | null>(null);

  // Sync profile inputs once loaded from localStorage
  useEffect(() => {
    if (profile) {
      setConsentGiven(profile.consentGiven);
      setProfileName(profile.name);
      setProfileAge(profile.ageBand);
      setProfileCity(profile.city);
      setProfileConditions(profile.knownConditions);
      setProfileInsurance(profile.hasInsurance);
    }
  }, [profile]);

  // Select first plan automatically when plans load if none selected
  useEffect(() => {
    if (!selectedPlanId && plans.length > 0 && !showCreateForm) {
      setSelectedPlanId(plans[0].id);
    } else if (
      selectedPlanId &&
      !plans.some((p) => p.id === selectedPlanId)
    ) {
      setSelectedPlanId(plans[0]?.id ?? null);
    }
  }, [plans, selectedPlanId, showCreateForm]);

  // Update default upper-range budget whenever create-form treatment/hospital/city/room changes
  const computeSuggestedUpperBudget = (
    trtId: string,
    hospId: string,
    c: City,
    rt: RoomType
  ) => {
    const hosp = hospId ? getHospitalById(hospId) : undefined;
    const hType: HospitalType = hosp?.type ?? "private";
    const est = estimate({
      treatmentId: trtId,
      city: hosp?.city ?? c,
      cityTier: hosp?.tier,
      hospitalType: hType,
      roomType: rt,
    });
    return est?.range.high ?? 25000;
  };

  useEffect(() => {
    const suggested = computeSuggestedUpperBudget(
      treatmentId,
      hospitalId,
      city,
      roomType
    );
    setBudgetInput(String(suggested));
  }, [treatmentId, hospitalId, city, roomType]);

  // Prefill Create Form from "sehat_pending_plan" when user accepts prompt
  const handleStartFromPending = () => {
    if (!pendingPlan) return;
    const hosp = pendingPlan.hospitalId
      ? getHospitalById(pendingPlan.hospitalId)
      : undefined;
    const nextTreatmentId =
      getTreatmentById(pendingPlan.treatmentId)?.id ?? treatments[0].id;
    const nextCity = hosp?.city ?? pendingPlan.city ?? "Bhopal";
    const nextRoom = pendingPlan.roomType ?? "general";

    setTreatmentId(nextTreatmentId);
    setHospitalId(hosp?.id ?? "");
    setCity(nextCity);
    setRoomType(nextRoom);
    if (pendingPlan.estimatedCost) {
      setBudgetInput(String(Math.round(pendingPlan.estimatedCost * 1.15)));
    }
    setShowCreateForm(true);
  };

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const numericBudget = Number(budgetInput);
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      setFormError("Please enter a valid positive budget amount.");
      return;
    }
    if (!targetDate) {
      setFormError("Please select a target date.");
      return;
    }

    setFormError(null);
    const trt = getTreatmentById(treatmentId) ?? treatments[0];
    const hosp = hospitalId ? getHospitalById(hospitalId) : undefined;
    const effectiveCity = hosp?.city ?? city;

    const checkpoints = buildInitialChecklist({
      treatmentId: trt.id,
      city: effectiveCity,
      hospitalType: hosp?.type ?? "private",
      roomType,
      targetDate,
      lang,
    });

    const created = createPlan({
      treatmentId: trt.id,
      treatmentName: trt.name,
      hospitalId: hosp?.id,
      hospitalName: hosp?.name,
      city: effectiveCity,
      roomType,
      budget: Math.round(numericBudget),
      targetDate,
      checkpoints,
      expenses: [],
    });

    clearPendingPlan();
    setShowCreateForm(false);
    setSelectedPlanId(created.id);
  };

  const activePlan: HealthPlan | undefined = useMemo(
    () => plans.find((p) => p.id === selectedPlanId),
    [plans, selectedPlanId]
  );

  const handleAddChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan || !newChkTitle.trim()) return;
    addCheckpoint(activePlan.id, {
      title: newChkTitle.trim(),
      dueDate: newChkDate || getTodayDate(),
      reminderTime: newChkTime || "10:00",
      estimatedCost: Math.max(0, Math.round(Number(newChkCost) || 0)),
    });
    setNewChkTitle("");
    setNewChkCost("0");
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan) return;
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setExpError("Enter an amount greater than 0.");
      return;
    }
    setExpError(null);
    addExpense(activePlan.id, {
      category: expCategory,
      amount: Math.round(amt),
      date: expDate || getTodayDate(),
      note: expNote.trim(),
    });
    setExpAmount("");
    setExpNote("");
  };

  const handleEnableBrowserNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifStatus("denied");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setNotifStatus("granted");
      new Notification("SehatSaarthi", {
        body: pp.notifsEnabled,
      });
    } else {
      setNotifStatus("denied");
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentGiven) return;
    saveProfile({
      consentGiven: true,
      name: profileName.trim(),
      ageBand: profileAge,
      city: profileCity,
      knownConditions: profileConditions.trim(),
      hasInsurance: profileInsurance,
      updatedAt: new Date().toISOString(),
    });
    setProfileToast(pp.profileSavedMsg);
    setTimeout(() => setProfileToast(null), 3000);
  };

  const handleDeleteAllData = () => {
    clearAllPlanData();
    setSelectedPlanId(null);
    setConsentGiven(false);
    setProfileName("");
    setProfileConditions("");
    setProfileInsurance(false);
    setProfileToast(pp.deleteAllConfirm);
    setTimeout(() => setProfileToast(null), 3500);
  };

  const activePlanStats = useMemo(() => {
    if (!activePlan) return null;
    const spent = activePlan.expenses.reduce((s, e) => s + e.amount, 0);
    const pct =
      activePlan.budget > 0
        ? Math.round((spent / activePlan.budget) * 100)
        : 0;
    const doneCount = activePlan.checkpoints.filter((c) => c.done).length;
    const totalCount = activePlan.checkpoints.length;

    const byCat = EXPENSE_CATEGORIES.map((cat) => ({
      category: cat,
      label: pp.categories[cat],
      amount: activePlan.expenses
        .filter((e) => e.category === cat)
        .reduce((s, e) => s + e.amount, 0),
    }));

    return {
      spent,
      pct,
      remaining: activePlan.budget - spent,
      doneCount,
      totalCount,
      byCat,
    };
  }, [activePlan, pp.categories]);

  const pendingTreatment = pendingPlan
    ? getTreatmentById(pendingPlan.treatmentId)
    : undefined;
  const pendingHospital = pendingPlan?.hospitalId
    ? getHospitalById(pendingPlan.hospitalId)
    : undefined;

  if (!hydrated) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="print:hidden flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {pp.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{pp.subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {activePlan && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4 text-[#0F766E]" />
              <span>{pp.printBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#115E59]"
          >
            <Plus className="h-4 w-4" />
            <span>{pp.newPlanBtn}</span>
          </button>
        </div>
      </div>

      {/* Upcoming Reminders Banner (Today / Tomorrow / Overdue) */}
      <UpcomingRemindersBanner showOpenPlanLink={false} />

      {/* Pending Plan Selection Prompt from /cost or /compare */}
      {pendingPlan && (
        <div className="print:hidden flex flex-col gap-3 rounded-2xl border-2 border-[#0F766E] bg-teal-50/80 p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F766E]">
              <Sparkles className="h-4 w-4" />
              <span>{pp.pendingPromptTitle}</span>
            </div>
            <p className="text-xs font-medium text-slate-700 sm:text-sm">
              {pendingTreatment?.name ?? pendingPlan.treatmentId}
              {pendingHospital ? ` · ${pendingHospital.name}` : ""}
              {pendingPlan.estimatedCost
                ? ` · ${formatInr(pendingPlan.estimatedCost)}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleStartFromPending}
              className="min-h-[42px] rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
            >
              {pp.pendingCreateBtn}
            </button>
            <button
              type="button"
              onClick={clearPendingPlan}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {pp.pendingDismissBtn}
            </button>
          </div>
        </div>
      )}

      {/* Create New Plan Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreatePlan}
          className="print:hidden space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              {pp.createFormTitle}
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                {pp.treatmentLabel}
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
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                {pp.hospitalLabel}
              </label>
              <select
                value={hospitalId}
                onChange={(e) => {
                  const id = e.target.value;
                  setHospitalId(id);
                  const h = id ? getHospitalById(id) : undefined;
                  if (h) setCity(h.city);
                }}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-[#0F766E] focus:outline-none"
              >
                <option value="">{pp.anyHospital}</option>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.city} · {cp.hospitalTypes[h.type]})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                {pp.cityLabel}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {CITIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCity(c)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold ${
                      city === c
                        ? "border-[#0F766E] bg-[#0F766E] text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {cp.cities[c]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                {pp.roomLabel}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {ROOM_TYPES.map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => setRoomType(rt)}
                    className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-semibold ${
                      roomType === rt
                        ? "border-[#0F766E] bg-[#0F766E] text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {cp.roomTypes[rt]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                {pp.budgetLabel}
              </label>
              <input
                type="number"
                min={100}
                step={100}
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                {pp.targetDateLabel}
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          {formError && (
            <p className="text-xs font-semibold text-red-600">{formError}</p>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="submit"
              className="min-h-[46px] rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#115E59]"
            >
              {pp.createBtn}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[46px] rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {pp.cancelBtn}
            </button>
          </div>
        </form>
      )}

      {/* Plans List + Detail View */}
      {plans.length === 0 ? (
        <div className="print:hidden rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-[#0F766E]">
            <ClipboardList className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">{pp.emptyTitle}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            {pp.emptyDesc}
          </p>
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115E59]"
          >
            <Plus className="h-4 w-4" />
            <span>{pp.newPlanBtn}</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Multi-Plan List Cards */}
          <aside className="print:hidden space-y-3 lg:col-span-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              {pp.plansListTitle} ({plans.length})
            </h2>
            <div className="space-y-3">
              {plans.map((plan) => {
                const spent = plan.expenses.reduce((s, e) => s + e.amount, 0);
                const done = plan.checkpoints.filter((c) => c.done).length;
                const total = plan.checkpoints.length;
                const progress =
                  total > 0 ? Math.round((done / total) * 100) : 0;
                const isActive = plan.id === activePlan?.id;

                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition-all ${
                      isActive
                        ? "border-[#0F766E] bg-teal-50/50 shadow-sm ring-2 ring-[#0F766E]/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {plan.treatmentName}
                      </h3>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {progress}%
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-600">
                      {plan.hospitalName ?? cp.cities[plan.city]} ·{" "}
                      {plan.targetDate}
                    </p>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-[#0F766E]"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                      <span>
                        {done}/{total} {pp.completedWord}
                      </span>
                      <span>
                        {formatInr(spent)} / {formatInr(plan.budget)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right: Active Plan Detail + Printable Summary */}
          {activePlan && activePlanStats && (
            <div className="space-y-6 lg:col-span-8">
              {/* Plan Overview Header */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F766E]">
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 ring-1 ring-teal-200">
                        <Calendar className="h-3.5 w-3.5" />
                        {activePlan.targetDate}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                        {cp.cities[activePlan.city]} ·{" "}
                        {cp.roomTypes[activePlan.roomType]}
                      </span>
                    </div>
                    <h2 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl">
                      {activePlan.treatmentName}
                    </h2>
                    {activePlan.hospitalName && (
                      <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-600">
                        <Building2 className="h-4 w-4 text-[#0F766E]" />
                        <span>{activePlan.hospitalName}</span>
                      </p>
                    )}
                  </div>

                  <div className="print:hidden flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadIcsFile(
                          `${activePlan.treatmentId}-plan.ics`,
                          buildIcsCalendar(
                            activePlan.treatmentName,
                            activePlan.checkpoints,
                            activePlan.hospitalName
                          )
                        )
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-teal-50 hover:text-[#0F766E]"
                    >
                      <CalendarPlus className="h-4 w-4 text-[#0F766E]" />
                      <span>{pp.exportIcsPlan}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => deletePlan(activePlan.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{pp.deletePlanBtn}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Checklist & Calendar Reminders */}
              <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {pp.checklistTitle} ({activePlanStats.doneCount}/
                    {activePlanStats.totalCount})
                  </h3>

                  <button
                    type="button"
                    onClick={handleEnableBrowserNotifications}
                    className="print:hidden inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-teal-50 hover:text-[#0F766E]"
                  >
                    <Bell className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>
                      {notifStatus === "granted"
                        ? pp.notifsEnabled
                        : notifStatus === "denied"
                        ? pp.notifsDenied
                        : pp.enableNotifsBtn}
                    </span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {activePlan.checkpoints.map((chk: PlanCheckpoint) => (
                    <div
                      key={chk.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => toggleCheckpoint(activePlan.id, chk.id)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      >
                        {chk.done ? (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
                        ) : (
                          <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold ${
                              chk.done
                                ? "line-through text-slate-400"
                                : "text-slate-900"
                            }`}
                          >
                            {chk.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {pp.dueLabel}: {chk.dueDate} · {chk.reminderTime}
                            {chk.estimatedCost > 0
                              ? ` · ${pp.estLabel} ${formatInr(
                                  chk.estimatedCost
                                )}`
                              : ""}
                          </p>
                        </div>
                      </button>

                      <div className="print:hidden flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            downloadIcsFile(
                              `${chk.id}.ics`,
                              buildIcsCalendar(
                                activePlan.treatmentName,
                                [chk],
                                activePlan.hospitalName
                              )
                            )
                          }
                          title={pp.exportIcsPlan}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-teal-50 hover:text-[#0F766E]"
                        >
                          {pp.exportIcsItem}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            removeCheckpoint(activePlan.id, chk.id)
                          }
                          aria-label="Remove checkpoint"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Custom Checkpoint */}
                <form
                  onSubmit={handleAddChecklist}
                  className="print:hidden grid gap-2 pt-1 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    value={newChkTitle}
                    onChange={(e) => setNewChkTitle(e.target.value)}
                    placeholder={pp.addChecklistPlaceholder}
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none sm:col-span-5"
                  />
                  <input
                    type="date"
                    value={newChkDate}
                    onChange={(e) => setNewChkDate(e.target.value)}
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 sm:col-span-3"
                  />
                  <input
                    type="time"
                    value={newChkTime}
                    onChange={(e) => setNewChkTime(e.target.value)}
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 sm:col-span-2"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-xl bg-[#0F766E] px-3 text-xs font-bold text-white hover:bg-[#115E59] sm:col-span-2"
                  >
                    {pp.addChecklistBtn}
                  </button>
                </form>
              </section>

              {/* Expense Tracker & Budget Progress */}
              <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-[#0F766E]" />
                    <h3 className="text-base font-bold text-slate-900">
                      {pp.expensesTitle}
                    </h3>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      activePlanStats.pct > 100
                        ? "bg-red-100 text-red-700"
                        : activePlanStats.pct >= 80
                        ? "bg-amber-100 text-amber-800"
                        : "bg-teal-50 text-[#0F766E]"
                    }`}
                  >
                    {activePlanStats.remaining >= 0
                      ? `${pp.remainingLabel}: ${formatInr(
                          activePlanStats.remaining
                        )}`
                      : `${pp.overBudgetLabel}: ${formatInr(
                          Math.abs(activePlanStats.remaining)
                        )}`}
                  </span>
                </div>

                {/* Progress Bar: Teal < 80%, Amber 80-100%, Red > 100% */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>
                      {pp.spentLabel}: {formatInr(activePlanStats.spent)}
                    </span>
                    <span>
                      {pp.budgetWord}: {formatInr(activePlan.budget)} (
                      {activePlanStats.pct}%)
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        activePlanStats.pct > 100
                          ? "bg-red-600"
                          : activePlanStats.pct >= 80
                          ? "bg-amber-500"
                          : "bg-[#0F766E]"
                      }`}
                      style={{
                        width: `${Math.min(100, activePlanStats.pct)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  {/* Add Expense Form + Recorded List */}
                  <div className="space-y-4">
                    <form
                      onSubmit={handleAddExpense}
                      className="print:hidden space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        {pp.addExpenseTitle}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={expCategory}
                          onChange={(e) =>
                            setExpCategory(e.target.value as ExpenseCategory)
                          }
                          className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900"
                        >
                          {EXPENSE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {pp.categories[cat]}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={expAmount}
                          onChange={(e) => setExpAmount(e.target.value)}
                          placeholder={pp.amountLabel}
                          className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={expDate}
                          onChange={(e) => setExpDate(e.target.value)}
                          className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                        />
                        <input
                          type="text"
                          value={expNote}
                          onChange={(e) => setExpNote(e.target.value)}
                          placeholder={pp.noteLabel}
                          className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
                        />
                      </div>
                      {expError && (
                        <p className="text-[11px] font-semibold text-red-600">
                          {expError}
                        </p>
                      )}
                      <button
                        type="submit"
                        className="min-h-[42px] w-full rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
                      >
                        {pp.addExpenseBtn}
                      </button>
                    </form>

                    {activePlan.expenses.length > 0 && (
                      <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-xs">
                        {activePlan.expenses.map((exp) => (
                          <li
                            key={exp.id}
                            className="flex items-center justify-between gap-2 px-3 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-800">
                                {pp.categories[exp.category]}
                                {exp.note ? ` · ${exp.note}` : ""}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {exp.date}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-bold text-slate-900">
                                {formatInr(exp.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  removeExpense(activePlan.id, exp.id)
                                }
                                className="print:hidden rounded p-1 text-slate-400 hover:text-red-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Category Donut Chart */}
                  <div>
                    <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-600">
                      {pp.expenseChartTitle}
                    </p>
                    <ExpenseCategoryDonut
                      data={activePlanStats.byCat}
                      emptyLabel={pp.noExpenses}
                    />
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* Consent-Gated Local Health Profile & Wipe Control */}
      <section className="print:hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0F766E]" />
            <h2 className="text-lg font-bold text-slate-900">
              {pp.profileTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleDeleteAllData}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{pp.deleteAllBtn}</span>
          </button>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
            <span>{pp.consentText}</span>
          </label>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder={pp.nameLabel}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            />
            <select
              value={profileAge}
              onChange={(e) => setProfileAge(e.target.value as AgeBand)}
              aria-label={pp.ageBandLabel}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            >
              {AGE_BANDS.map((ab) => (
                <option key={ab} value={ab}>
                  {pp.ageBandLabel}: {ab}
                </option>
              ))}
            </select>
            <select
              value={profileCity}
              onChange={(e) => setProfileCity(e.target.value as City)}
              aria-label={pp.cityLabel}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {cp.cities[c]}
                </option>
              ))}
            </select>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={profileInsurance}
                onChange={(e) => setProfileInsurance(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
              />
              <span>{pp.insuranceLabel}</span>
            </label>
          </div>

          <input
            type="text"
            value={profileConditions}
            onChange={(e) => setProfileConditions(e.target.value)}
            placeholder={pp.conditionsLabel}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!consentGiven}
              className="min-h-[44px] rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {pp.saveProfileBtn}
            </button>
            {profileToast && (
              <span className="text-xs font-semibold text-[#0F766E]">
                {profileToast}
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Footer Note */}
      <div
        role="note"
        className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>{pp.footerDisclaimer}</span>
      </div>
    </div>
  );
}
