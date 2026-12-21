"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Award,
  Building2,
  CalendarClock,
  Languages,
  MapPin,
  Navigation,
  PhoneCall,
  RotateCcw,
  Search,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { getAllConditions, getAllSpecialties } from "@/lib/data";
import { useDataTrust } from "@/lib/dataProvider";
import { useLang } from "@/lib/i18n";
import { useLocation } from "@/lib/locationProvider";
import { LocationChip } from "@/components/LocationChip";
import { SensitiveCareBanner } from "@/components/SensitiveCareBanner";
import type { DoctorListing, HospitalType } from "@/lib/types";

const DAYS_OF_WEEK = ["All", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const LANGUAGES = [
  "All",
  "Hindi",
  "English",
  "Malwi",
  "Bundeli",
  "Nimadi",
  "Bagheli",
] as const;

function DoctorsContent() {
  const { lang } = useLang();
  const searchParams = useSearchParams();
  const sharedLoc = useLocation();
  const { treatments } = useDataTrust();

  const urlSpecialty = searchParams.get("specialty") ?? "All";
  const urlCondition = searchParams.get("condition") ?? "";

  const conditions = useMemo(() => getAllConditions(), []);
  const allSpecialties = useMemo(() => getAllSpecialties(), []);

  const [specialty, setSpecialty] = useState<string>(urlSpecialty);
  const [conditionSlug, setConditionSlug] = useState<string>(urlCondition);
  const [searchText, setSearchText] = useState<string>("");
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(50);
  const [feeMax, setFeeMax] = useState<number>(1500);
  const [language, setLanguage] = useState<string>("All");
  const [gender, setGender] = useState<string>("All");
  const [availableDay, setAvailableDay] = useState<string>("All");
  const [hospitalType, setHospitalType] = useState<HospitalType | "All">("All");

  const [doctors, setDoctors] = useState<DoctorListing[]>([]);
  const [mode, setMode] = useState<"live" | "offline">("offline");
  const [feeNote, setFeeNote] = useState<string>(
    "Approximate OPD consultation fee (Modeled); confirm at hospital desk."
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (urlCondition) {
      setConditionSlug(urlCondition);
      const cond = conditions.find((c) => c.slug === urlCondition);
      if (cond) setSpecialty(cond.specialty);
    } else if (urlSpecialty) {
      setSpecialty(urlSpecialty);
    }
  }, [urlSpecialty, urlCondition, conditions]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    const qs = new URLSearchParams({
      lat: String(sharedLoc.coords.lat),
      lng: String(sharedLoc.coords.lng),
      specialty,
      condition: conditionSlug,
      maxDistanceKm: String(maxDistanceKm >= 50 ? 500 : maxDistanceKm),
      feeMax: String(feeMax >= 1500 ? 10000 : feeMax),
      language,
      gender,
      availableDay,
      hospitalType,
      search: searchText.trim(),
      limit: "90",
    });

    fetch(`/api/doctors?${qs.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load doctors");
        return res.json();
      })
      .then((json) => {
        if (!active) return;
        setDoctors(Array.isArray(json.doctors) ? json.doctors : []);
        setMode(json.mode === "live" ? "live" : "offline");
        if (json.feeNote) setFeeNote(json.feeNote);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg(
          lang === "hi"
            ? "डॉक्टर सूची लोड करने में समस्या आई। कृपया पुनः प्रयास करें।"
            : "Could not load doctors right now. Please try again."
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    sharedLoc.coords.lat,
    sharedLoc.coords.lng,
    specialty,
    conditionSlug,
    maxDistanceKm,
    feeMax,
    language,
    gender,
    availableDay,
    hospitalType,
    searchText,
    lang,
  ]);

  const handleReset = () => {
    setSpecialty("All");
    setConditionSlug("");
    setSearchText("");
    setMaxDistanceKm(50);
    setFeeMax(1500);
    setLanguage("All");
    setGender("All");
    setAvailableDay("All");
    setHospitalType("All");
  };

  const isSensitiveSpecialty =
    specialty === "Psychiatry" ||
    specialty === "Clinical Psychology/Counselling";

  return (
    <div className="space-y-6 overflow-x-hidden">
      {/* Header + Location Chip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200">
            <Stethoscope className="h-3.5 w-3.5" />
            <span>
              {lang === "hi"
                ? "स्थान-आधारित डॉक्टर खोज (डेमो प्रोफ़ाइल)"
                : "Location-First Doctor Discovery (Demo Profiles)"}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {lang === "hi"
              ? "नज़दीकी विशेषज्ञ डॉक्टर खोजें"
              : "Find Specialist Doctors Near You"}
          </h1>
          <p className="text-sm text-slate-600">
            {lang === "hi"
              ? "विभाग, स्वास्थ्य समस्या, दूरी, फीस, भाषा, लिंग और OPD दिन के अनुसार खोजें। सभी प्रोफ़ाइल प्रदर्शन के लिए काल्पनिक (Demo) हैं।"
              : "Search by specialty or health condition with distance, fee range, language, gender, OPD days, and hospital category filters. Fictional Demo profiles only."}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <LocationChip />
            <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-900">
              Demo Profiles · Modeled Fees ({mode === "live" ? "Supabase" : "Offline"})
            </span>
          </div>
        </div>
      </div>

      {/* Non-stigmatizing Mental Health Support Banner when relevant */}
      {isSensitiveSpecialty && <SensitiveCareBanner compact />}

      {/* Search & Filter Panel */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-3">
          {/* Free text search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={
                lang === "hi"
                  ? "डॉक्टर, अस्पताल या योग्यता खोजें..."
                  : "Search doctor, hospital, qualification..."
              }
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>

          {/* Specialty filter */}
          <select
            aria-label="Filter by medical specialty"
            value={specialty}
            onChange={(e) => {
              setSpecialty(e.target.value);
              setConditionSlug("");
            }}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 focus:border-[#0F766E] focus:outline-none"
          >
            <option value="All">
              {lang === "hi" ? "सभी विभाग (25)" : "All Specialties (25)"}
            </option>
            {allSpecialties.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {/* Condition filter */}
          <select
            aria-label="Filter by condition"
            value={conditionSlug}
            onChange={(e) => {
              const slug = e.target.value;
              setConditionSlug(slug);
              const found = conditions.find((c) => c.slug === slug);
              if (found) setSpecialty(found.specialty);
            }}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 focus:border-[#0F766E] focus:outline-none"
          >
            <option value="">
              {lang === "hi"
                ? "या स्वास्थ्य समस्या चुनें..."
                : "Or filter by condition..."}
            </option>
            {conditions.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name[lang]} ({c.specialty})
              </option>
            ))}
          </select>
        </div>

        {/* Sliders & Secondary Filters */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 pt-2 border-t border-slate-100">
          {/* Max distance */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>{lang === "hi" ? "दूरी" : "Max Distance"}</span>
              <span className="text-[#0F766E]">
                {maxDistanceKm >= 50
                  ? lang === "hi"
                    ? "कोई भी"
                    : "Any"
                  : `≤ ${maxDistanceKm} km`}
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={50}
              step={2}
              value={maxDistanceKm}
              onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
              className="w-full accent-[#0F766E]"
            />
          </div>

          {/* Max Fee */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>{lang === "hi" ? "अधिकतम फीस" : "Max OPD Fee"}</span>
              <span className="text-[#0F766E]">
                {feeMax >= 1500
                  ? lang === "hi"
                    ? "कोई भी"
                    : "Any"
                  : `≤ ₹${feeMax}`}
              </span>
            </div>
            <input
              type="range"
              min={100}
              max={1500}
              step={100}
              value={feeMax}
              onChange={(e) => setFeeMax(Number(e.target.value))}
              className="w-full accent-[#0F766E]"
            />
          </div>

          {/* Language */}
          <select
            aria-label="Filter by spoken language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l === "All"
                  ? lang === "hi"
                    ? "भाषा: सभी"
                    : "Language: Any"
                  : l}
              </option>
            ))}
          </select>

          {/* Gender */}
          <select
            aria-label="Filter by doctor gender"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800"
          >
            <option value="All">
              {lang === "hi" ? "लिंग: सभी" : "Gender: Any"}
            </option>
            <option value="Female">
              {lang === "hi" ? "महिला डॉक्टर" : "Female"}
            </option>
            <option value="Male">
              {lang === "hi" ? "पुरुष डॉक्टर" : "Male"}
            </option>
          </select>

          {/* Available Day */}
          <select
            aria-label="Filter by available OPD day"
            value={availableDay}
            onChange={(e) => setAvailableDay(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800"
          >
            {DAYS_OF_WEEK.map((d) => (
              <option key={d} value={d}>
                {d === "All"
                  ? lang === "hi"
                    ? "उपलब्ध दिन: कोई भी"
                    : "OPD Day: Any"
                  : d}
              </option>
            ))}
          </select>

          {/* Hospital Type */}
          <select
            aria-label="Filter by hospital category"
            value={hospitalType}
            onChange={(e) =>
              setHospitalType(e.target.value as HospitalType | "All")
            }
            className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800"
          >
            <option value="All">
              {lang === "hi" ? "अस्पताल: सभी" : "Hospital Type: All"}
            </option>
            <option value="government">
              {lang === "hi" ? "सरकारी" : "Government"}
            </option>
            <option value="trust">
              {lang === "hi" ? "ट्रस्ट / चैरिटेबल" : "Trust"}
            </option>
            <option value="private">
              {lang === "hi" ? "निजी" : "Private"}
            </option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>{feeNote}</span>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 font-bold text-[#0F766E] hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{lang === "hi" ? "फ़िल्टर रीसेट करें" : "Reset filters"}</span>
          </button>
        </div>
      </section>

      {/* Results */}
      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : doctors.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-3">
          <p className="text-lg font-bold text-slate-900">
            {lang === "hi"
              ? "चुने गए फ़िल्टर से कोई डॉक्टर नहीं मिला"
              : "No matching doctors found within these filters"}
          </p>
          <p className="text-sm text-slate-600">
            {lang === "hi"
              ? "कृपया दूरी सीमा बढ़ाएं या शहर/विभाग फ़िल्टर रीसेट करें (कुछ टियर-3 कस्बों में सुपर-स्पेशलिस्ट उपलब्धता सीमित हो सकती है)।"
              : "Try widening your radius slider or resetting filters. Note that some specialized mental health or super-specialty clinicians are mainly available in district headquarters or medical colleges."}
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2 text-sm font-bold text-white"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{lang === "hi" ? "सभी फ़िल्टर हटाएं" : "Reset filters"}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-bold text-slate-600">
            {doctors.length}{" "}
            {lang === "hi"
              ? "डॉक्टर प्रोफ़ाइल दूरी के अनुसार क्रमबद्ध"
              : "Demo doctor profiles sorted nearest first"}
          </p>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {doctors.map((d) => {
              const relatedTrt = treatments.find(
                (t) => t.specialty.toLowerCase() === d.specialty.toLowerCase()
              );
              return (
                <article
                  key={`${d.doctorId}-${d.facilityId}`}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all hover:border-[#0F766E]/50"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                        <Award className="h-3 w-3" />
                        Demo profile
                      </span>
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold text-[#0F766E] ring-1 ring-teal-200">
                        {d.specialty}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">
                        {d.displayName}
                      </h2>
                      <p className="text-xs font-medium text-slate-600">
                        {d.qualification} · {d.experienceYears}{" "}
                        {lang === "hi" ? "वर्ष अनुभव" : "yrs exp"} · {d.gender}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                      <p className="flex items-center gap-1.5 font-bold text-slate-800">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                        <span className="truncate">{d.facilityName}</span>
                      </p>
                      <p className="flex items-center gap-1.5 font-semibold text-[#0F766E]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {d.distanceKm} km (~{d.approxRoadKm} km approx. road · ~
                          {d.estimatedMinutes} min approx.)
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 text-slate-600">
                        <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                        <span>{d.opdSchedule}</span>
                      </p>
                      <p className="flex items-center gap-1.5 text-slate-600">
                        <Languages className="h-3.5 w-3.5 shrink-0" />
                        <span>{d.languages.join(", ")}</span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-teal-100 bg-teal-50/50 px-3 py-2 text-xs">
                      <span className="font-semibold text-slate-700">
                        {lang === "hi" ? "अनुमानित OPD फीस" : "Approx. OPD Fee"}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <strong className="text-slate-900">
                          ₹{d.feeMin}–₹{d.feeMax}
                        </strong>
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E] ring-1 ring-teal-200">
                          Modeled
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Navigation className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>{lang === "hi" ? "दिशा" : "Directions"}</span>
                    </a>
                    <Link
                      href={`/hospitals?specialty=${encodeURIComponent(
                        d.specialty
                      )}`}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1.5 font-bold text-white hover:bg-[#115E59]"
                    >
                      <UserRound className="h-3.5 w-3.5" />
                      <span>{lang === "hi" ? "अस्पताल" : "Hospital"}</span>
                    </Link>
                    {relatedTrt && (
                      <Link
                        href={`/cost?treatment=${encodeURIComponent(
                          relatedTrt.id
                        )}`}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-1.5 font-bold text-[#0F766E] hover:bg-teal-100"
                      >
                        <PhoneCall className="h-3 w-3 hidden" />
                        <span>{lang === "hi" ? "खर्च" : "Cost"}</span>
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DoctorsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      }
    >
      <DoctorsContent />
    </Suspense>
  );
}
