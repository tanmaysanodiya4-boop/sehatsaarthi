import { NextResponse } from "next/server";
import { getCostFactors } from "@/lib/data";

/**
 * GET /api/factors
 * Returns city, hospital type, and room multipliers used by the Cost Estimator.
 */
export async function GET() {
  return NextResponse.json(getCostFactors());
}
