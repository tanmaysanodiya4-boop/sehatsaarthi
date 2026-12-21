"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  LocateFixed,
  Lock,
  MapPin,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useLang } from "@/lib/i18n";
import { useDataTrust } from "@/lib/dataProvider";
import { useLocation } from "@/lib/locationProvider";
import { CITY_CENTERS } from "@/lib/geo";
import type { SelectedTown } from "@/lib/location";

export function LocationPermissionSheet() {
  const { lang } = useLang();
  const { towns, cities } = useDataTrust();
  const {
    status,
    errorReason,
    selectedTown,
    sheetOpen,
    closeSheet,
    requestLocation,
    selectTown,
    dismissPrompt,
  } = useLocation();

  const [showTownPicker, setShowTownPicker] = useState(
    status === "denied" || status === "unavailable"
  );
  const [query, setQuery] = useState("");

  // Combine MP district cities + regional towns/villages with deduped names
  const allPlaceOptions = useMemo<SelectedTown[]>(() => {
    const map = new Map<string, SelectedTown>();

    for (const c of cities) {
      map.set(c.name.toLowerCase(), {
        id: c.id,
        name: c.name,
        lat: c.lat,
        lng: c.lng,
        tierLabel: c.tier_label,
        district: c.name,
      });
    }
    for (const tw of towns) {
      if (!map.has(tw.name.toLowerCase())) {
        map.set(tw.name.toLowerCase(), {
          id: tw.id,
          name: tw.name,
          lat: tw.lat,
          lng: tw.lng,
          district: tw.district,
        });
      }
    }
    // Guarantee core 3 cities if snapshot hasn't hydrated yet
    (["Bhopal", "Indore", "Jabalpur"] as const).forEach((cName) => {
      if (!map.has(cName.toLowerCase())) {
        map.set(cName.toLowerCase(), {
          id: `city-${cName.toLowerCase()}`,
          name: cName,
          lat: CITY_CENTERS[cName].lat,
          lng: CITY_CENTERS[cName].lng,
          tierLabel: "Y",
          district: cName,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [cities, towns]);

  const filteredPlaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allPlaceOptions.slice(0, 12);
    return allPlaceOptions
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.district && p.district.toLowerCase().includes(q))
      )
      .slice(0, 15);
  }, [allPlaceOptions, query]);

  if (!sheetOpen) return null;

  const isDenied = status === "denied";
  const isPrompting = status === "prompting";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="loc-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-5 pb-7 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-200">
              <MapPin className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="loc-sheet-title"
                className="text-base font-extrabold text-slate-900 sm:text-lg"
              >
                {lang === "hi"
                  ? "नज़दीकी अस्पताल और दूरी देखें"
                  : "Find Care Nearest to You"}
              </h2>
              <p className="flex items-center gap-1 text-[11px] font-medium text-brand-700">
                <Lock className="h-3 w-3" />
                <span>
                  {lang === "hi"
                    ? "डेटा आपके डिवाइस पर ही रहता है (30 मि सत्र)"
                    : "Private — coordinates stay on your device (30m session)"}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissPrompt}
            aria-label={lang === "hi" ? "बंद करें" : "Close"}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {lang === "hi"
            ? "सबसे नज़दीकी देखभाल और सटीक दूरी दिखाने के लिए लोकेशन की अनुमति दें। यह आपके डिवाइस पर ही रहती है और सर्वर पर सेव नहीं होती।"
            : "Allow location to show the nearest care and distances. It stays on your device."}
        </p>

        {/* Browser denial explanation + re-enable steps */}
        {isDenied && (
          <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold">
              <Settings className="h-4 w-4 text-amber-700" />
              <span>
                {lang === "hi"
                  ? "ब्राउज़र में लोकेशन अनुमति बंद है"
                  : "Location permission is blocked in your browser"}
              </span>
            </div>
            <p className="leading-relaxed text-amber-900">
              {lang === "hi"
                ? "फिर से चालू करने के लिए: एड्रेस बार में ताला/सेटिंग्स आइकन खोलें -> Location -> Allow चुनें, फिर पेज रीलोड करें। तब तक नीचे अपना शहर/कस्बा चुनें।"
                : "To enable: click the lock or site-settings icon in your address bar -> Site settings -> Location -> Allow, then reload. Meanwhile, pick your town below."}
            </p>
          </div>
        )}

        {/* Timeout / insecure context / stale note */}
        {status === "unavailable" && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              {errorReason === "insecure_context"
                ? lang === "hi"
                  ? "GPS के लिए सुरक्षित HTTPS कनेक्शन आवश्यक है। कृपया नीचे अपना कस्बा चुनें।"
                  : "Browser GPS requires HTTPS (or localhost). Please choose your town below."
                : lang === "hi"
                ? "GPS सिग्नल समय पर नहीं मिल पाया। नीचे अपना शहर/कस्बा चुनें या दोबारा प्रयास करें।"
                : "Could not lock GPS in time. Please pick your town below or try again."}
            </span>
          </div>
        )}

        {status === "stale" && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            {lang === "hi"
              ? "आपका पिछला GPS स्थान 30 मिनट बाद समाप्त हो गया है। अपडेट करने के लिए अनुमति दें या कस्बा चुनें।"
              : "Your previous GPS check expired after 30 minutes for privacy. Refresh or pick a town below."}
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="mt-4 space-y-2.5">
          {!isDenied && (
            <button
              type="button"
              disabled={isPrompting}
              onClick={requestLocation}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-brand-800 disabled:opacity-60"
            >
              <LocateFixed className="h-4 w-4" />
              <span>
                {isPrompting
                  ? lang === "hi"
                    ? "लोकेशन प्राप्त की जा रही है..."
                    : "Getting location..."
                  : lang === "hi"
                  ? "लोकेशन की अनुमति दें"
                  : "Allow location"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowTownPicker((v) => !v)}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-brand-700/40 bg-brand-50/70 px-5 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-100"
          >
            <Search className="h-4 w-4" />
            <span>
              {lang === "hi"
                ? "इसके बजाय अपना कस्बा चुनें"
                : "Choose my town instead"}
            </span>
          </button>

          {!isDenied && !showTownPicker && (
            <button
              type="button"
              onClick={dismissPrompt}
              className="flex min-h-[42px] w-full items-center justify-center rounded-2xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100"
            >
              {lang === "hi" ? "अभी नहीं" : "Not now"}
            </button>
          )}
        </div>

        {/* Typeahead Town/City Selector */}
        {(showTownPicker || isDenied || status === "unavailable") && (
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === "hi"
                    ? "शहर या कस्बा खोजें (जैसे भोपाल, विदिशा, मंडला)..."
                    : "Search MP city, town or village..."
                }
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-brand-700 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {filteredPlaces.length === 0 ? (
                <p className="p-3 text-center text-xs text-slate-500">
                  {lang === "hi" ? "कोई कस्बा नहीं मिला" : "No matching town found"}
                </p>
              ) : (
                filteredPlaces.map((place) => {
                  const isSel = selectedTown?.id === place.id;
                  return (
                    <button
                      key={`${place.id}-${place.name}`}
                      type="button"
                      onClick={() => selectTown(place)}
                      className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                        isSel
                          ? "bg-brand-50 text-brand-700"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span>
                        {place.name}
                        {place.district && place.district !== place.name
                          ? ` (${place.district})`
                          : ""}
                        {place.tierLabel ? ` · Tier ${place.tierLabel}` : ""}
                      </span>
                      {isSel && <Check className="h-4 w-4 text-brand-700" />}
                    </button>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={closeSheet}
              className="w-full py-1.5 text-center text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {lang === "hi" ? "बंद करें" : "Not now"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
