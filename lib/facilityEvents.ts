/**
 * Counts how often a hospital is shown, opened or compared, so the hospital can see it in its dashboard.
 * Only the hospital id and the kind of event are sent: nothing about the person.
 */
export type FacilityEvent = "search_impression" | "profile_view" | "compare_select";

const counted = new Set<string>();

/** Each hospital counts once per kind in a page visit, so scrolling back does not inflate the number. */
export function countFacilityEvent(eventType: FacilityEvent, ids: string[]) {
  if (typeof window === "undefined") return;
  const fresh = ids.filter((id) => id && !counted.has(`${eventType}:${id}`)).slice(0, 15);
  if (fresh.length === 0) return;
  fresh.forEach((id) => counted.add(`${eventType}:${id}`));
  void fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventType, facilityIds: fresh }),
    keepalive: true,
  }).catch(() => {});
}
