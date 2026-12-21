import { queryDb } from "@/lib/db";

/** Is this user on an active (demo) Premium plan? Decided server-side only. */
export async function loadPremium(userId: string): Promise<{ active: boolean; expiresAt: string | null }> {
  const res = await queryDb<{ expires_at: string }>(
    `SELECT expires_at::text FROM public.premium_subscriptions
     WHERE user_id = $1::uuid AND status = 'active' AND expires_at > NOW();`,
    [userId]
  );
  const row = res.ok ? res.rows[0] : undefined;
  return { active: Boolean(row), expiresAt: row?.expires_at ?? null };
}

export async function loadActivePartner(facilityId: string) {
  const res = await queryDb<{ facility_id: string; display_name: string; accepts_online_consults: boolean }>(
    `SELECT facility_id, display_name, accepts_online_consults
     FROM public.partner_hospitals WHERE facility_id = $1 AND status = 'active';`,
    [facilityId]
  );
  return res.ok ? res.rows[0] ?? null : null;
}
