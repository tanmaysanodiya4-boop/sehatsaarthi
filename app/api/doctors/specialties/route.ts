import { NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { KNOWN_DOCTOR_SPECIALTIES } from "@/lib/doctorSpecialties";

export const dynamic = "force-dynamic";

const CACHE_MS = 10 * 60 * 1000;
let cached: { at: number; specialties: string[] } | null = null;

/** GET /api/doctors/specialties: only the specialties that have at least one doctor. */
export async function GET() {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    const res = await queryDb<{ specialty: string }>(
      `SELECT DISTINCT d.specialty
         FROM public.doctors d
         JOIN public.doctor_affiliations da ON da.doctor_id = d.id
        ORDER BY 1`
    );
    if (!res.ok || res.rows.length === 0) {
      return NextResponse.json({ specialties: KNOWN_DOCTOR_SPECIALTIES, mode: "offline" });
    }
    cached = { at: Date.now(), specialties: res.rows.map((r) => r.specialty) };
  }
  return NextResponse.json({ specialties: cached.specialties, mode: "live" });
}
