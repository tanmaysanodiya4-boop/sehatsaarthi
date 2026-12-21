import { NextRequest, NextResponse } from "next/server";
import { getAllTreatments, getTreatmentsBySpecialty } from "@/lib/data";
import { queryDb } from "@/lib/db";
import type { Treatment } from "@/lib/types";

/**
 * GET /api/treatments
 * Optional query param: ?specialty=Cardiology
 * Queries live Supabase Postgres first, falling back to /data/treatments.json if offline.
 */
export async function GET(request: NextRequest) {
  const specialty = request.nextUrl.searchParams.get("specialty");

  const dbRes = await queryDb<{
    id: string;
    name: string;
    specialty: string;
    category: Treatment["category"] | null;
    sensitive: boolean | null;
    base_price: string;
    breakdown: Treatment["breakdown"];
    typical_stay_days: number;
    pmjay_covered: boolean | null;
    covered_share: string | null;
    provenance: Treatment["provenance"];
    hbp_procedure_codes: string[];
  }>(
    specialty
      ? `SELECT id, name, specialty, category, sensitive, base_price::text, breakdown, typical_stay_days,
                pmjay_covered, covered_share::text, provenance::text, hbp_procedure_codes
         FROM treatments
         WHERE LOWER(specialty) = LOWER($1)
         ORDER BY is_core_20 DESC, id ASC;`
      : `SELECT id, name, specialty, category, sensitive, base_price::text, breakdown, typical_stay_days,
                pmjay_covered, covered_share::text, provenance::text, hbp_procedure_codes
         FROM treatments
         ORDER BY is_core_20 DESC, id ASC;`,
    specialty ? [specialty] : []
  );

  if (dbRes.ok && dbRes.rows.length > 0) {
    const treatments: Treatment[] = dbRes.rows.map((row) => ({
      id: row.id,
      name: row.name,
      specialty: row.specialty,
      category: row.category ?? undefined,
      sensitive: Boolean(row.sensitive),
      basePrice: Number(row.base_price),
      breakdown: row.breakdown,
      typicalStayDays: row.typical_stay_days,
      pmjayCovered: row.pmjay_covered ?? undefined,
      coveredShare:
        row.covered_share !== null ? Number(row.covered_share) : undefined,
      provenance: row.provenance,
      hbpProcedureCodes: row.hbp_procedure_codes,
    }));

    return NextResponse.json({
      count: treatments.length,
      treatments,
      source: "supabase-postgres",
    });
  }

  const data = specialty
    ? getTreatmentsBySpecialty(specialty)
    : getAllTreatments();

  return NextResponse.json({
    count: data.length,
    treatments: data,
    source: "seeded-synthetic-json",
  });
}
