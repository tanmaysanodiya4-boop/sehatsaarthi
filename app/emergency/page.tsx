"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ambulance,
  ArrowRight,
  HeartPulse,
  LocateFixed,
  MapPin,
  PhoneCall,
  ShieldAlert,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useLocation } from "@/lib/locationProvider";
import { LocationChip } from "@/components/LocationChip";
import { EmergencyHospitalPrefs } from "@/components/EmergencyHospitalPrefs";
import { useEmergencyPrefs } from "@/lib/emergencyPrefs";
import { CalmEmergency } from "@/components/emergency/CalmEmergency";
import { EmergencyPhone } from "@/components/emergency/EmergencyPhone";
import { normalizeIndianMobile } from "@/lib/business";
import {
  guessEmergencyCondition,
  isEmergencyCondition,
  type EmergencyCondition,
} from "@/lib/emergencyCondition";

const PRESET_LOCATIONS = [
  { id: "bhopal", label: "Bhopal Centre (MP Nagar)", lat: 23.2332, lng: 77.4343 },
  { id: "indore", label: "Indore Centre (Vijay Nagar)", lat: 22.7533, lng: 75.8937 },
  { id: "vidisha", label: "Vidisha Town (Tier 3)", lat: 23.5251, lng: 77.8081 },
  { id: "jabalpur", label: "Jabalpur Centre", lat: 23.1815, lng: 79.9864 },
];

export default function EmergencyPage() {
  const { lang } = useLang();
  const router = useRouter();
  const sharedLoc = useLocation();
  const { prefs: emergencyPrefs } = useEmergencyPrefs();

  const [conditionType, setConditionType] = useState("cardiac");
  const [notesShort, setNotesShort] = useState("");
  const [phone, setPhone] = useState("");
  const contactPhone = normalizeIndianMobile(phone);
  const [selectedPreset, setSelectedPreset] = useState("bhopal");
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: PRESET_LOCATIONS[0].lat,
    lng: PRESET_LOCATIONS[0].lng,
  });
  const [geoLabel, setGeoLabel] = useState(PRESET_LOCATIONS[0].label);
  const [gpsTracking, setGpsTracking] = useState(false);

  // Sync shared LocationProvider coordinates if user granted GPS or chose town
  React.useEffect(() => {
    if (sharedLoc.hasExplicitLocation) {
      setCoords(sharedLoc.coords);
      setGeoLabel(lang === "hi" ? sharedLoc.labelHi : sharedLoc.labelEn);
      setGpsTracking(true);
    }
  }, [sharedLoc.hasExplicitLocation, sharedLoc.coords, sharedLoc.labelEn, sharedLoc.labelHi, lang]);
  const [consentLocation, setConsentLocation] = useState(false);
  // The consent sentence names what is shared, so adding or removing the number needs a new tick.
  React.useEffect(() => setConsentLocation(false), [contactPhone]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Calm mode first: one screen, location + ambulance dispatch. Full options one tap away.
  const [mode, setMode] = useState<"calm" | "full">("calm");
  const [initialCondition, setInitialCondition] = useState<EmergencyCondition | null>(null);
  const [fromAssistant, setFromAssistant] = useState(false);
  const watchIdRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const c = q.get("condition");
    if (isEmergencyCondition(c)) setInitialCondition(c);
    else if (q.get("q")) setInitialCondition(guessEmergencyCondition(q.get("q")));
    if (q.get("from") === "assistant") setFromAssistant(true);
    if (q.get("view") === "full") setMode("full");
    // Continuously watch GPS location when available for ambulance dispatch.
    if (!sharedLoc.hasExplicitLocation && navigator.geolocation) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          setCoords({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
          });
          setGeoLabel(
            lang === "hi"
              ? "लाइव GPS लोकेशन ट्रैक हो रही है"
              : "Live GPS location tracked"
          );
          setGpsTracking(true);
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8_000, maximumAge: 15_000 }
      );
    }
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg("Browser GPS is unavailable. Select nearest city center below.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setGeoLabel(
          `GPS (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`
        );
        setGpsTracking(true);
        setErrorMsg(null);
      },
      () => {
        setErrorMsg("Location permission denied; using selected city center.");
      },
      { enableHighAccuracy: true, timeout: 6_000 }
    );
  };

  const handlePresetChange = (id: string) => {
    setSelectedPreset(id);
    const p = PRESET_LOCATIONS.find((x) => x.id === id);
    if (p) {
      setCoords({ lat: p.lat, lng: p.lng });
      setGeoLabel(p.label);
      setGpsTracking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendAlert({ conditionType, notes: notesShort, consent: consentLocation });
  };

  const sendAlert = async (input: {
    conditionType: string;
    notes: string;
    consent: boolean;
  }) => {
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/emergency", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conditionType: input.conditionType,
          notesShort: input.notes,
          lat: coords.lat,
          lng: coords.lng,
          contactPhone: contactPhone ?? undefined,
          consentLocation: input.consent,
          preferredFacilityIds: emergencyPrefs.map((h) => h.id),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        alertId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.alertId) {
        setErrorMsg(
          json.error ||
            "Could not broadcast prototype alert. Please call 108 immediately."
        );
        setSubmitting(false);
        return;
      }
      try {
        // Remember which hospitals were the user's own choice, for the status screen.
        window.sessionStorage.setItem(
          `sehat_alert_prefs_${json.alertId}`,
          JSON.stringify(emergencyPrefs.map((h) => h.id))
        );
      } catch {
        /* ignore */
      }
      router.push(`/emergency/${json.alertId}`);
      return; // stay "sending" until the status page opens
    } catch {
      setErrorMsg(
        lang === "hi"
          ? "अलर्ट नहीं जा सका (नेटवर्क)। तुरंत 108 पर कॉल करें।"
          : "Could not send the alert (network). Call 108 now."
      );
    }
    setSubmitting(false);
  };

  if (mode === "calm") {
    return (
      <CalmEmergency
        lang={lang === "hi" ? "hi" : "en"}
        locationLabel={geoLabel}
        coords={coords}
        gpsTracking={gpsTracking}
        savedCount={emergencyPrefs.length}
        initialCondition={initialCondition}
        fromAssistant={fromAssistant}
        sending={submitting}
        error={errorMsg}
        phone={phone}
        onPhone={setPhone}
        onUseGps={handleUseGps}
        onSend={({ conditionType: c }) => {
          setConditionType(c);
          void sendAlert({
            conditionType: c,
            notes: fromAssistant ? "Sent from Saarthi AI danger-sign check" : "",
            consent: true,
          });
        }}
        onMore={() => {
          setMode("full");
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <button
        type="button"
        onClick={() => {
          setMode("calm");
          window.scrollTo({ top: 0 });
        }}
        className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
      >
        ← {lang === "hi" ? "आसान इमरजेंसी स्क्रीन" : "Simple emergency screen"}
      </button>
      {/* Prototype Disclosure Banner */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950 sm:text-sm"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <span>
          {lang === "hi"
            ? "प्रोटोटाइप केवल: यह डेमो किसी वास्तविक अस्पताल या एम्बुलेंस सेवा से संपर्क नहीं करता। वास्तविक आपातकाल में तुरंत 108 पर कॉल करें।"
            : "Prototype. No real hospital is contacted. In a real emergency call 108."}
        </span>
      </div>

      {/* FIRST: Big Red 108 and 112 Call Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LocationChip />
      </div>
      <section className="rounded-2xl border-2 border-red-500 bg-red-600 p-6 text-white shadow-lg space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
            <Ambulance className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold sm:text-3xl">
              {lang === "hi"
                ? "तत्काल आपातकालीन सहायता"
                : "Immediate Emergency Help"}
            </h1>
            <p className="text-xs text-red-100 sm:text-sm">
              {lang === "hi"
                ? "सीने में दर्द, सांस रुकने, स्ट्रोक या भारी रक्तस्राव में पहले 108 या 112 पर कॉल करें।"
                : "For chest pain, breathing distress, stroke signs, or heavy bleeding, call 108 or 112 first."}
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href="tel:108"
            className="inline-flex min-h-[58px] items-center justify-center gap-3 rounded-2xl bg-white px-6 py-3 text-lg font-extrabold text-red-700 shadow-md hover:bg-red-50"
          >
            <PhoneCall className="h-6 w-6" />
            <span>{lang === "hi" ? "108 पर कॉल करें (एम्बुलेंस)" : "Call 108 (Ambulance)"}</span>
          </a>

          <a
            href="tel:112"
            className="inline-flex min-h-[58px] items-center justify-center gap-3 rounded-2xl border-2 border-white/70 bg-red-700 px-6 py-3 text-lg font-extrabold text-white shadow-md hover:bg-red-800"
          >
            <PhoneCall className="h-6 w-6" />
            <span>{lang === "hi" ? "112 पर कॉल करें (आपातकाल)" : "Call 112 (National Emergency)"}</span>
          </a>
        </div>

        <Link
          href="/hospitals?mode=emergency"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-800/80 px-4 py-2 text-xs font-bold text-white hover:bg-red-900"
        >
          <MapPin className="h-4 w-4" />
          <span>
            {lang === "hi"
              ? "नज़दीकी आपातकालीन अस्पताल मानचित्र देखें"
              : "Browse Nearest Emergency Hospitals Map"}
          </span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      {/* First-Aid Reminders */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <HeartPulse className="h-5 w-5 text-red-600" />
          <span>
            {lang === "hi" ? "एम्बुलेंस आने तक प्राथमिक सावधानियां" : "Immediate First-Aid Reminders"}
          </span>
        </h2>
        <ul className="grid gap-2 text-xs text-slate-700 sm:grid-cols-2 sm:text-sm">
          <li className="rounded-xl bg-slate-50 p-3">
            {lang === "hi"
              ? "• शांत रहें और यदि सीने में दर्द या चक्कर हो तो स्वयं वाहन न चलाएं।"
              : "• Stay calm and NEVER drive yourself if having chest pain, dizziness, or severe bleeding."}
          </li>
          <li className="rounded-xl bg-slate-50 p-3">
            {lang === "hi"
              ? "• मरीज को आरामदायक स्थिति में लिटाएं/बैठाएं और कसे कपड़े ढीले करें।"
              : "• Keep the patient seated/lying safely, loosen tight clothing, and maintain open airflow."}
          </li>
          <li className="rounded-xl bg-slate-50 p-3">
            {lang === "hi"
              ? "• बेहोशी होने पर बिना डॉक्टर की सलाह के कुछ भी खिलाएं या पिलाएं नहीं।"
              : "• Do not give food, water, or unprescribed pills if drowsy, choking, or unconscious."}
          </li>
          <li className="rounded-xl bg-slate-50 p-3">
            {lang === "hi"
              ? "• आधार/आयुष्मान कार्ड और पुरानी दवाइयों की सूची तैयार रखें।"
              : "• Keep ID / Ayushman card and current medication list handy for ER intake."}
          </li>
        </ul>
      </section>

      {/* Optional Prototype Alert Broadcast Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-2xs font-bold text-brand-700">
            <ShieldAlert className="h-3.5 w-3.5" /> Prototype Simulation
          </span>
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
            {lang === "hi"
              ? "वैकल्पिक: नज़दीकी अस्पतालों को लाइव अलर्ट भेजें"
              : "Optional: Alert Nearby Portal Hospitals"}
          </h2>
          <p className="text-xs text-slate-600">
            {lang === "hi"
              ? "यह प्रोटोटाइप पोस्टगिस (PostGIS) से नज़दीकी 3 आपातकालीन अस्पतालों को 10 मिनट का अलर्ट भेजता है — पहला स्वीकार करने वाला अस्पताल जीतता है।"
              : "Selects the 3 nearest emergency-capable hospitals with portal accounts and broadcasts a 10-minute live request (first hospital to accept wins)."}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
              <span>{lang === "hi" ? "आपात स्थिति का प्रकार" : "Condition Type"}</span>
              <select
                value={conditionType}
                onChange={(e) => setConditionType(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
              >
                <option value="cardiac">Cardiac / Chest Pain</option>
                <option value="stroke">Stroke / Sudden Weakness</option>
                <option value="accident">Road Accident / Trauma</option>
                <option value="breathing">Severe Breathing Distress</option>
                <option value="pregnancy">Pregnancy / Maternity Emergency</option>
                <option value="other">Other Urgent Emergency</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
              <span>{lang === "hi" ? "संक्षिप्त विवरण (वैकल्पिक)" : "Short Note (Optional)"}</span>
              <input
                type="text"
                maxLength={200}
                value={notesShort}
                onChange={(e) => setNotesShort(e.target.value)}
                placeholder={
                  lang === "hi"
                    ? "उदा. अचानक सीने में दर्द व पसीना"
                    : "e.g. sudden chest pain and sweating"
                }
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
              />
            </label>
          </div>

          <EmergencyPhone value={phone} onChange={setPhone} hi={lang === "hi"} />

          {/* Location Picker */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                {lang === "hi" ? "आपका स्थान:" : "Alert Origin:"}{" "}
                <span className="text-brand-700">{geoLabel}</span>
              </span>
              <button
                type="button"
                onClick={handleUseGps}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-50"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                <span>{lang === "hi" ? "मेरी GPS लोकेशन लें" : "Use my GPS location"}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {PRESET_LOCATIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePresetChange(p.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    selectedPreset === p.id
                      ? "bg-brand-700 text-white"
                      : "border border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <EmergencyHospitalPrefs lang={lang === "hi" ? "hi" : "en"} />

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={consentLocation}
              onChange={(e) => setConsentLocation(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700"
            />
            <span>
              {contactPhone
                ? lang === "hi"
                  ? "मैं इस अलर्ट के लिए अपनी GPS लोकेशन और फ़ोन नंबर मेरे चुने हुए अस्पतालों और नज़दीकी 3 पोर्टल अस्पतालों के साथ साझा करने की सहमति देता/देती हूँ ताकि एम्बुलेंस भेजी जा सके।"
                  : "I consent to sharing my live GPS location and my phone number with my saved hospitals and the 3 nearest portal hospitals so an ambulance can be dispatched."
                : lang === "hi"
                ? "मैं इस अलर्ट के लिए केवल अपनी GPS लोकेशन मेरे चुने हुए अस्पतालों और नज़दीकी 3 पोर्टल अस्पतालों के साथ साझा करने की सहमति देता/देती हूँ ताकि एम्बुलेंस भेजी जा सके।"
                : "I consent to sharing only my live GPS location with my saved hospitals and the 3 nearest portal hospitals so an ambulance can be dispatched."}
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting || !consentLocation}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
          >
            <Ambulance className="h-4 w-4" />
            <span>
              {submitting
                ? lang === "hi"
                  ? "एम्बुलेंस अलर्ट भेजा जा रहा है..."
                  : "Dispatching Prototype Ambulance Alert..."
                : lang === "hi"
                ? emergencyPrefs.length > 0
                  ? "लोकेशन भेजें और एम्बुलेंस बुलाएँ (मेरे + नज़दीकी अस्पताल)"
                  : "लोकेशन भेजें और एम्बुलेंस बुलाएँ"
                : emergencyPrefs.length > 0
                  ? "Send Location & Dispatch Ambulance (Saved + Nearest)"
                  : "Send Location & Dispatch Ambulance"}
            </span>
          </button>
        </form>
      </section>
    </div>
  );
}
