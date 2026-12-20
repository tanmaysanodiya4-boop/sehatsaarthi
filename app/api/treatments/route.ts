import { NextRequest, NextResponse } from "next/server";
import { getAllTreatments, getTreatmentsBySpecialty } from "@/lib/data";

/**
 * GET /api/treatments
 * Optional query param: ?specialty=Cardiology
 */
export async function GET(request: NextRequest) {
  const specialty = request.nextUrl.searchParams.get("specialty");
  const data = specialty
    ? getTreatmentsBySpecialty(specialty)
    : getAllTreatments();

  return NextResponse.json({
    count: data.length,
    treatments: data,
    source: "seeded-synthetic-json",
  });
}
