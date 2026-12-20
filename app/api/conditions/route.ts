import { NextResponse } from "next/server";
import { getAllConditions } from "@/lib/data";

/**
 * Serves all A-Z Health Library condition guides through /lib/data.ts getters.
 * Cached by the PWA service worker for offline Tier 2/3 reading.
 */
export async function GET() {
  const conditions = getAllConditions();
  return NextResponse.json(
    {
      count: conditions.length,
      conditions,
      sourceNote:
        "General information, not medical advice. Consult a qualified doctor.",
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    }
  );
}
