import { CITY_CENTERS } from "@/lib/geo";

const centres = new Set(Object.values(CITY_CENTERS).map((c) => `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`));

/**
 * True when a doctor list request says nothing about the person: no typed search, and a place that is one of our
 * city centres (what we use when somebody has not shared a location). Anything else must not be kept anywhere.
 */
export function isSharedDoctorQuery(sp: URLSearchParams): boolean {
  if ((sp.get("search") ?? "").trim()) return false;
  const lat = sp.get("lat") ?? "";
  const lng = sp.get("lng") ?? "";
  if (!lat && !lng) return true;
  return centres.has(`${lat},${lng}`);
}
