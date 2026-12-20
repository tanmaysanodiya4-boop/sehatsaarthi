import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";

/**
 * Opt-in parsed lab report records for authenticated patients ONLY.
 * Never accepts or stores raw uploaded images or PDFs — only structured numeric values.
 */
export async function GET() {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const res = await queryDb<{
    id: string;
    title: string;
    parsed_items: unknown;
    counts: unknown;
    top_specialty: string | null;
    has_critical: boolean;
    created_at: string;
  }>(
    `SELECT id::text, title, parsed_items, counts, top_specialty, has_critical, created_at
     FROM public.reports
     WHERE user_id = $1
     ORDER BY created_at DESC LIMIT 30;`,
    [user.id]
  );
  return NextResponse.json({
    reports: res.ok ? res.rows : [],
  });
}

export async function POST(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to save parsed values to your account records." },
      { status: 401 }
    );
  }

  let body: {
    consentSave?: boolean;
    title?: string;
    parsedItems?: Array<{
      normalizedName: string;
      value: number;
      unit: string;
      rangeLow?: number;
      rangeHigh?: number;
      status?: string;
    }>;
    counts?: Record<string, number>;
    topSpecialty?: string;
    hasCritical?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!body.consentSave) {
    return NextResponse.json(
      { error: "Explicit consent checkbox must be checked to save report values." },
      { status: 400 }
    );
  }

  const sanitizedItems = Array.isArray(body.parsedItems)
    ? body.parsedItems.slice(0, 40).map((it) => ({
        normalizedName: String(it.normalizedName ?? "").slice(0, 80),
        value: Number(it.value ?? 0),
        unit: String(it.unit ?? "").slice(0, 20),
        rangeLow: it.rangeLow !== undefined ? Number(it.rangeLow) : null,
        rangeHigh: it.rangeHigh !== undefined ? Number(it.rangeHigh) : null,
        status: String(it.status ?? "normal").slice(0, 20),
      }))
    : [];

  if (sanitizedItems.length === 0) {
    return NextResponse.json({ error: "No parsed test items to save." }, { status: 400 });
  }

  const title = String(body.title ?? "Parsed Lab Report").trim().slice(0, 100);
  const res = await queryDb<{ id: string; created_at: string }>(
    `INSERT INTO public.reports (user_id, title, parsed_items, counts, top_specialty, has_critical)
     VALUES ($1::uuid, $2, $3::jsonb, $4::jsonb, $5, $6)
     RETURNING id::text, created_at;`,
    [
      user.id,
      title,
      JSON.stringify(sanitizedItems),
      JSON.stringify(body.counts ?? {}),
      String(body.topSpecialty ?? "General Medicine").slice(0, 80),
      Boolean(body.hasCritical),
    ]
  );

  if (!res.ok) {
    return NextResponse.json(
      { error: "Database unavailable right now; report not saved." },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    reportId: res.rows[0]?.id,
    createdAt: res.rows[0]?.created_at,
  });
}

export async function DELETE(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const reportId = req.nextUrl.searchParams.get("id")?.trim();
  if (!reportId) {
    return NextResponse.json({ error: "Missing report id." }, { status: 400 });
  }

  const res = await queryDb(
    "DELETE FROM public.reports WHERE id = $1::uuid AND user_id = $2::uuid;",
    [reportId, user.id]
  );
  if (!res.ok) {
    return NextResponse.json({ error: "Unable to delete report." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
