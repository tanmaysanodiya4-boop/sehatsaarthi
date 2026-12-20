import { NextRequest, NextResponse } from "next/server";
import { estimate } from "@/lib/costEstimator";
import type { AgeBand } from "@/lib/costModel";
import type { City, CityTier, HospitalType, RoomType } from "@/lib/types";

const VALID_CITIES = new Set<City>(["Bhopal", "Indore", "Jabalpur"]);
const VALID_HOSPITAL_TYPES = new Set<HospitalType>([
  "government",
  "trust",
  "private",
]);
const VALID_ROOM_TYPES = new Set<RoomType>([
  "general",
  "semi-private",
  "private",
]);
const VALID_AGE_BANDS = new Set<AgeBand>(["0-17", "18-35", "36-55", "56+"]);

/**
 * POST /api/estimate
 * Runs the exported GradientBoostingRegressor model + itemized breakdown
 * + confidence range + hidden costs + cross-city comparison.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const treatmentId = String(body.treatmentId ?? "");
    const city = body.city as City;
    const hospitalType = body.hospitalType as HospitalType;
    const roomType = body.roomType as RoomType;
    const ageBand = (body.ageBand as AgeBand | undefined) ?? "18-35";
    const cityTier = body.cityTier as CityTier | undefined;
    const stayDays =
      typeof body.stayDays === "number" && Number.isFinite(body.stayDays)
        ? Math.max(0, Math.round(body.stayDays))
        : undefined;

    if (
      !treatmentId ||
      !VALID_CITIES.has(city) ||
      !VALID_HOSPITAL_TYPES.has(hospitalType) ||
      !VALID_ROOM_TYPES.has(roomType) ||
      !VALID_AGE_BANDS.has(ageBand)
    ) {
      return NextResponse.json(
        { error: "Invalid estimation parameters." },
        { status: 400 }
      );
    }

    const result = estimate({
      treatmentId,
      city,
      cityTier,
      hospitalType,
      roomType,
      stayDays,
      ageBand,
    });

    if (!result) {
      return NextResponse.json(
        { error: `Unknown treatmentId: ${treatmentId}` },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body." },
      { status: 400 }
    );
  }
}
