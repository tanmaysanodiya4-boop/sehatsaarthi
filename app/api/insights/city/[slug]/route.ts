import { NextResponse } from "next/server";
import { loadCityDeepReport } from "@/lib/insightsServer";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const payload = await loadCityDeepReport(slug);
  if (!payload) {
    return NextResponse.json(
      { error: "City not found in MP Insights directory." },
      { status: 404 }
    );
  }
  return NextResponse.json(payload);
}
