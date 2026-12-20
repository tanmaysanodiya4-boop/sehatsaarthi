import { NextRequest, NextResponse } from "next/server";
import { queryHospitals } from "@/lib/data";
import type { City, HospitalType } from "@/lib/types";

/**
 * GET /api/hospitals
 * Supports optional query filters: city, type, specialty, emergency, search.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const city = (searchParams.get("city") as City | "All" | null) ?? "All";
  const type =
    (searchParams.get("type") as HospitalType | "All" | null) ?? "All";
  const specialty = searchParams.get("specialty") ?? "All";
  const emergencyOnly = searchParams.get("emergency") === "true";
  const search = searchParams.get("search") ?? "";

  const data = queryHospitals({
    city,
    type,
    specialty,
    emergencyOnly,
    search,
  });

  return NextResponse.json({
    count: data.length,
    hospitals: data,
    source: "seeded-synthetic-json",
  });
}
