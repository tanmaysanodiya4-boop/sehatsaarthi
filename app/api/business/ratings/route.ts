import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit } from "@/lib/authSecurity";
import { cleanText } from "@/lib/business";
import { VISITED_SQL } from "@/lib/businessServer";

/** POST /api/business/ratings: a patient rates a hospital, only for their own request and only after the visit. */
export async function POST(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) return NextResponse.json({ error: "Please sign in to rate a hospital." }, { status: 401 });
  if (user.role !== "patient") return NextResponse.json({ error: "Only patients can rate a hospital." }, { status: 403 });
  if (!checkActionRateLimit(`rate:${user.id}`, 20, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many changes. Please try later." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const leadId = cleanText(body.leadId, 40);
  const stars = Number(body.stars);
  if (!/^[0-9a-f-]{36}$/i.test(leadId) || !Number.isInteger(stars) || stars < 1 || stars > 5) {
    return NextResponse.json({ error: "Please choose 1 to 5 stars." }, { status: 400 });
  }
  const res = await queryDb(
    `INSERT INTO public.hospital_ratings (facility_id, user_id, lead_id, stars, comment)
     SELECT l.facility_id, l.user_id, l.id, $3, NULLIF($4, '') FROM public.hospital_leads l
      WHERE l.id = $1::uuid AND l.user_id = $2::uuid AND ${VISITED_SQL}
     ON CONFLICT (facility_id, user_id) DO UPDATE
       SET stars = EXCLUDED.stars, comment = EXCLUDED.comment, lead_id = EXCLUDED.lead_id, updated_at = NOW()
     RETURNING id;`,
    [leadId, user.id, stars, cleanText(body.comment, 400)]
  );
  if (!res.ok) return NextResponse.json({ error: "Could not save your rating. Please try again." }, { status: 503 });
  if (res.rows.length === 0) return NextResponse.json({ error: "You can rate a hospital after your visit." }, { status: 403 });
  return NextResponse.json({ ok: true });
}
