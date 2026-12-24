"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, ExternalLink, MapPin, PhoneCall } from "lucide-react";
import { matchesSpecialty } from "@/lib/data";
import { computeDistanceMetrics, type Coordinates } from "@/lib/geo";
import { REAL_DOCTORS, REAL_DOCTORS_CHECKED, REAL_DOCTOR_HOSPITALS } from "@/lib/realDoctors";

const FIRST = 6;
const MORE = 12;

/** Real doctors named on two Bhopal hospitals' own websites. Name, department, post and degree only. */
export function RealDoctors({
  hi,
  specialty = "All",
  search = "",
  from,
  facilityId,
}: {
  hi: boolean;
  specialty?: string;
  search?: string;
  from?: Coordinates;
  /** Show one hospital only (hospital details window). */
  facilityId?: string;
}) {
  const [picked, setPicked] = useState<string>("all");
  const [limit, setLimit] = useState(FIRST);
  useEffect(() => setLimit(FIRST), [specialty, search, picked]);

  const hospitals = useMemo(
    () =>
      REAL_DOCTOR_HOSPITALS.filter((h) => !facilityId || h.facilityId === facilityId).map((h) => ({
        ...h,
        km: from ? computeDistanceMetrics(from.lat, from.lng, h.lat, h.lng).straightKm : null,
      })),
    [facilityId, from]
  );
  const found = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return REAL_DOCTORS.filter((d) => {
      const h = hospitals.find((x) => x.key === d.hospital);
      if (!h || !matchesSpecialty(d.specialty, specialty)) return false;
      const text = `${d.name} ${d.nameHi ?? ""} ${d.specialty} ${d.degree} ${h.name} ${h.nameHi}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [hospitals, search, specialty]);
  const shown = picked === "all" ? found : found.filter((d) => d.hospital === picked);
  if (found.length === 0) return null;

  const checked = new Date(REAL_DOCTORS_CHECKED).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" });

  return (
    <section aria-labelledby="real-doctors" className="space-y-5">
      <div>
        <h2 id="real-doctors" className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <BadgeCheck className="h-6 w-6 shrink-0 text-brand-700" />
          {facilityId ? (hi ? "यहाँ के असली डॉक्टर" : "Real doctors here") : hi ? "भोपाल के असली डॉक्टर" : "Real doctors in Bhopal"}
          <span className="font-sans text-base font-semibold text-slate-500">{found.length}</span>
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          {hi ? "OPD का दिन और समय अस्पताल से पूछ लें।" : "Ask the hospital for the OPD day and time."}
        </p>
      </div>

      {hospitals.length > 1 && (
        <div role="group" aria-label={hi ? "अस्पताल चुनें" : "Choose a hospital"} className="flex flex-wrap gap-2.5">
          {[{ key: "all", en: "Both", hi: "दोनों" }, { key: "hamidia", en: "Hamidia", hi: "हमीदिया" }, { key: "bmhrc", en: "BMHRC", hi: "BMHRC" }].map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={picked === c.key}
              onClick={() => setPicked(c.key)}
              className={`min-h-[44px] rounded-full border px-5 text-sm font-semibold ${
                picked === c.key ? "border-brand-700 bg-brand-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
              }`}
            >
              {hi ? c.hi : c.en}
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-sm text-slate-600">{hi ? "इस अस्पताल की सूची में इस विभाग का डॉक्टर नहीं है।" : "This hospital lists no doctor for this department."}</p>
      ) : (
        <ul className={`grid gap-4 ${facilityId ? "sm:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3"}`}>
          {shown.slice(0, limit).map((d) => {
            const h = hospitals.find((x) => x.key === d.hospital)!;
            return (
              <li key={`${d.hospital}-${d.name}-${d.specialty}`} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-5">
                <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-50 text-base font-bold text-brand-700">
                  {d.name.replace(/^Dr\.\s*/, "").charAt(0)}
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-slate-900">{(hi && d.nameHi) || d.name}</p>
                  <p className="mt-0.5 text-sm font-semibold text-brand-700">{d.specialty}</p>
                  {(d.degree || d.post) && <p className="mt-1 text-sm text-slate-600">{[d.post, d.degree].filter(Boolean).join(" · ")}</p>}
                  {!facilityId && (
                    <p className="mt-1 text-sm text-slate-600">
                      {d.hospital === "hamidia" ? (hi ? "हमीदिया अस्पताल" : "Hamidia Hospital") : "BMHRC"}
                      {h.km !== null && ` · ${h.km} km`}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {shown.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + MORE)}
          className="mx-auto flex min-h-[48px] items-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-bold text-slate-800 hover:border-brand-700 hover:text-brand-700"
        >
          {hi ? "और डॉक्टर देखें" : "Show more doctors"}
        </button>
      )}

      <div className="space-y-3 border-t border-slate-200 pt-4 text-sm text-slate-600">
        {hospitals.map((h) => (
          <p key={h.key} className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="font-semibold text-slate-800">{h.key === "hamidia" ? (hi ? "हमीदिया" : "Hamidia") : "BMHRC"}</span>
            {h.phone && (
              <a href={`tel:${h.phone}`} className="inline-flex min-h-[32px] items-center gap-1.5 font-semibold text-brand-700">
                <PhoneCall className="h-4 w-4" /> {h.phone.replace(/^0755/, "0755-")}
              </a>
            )}
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1.5 font-semibold text-brand-700">
              <MapPin className="h-4 w-4" /> {hi ? "रास्ता" : "Directions"}
            </a>
            <a href={h.source} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1.5 font-semibold text-brand-700">
              <ExternalLink className="h-4 w-4" /> {hi ? "अस्पताल की वेबसाइट" : "Hospital website"}
            </a>
          </p>
        ))}
        <p className="text-xs text-slate-500">
          {hi
            ? `नाम अस्पतालों की वेबसाइट से, ${checked} को जाँचे गए। ये डॉक्टर SehatSaarthi से जुड़े नहीं हैं।`
            : `Names are from the hospitals' websites, checked on ${checked}. These doctors are not linked to SehatSaarthi.`}
        </p>
      </div>
    </section>
  );
}
