/** Server-side list of all hospitals for name lookup in chat (built by db/export-hospital-names.ts). */
import raw from "../../data/hospital_names.json";
import { buildHospitalIndex, type HospitalIndex } from "./entities";

const data = raw as unknown as {
  cities: string[];
  specialties: string[];
  rows: Array<[id: string, name: string, city: number, careLevel: number, hasPhone: 0 | 1, specialtyBits: number]>;
};

let index: HospitalIndex | undefined;

export function getHospitalIndex(): HospitalIndex {
  index ??= buildHospitalIndex(
    data.rows.map(([id, name, city, careLevel, hasPhone, bits]) => ({
      id,
      name,
      city: data.cities[city],
      careLevel,
      hasPhone: hasPhone === 1,
      specialties: data.specialties.filter((_, i) => bits & (1 << i)),
    }))
  );
  return index;
}
