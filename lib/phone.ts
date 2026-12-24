/** Numbers our data uses when a hospital's own number is missing. They reach the ambulance line, not the hospital. */
const NOT_THE_HOSPITAL = new Set(["108", "112"]);

/**
 * A dialable link for a hospital's own number, or null when we do not have one, so a "Call" button
 * never quietly rings 108. Records can hold several numbers ("0755-1, 0755-2"): the first is used.
 */
export function hospitalTel(raw: string | null | undefined): string | null {
  const first = (raw ?? "").split(/[;,/]/)[0].replace(/[^\d+]/g, "");
  if (first.replace(/\D/g, "").length < 6 || NOT_THE_HOSPITAL.has(first)) return null;
  return `tel:${first}`;
}
