/**
 * Keeps hospitals that are really in Madhya Pradesh. The map import used a rectangle around the
 * state, so it also brought hospitals from Kota, Raipur, Nagpur and Jhansi, filed under the nearest
 * MP district. A PIN code in the address settles most of them (MP PINs start 45 to 48); the rest are
 * decided by their neighbours in db/build-mp-list.ts and listed in data/mp_border.json.
 *
 * Emergency and "nearest" searches do not use this: there the closest hospital matters, not the state.
 */
import border from "@/data/mp_border.json";

const list = (ids: string[]) => `ARRAY[${ids.filter((id) => /^[\w-]+$/.test(id)).map((id) => `'${id}'`).join(",")}]::text[]`;

/** SQL condition. `alias` is the facilities table alias, always written in code, never user input. */
export function inMpSql(alias: string): string {
  return `((COALESCE(${alias}.address, '') !~ '\\y[1-9][0-9]{5}\\y' OR ${alias}.address ~ '\\y4[5-8][0-9]{4}\\y' OR ${alias}.id = ANY(${list(border.insideDespitePin)})) AND ${alias}.id <> ALL(${list(border.outsideWithoutPin)}))`;
}
