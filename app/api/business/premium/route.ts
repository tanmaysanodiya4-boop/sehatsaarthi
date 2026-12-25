import { NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { PREMIUM_CONSULTS_PER_MONTH } from "@/lib/business";
import { loadPremium, premiumConsultsUsed } from "@/lib/businessServer";

/** GET /api/business/premium: the signed-in user's plan. */
export async function GET() {
  const user = await getServerAuthUser();
  if (!user) return NextResponse.json({ signedIn: false, active: false, expiresAt: null, callsLeft: null });
  const p = await loadPremium(user);
  const callsLeft = p.active ? Math.max(0, PREMIUM_CONSULTS_PER_MONTH - (await premiumConsultsUsed(user.id))) : null;
  return NextResponse.json({ signedIn: true, role: user.role, ...p, callsLeft });
}

/** POST /api/business/premium: activate the 30-day DEMO plan. No payment is taken. */
export async function POST() {
  const user = await getServerAuthUser();
  if (!user) return NextResponse.json({ error: "Please sign in to start Premium." }, { status: 401 });
  if (user.role === "admin") {
    return NextResponse.json({ error: "Your admin account already has Premium." }, { status: 403 });
  }
  const res = await queryDb(
    `INSERT INTO public.premium_subscriptions (user_id, plan, status, is_demo, started_at, expires_at)
     VALUES ($1::uuid, 'premium', 'active', TRUE, NOW(), NOW() + INTERVAL '30 days')
     ON CONFLICT (user_id) DO UPDATE
       SET status = 'active', started_at = NOW(), expires_at = NOW() + INTERVAL '30 days';`,
    [user.id]
  );
  if (!res.ok) return NextResponse.json({ error: "Could not start Premium right now." }, { status: 503 });
  return NextResponse.json({ ok: true, demo: true, ...(await loadPremium(user)) });
}

/** DELETE /api/business/premium: cancel. */
export async function DELETE() {
  const user = await getServerAuthUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  await queryDb(`UPDATE public.premium_subscriptions SET status = 'cancelled' WHERE user_id = $1::uuid;`, [user.id]);
  return NextResponse.json({ ok: true, active: false });
}
