import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { checkActionRateLimit, extractClientIp } from "@/lib/authSecurity";
import { cleanText, normalizeIndianMobile, PARTNER_PLANS } from "@/lib/business";

/** GET /api/business/partners: active partner hospitals (public info: who takes bookings). */
export async function GET() {
  const res = await queryDb<{
    facility_id: string;
    display_name: string;
    city: string | null;
    plan: string;
    accepts_online_consults: boolean;
    is_demo: boolean;
  }>(
    `SELECT facility_id, display_name, city, plan, accepts_online_consults, is_demo
     FROM public.partner_hospitals WHERE status = 'active' ORDER BY display_name;`
  );
  return NextResponse.json({ partners: res.ok ? res.rows : [], live: res.ok });
}

/** POST /api/business/partners: a hospital asks to become a partner. */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`partner-apply:${ip}`, 5, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const hospitalName = cleanText(body.hospitalName, 140);
  const city = cleanText(body.city, 60);
  const contactName = cleanText(body.contactName, 80);
  const phone = normalizeIndianMobile(String(body.contactPhone ?? ""));
  const email = cleanText(body.contactEmail, 120);
  const plan = PARTNER_PLANS.some((p) => p.id === body.plan) ? String(body.plan) : "standard";
  const message = cleanText(body.message, 800);

  if (hospitalName.length < 3 || city.length < 2 || contactName.length < 2) {
    return NextResponse.json({ error: "Please fill hospital name, city and contact name." }, { status: 400 });
  }
  if (!phone) {
    return NextResponse.json({ error: "Please enter a valid 10-digit mobile number." }, { status: 400 });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return NextResponse.json({ error: "Please enter a valid email or leave it empty." }, { status: 400 });
  }

  const res = await queryDb<{ id: string }>(
    `INSERT INTO public.partner_applications (hospital_name, city, contact_name, contact_phone, contact_email, plan, message)
     VALUES ($1, $2, $3, $4, NULLIF($5, ''), $6, NULLIF($7, '')) RETURNING id::text;`,
    [hospitalName, city, contactName, phone, email, plan, message]
  );
  if (!res.ok) {
    return NextResponse.json({ error: "Could not save your request right now. Please try again." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, id: res.rows[0]?.id });
}
