import { NextRequest, NextResponse } from "next/server";
import { getTreatmentById } from "@/lib/data";
import { queryDb } from "@/lib/db";
import { estimate } from "@/lib/costEstimator";
import type { AgeBand } from "@/lib/costModel";
import type {
  City,
  CityTier,
  HospitalType,
  RoomType,
  Treatment,
} from "@/lib/types";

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
 * Looks up treatment from static JSON or live Supabase treatments table.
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

    let treatmentOverride: Treatment | undefined = getTreatmentById(treatmentId);
    if (!treatmentOverride) {
      const dbRes = await queryDb<{
        id: string;
        name: string;
        specialty: string;
        base_price: string;
        typical_stay_days: number;
        breakdown: Treatment["breakdown"];
        pmjay_covered: boolean | null;
        covered_share: string | null;
        provenance: Treatment["provenance"];
        hbp_procedure_codes: string[];
      }>(
        `SELECT id, name, specialty, base_price::text, typical_stay_days, breakdown,
                pmjay_covered, covered_share::text, provenance::text, hbp_procedure_codes
         FROM treatments WHERE id = $1 LIMIT 1;`,
        [treatmentId]
      );
      if (dbRes.ok && dbRes.rows[0]) {
        const row = dbRes.rows[0];
        treatmentOverride = {
          id: row.id,
          name: row.name,
          specialty: row.specialty,
          basePrice: Number(row.base_price),
          breakdown: row.breakdown,
          typicalStayDays: row.typical_stay_days,
          pmjayCovered: row.pmjay_covered ?? undefined,
          coveredShare:
            row.covered_share !== null ? Number(row.covered_share) : undefined,
          provenance: row.provenance,
          hbpProcedureCodes: row.hbp_procedure_codes,
        };
      }
    }

    const result = estimate({
      treatmentId,
      city,
      cityTier,
      hospitalType,
      roomType,
      stayDays,
      ageBand,
      treatmentOverride,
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
