import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { checkActionRateLimit, extractClientIp } from "@/lib/authSecurity";

const ALLOWED_EVENTS = new Set([
  "profile_view",
  "search_impression",
  "compare_select",
  "appointment_request",
]);

/**
 * Aggregated non-personal analytics event logger (zero PII recorded).
 */
export async function POST(req: NextRequest) {
  try {
    // Hospitals read these numbers, so one visitor must not be able to pump them up.
    if (!checkActionRateLimit(`events:${extractClientIp(req)}`, 60, 10 * 60_000)) {
      return NextResponse.json({ ok: true, recorded: 0 });
    }
    const body = (await req.json()) as {
      facilityIds?: string[];
      eventType?: string;
    };
    const eventType = String(body.eventType ?? "");
    if (!ALLOWED_EVENTS.has(eventType)) {
      return NextResponse.json({ error: "Unsupported event type." }, { status: 400 });
    }

    const ids = Array.isArray(body.facilityIds)
      ? body.facilityIds.filter((x) => typeof x === "string" && x.trim().length > 0).slice(0, 15)
      : [];

    if (ids.length === 0) {
      return NextResponse.json({ ok: true, recorded: 0 });
    }

    await queryDb(
      `INSERT INTO public.facility_events (facility_id, event_type)
       SELECT f.id, $2
       FROM public.facilities f
       WHERE f.id = ANY($1::text[]);`,
      [ids, eventType]
    );

    return NextResponse.json({ ok: true, recorded: ids.length });
  } catch {
    return NextResponse.json({ ok: false }, { status: 202 });
  }
}
