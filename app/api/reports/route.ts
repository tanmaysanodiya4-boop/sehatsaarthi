import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";

const REPORT_RATE_LIMIT_MAX = 10;
const REPORT_WINDOW_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

function allowIp(ip: string): boolean {
  const now = Date.now();
  const cur = buckets.get(ip);
  if (!cur || now > cur.resetAt) {
    buckets.set(ip, { count: 1, resetAt: now + REPORT_WINDOW_MS });
    return true;
  }
  if (cur.count >= REPORT_RATE_LIMIT_MAX) return false;
  cur.count++;
  return true;
}

/**
 * D6: Server-side rate-limited facility data error submission (no login required).
 * Writes strictly through SUPABASE/Postgres server connection; anon has zero table write rights.
 */
export async function POST(request: NextRequest) {
  if (!allowIp(getIp(request))) {
    return NextResponse.json(
      { error: "Too many reports submitted. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const facilityId =
      typeof body.facilityId === "string" ? body.facilityId.trim() : "";
    const field = typeof body.field === "string" ? body.field.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!field || !message || message.length < 4 || message.length > 800) {
      return NextResponse.json(
        { error: "Please select a field and provide a brief description (4–800 chars)." },
        { status: 400 }
      );
    }

    const res = await queryDb<{ id: string; created_at: string }>(
      `INSERT INTO data_reports (
         facility_id, field, message, status, source_id, provenance, confidence, notes
       )
       VALUES (
         $1, $2, $3, 'open', 'src-demo-seed', 'demo', 0.5, 'User-submitted correction report'
       )
       RETURNING id::text, created_at;`,
      [facilityId || null, field.slice(0, 80), message.slice(0, 800)]
    );

    if (!res.ok) {
      return NextResponse.json(
        {
          saved: false,
          offlineNote:
            "Database unavailable right now; report noted locally but not persisted server-side.",
        },
        { status: 202 }
      );
    }

    return NextResponse.json({
      saved: true,
      reportId: res.rows[0]?.id,
      createdAt: res.rows[0]?.created_at,
    });
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
}
