import { queryDb } from "@/lib/db";
import { isTrustedPartner, readOffer, type PremiumOffer, type RatingSummary } from "@/lib/business";

/**
 * True for a request `l` whose visit has happened: the hospital marked it, or it booked the visit and the day
 * has passed. So a hospital cannot stop a bad rating by never marking the visit.
 */
const VISIT_DAY_SQL = "COALESCE(NULLIF(to_jsonb(l)->>'visit_date', ''), l.preferred_date, '')";
export const VISITED_SQL = `(l.status = 'completed' OR (l.status = 'booked' AND CASE
  WHEN ${VISIT_DAY_SQL} <> '' THEN ${VISIT_DAY_SQL} < to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')
  ELSE l.created_at < NOW() - INTERVAL '3 days' END))`;

/** Follow-up facts of a request `l`. Read through JSON so lists still work on a database without these columns. */
export const FIRST_VISIT_SQL = `to_jsonb(l)->>'followup_of' AS followup_of, to_jsonb(l)->>'visited_on' AS visited_on,
  (to_jsonb(l)->>'fee_inr')::int AS fee_inr, (to_jsonb(l)->>'followup_pct')::int AS followup_pct,
  EXISTS (SELECT 1 FROM public.hospital_leads n WHERE n.facility_id = l.facility_id AND to_jsonb(n)->>'followup_of' = l.id::text AND n.status <> 'closed') AS has_followup`;

/** Patient ratings per hospital. Null when they cannot be read right now. */
export async function loadRatings(): Promise<Map<string, RatingSummary> | null> {
  const res = await queryDb<{ facility_id: string; avg: number; count: number }>(
    `SELECT facility_id, ROUND(AVG(stars), 1)::float8 AS avg, COUNT(*)::int AS count
       FROM public.hospital_ratings GROUP BY facility_id;`
  );
  return res.ok ? new Map(res.rows.map((r) => [r.facility_id, { avg: Number(r.avg), count: Number(r.count) }])) : null;
}

/** The follow-up share of partner `p`, or null while it is switched off. */
export const FOLLOWUP_PCT_SQL = "CASE WHEN to_jsonb(p)->>'followup_on' = 'true' THEN (to_jsonb(p)->>'followup_pct')::int END";

export interface ActivePartner {
  facility_id: string;
  display_name: string;
  city: string | null;
  plan: string;
  accepts_online_consults: boolean;
  is_demo: boolean;
  trusted: boolean;
  offer: PremiumOffer | null;
  /** The share of the first fee a Premium patient pays for a follow-up. Null when the hospital gives none. */
  followupPct: number | null;
}

/** Every active partner, with its tag and its Premium discount. */
export async function loadPartners(): Promise<{ partners: ActivePartner[]; ratings: Map<string, RatingSummary>; live: boolean }> {
  const [res, ratings] = await Promise.all([
    queryDb<Omit<ActivePartner, "trusted" | "offer" | "followupPct"> & { status: string; pct: string | null; pct_on: string | null; fu: number | null }>(
      // Read through JSON so the list still works on a database without the discount columns.
      `SELECT facility_id, display_name, city, plan, status, accepts_online_consults, is_demo,
              to_jsonb(p)->>'premium_discount_pct' AS pct, to_jsonb(p)->>'premium_discount_on' AS pct_on,
              ${FOLLOWUP_PCT_SQL} AS fu
         FROM public.partner_hospitals p WHERE status = 'active' ORDER BY display_name;`
    ),
    loadRatings(),
  ]);
  const byId = ratings ?? new Map<string, RatingSummary>();
  return {
    live: res.ok,
    ratings: byId,
    partners: (res.ok ? res.rows : []).map(({ status, pct, pct_on, fu, ...p }) => ({
      ...p,
      trusted: isTrustedPartner({ plan: p.plan, status }, byId.get(p.facility_id)),
      offer: readOffer(pct, pct_on),
      followupPct: fu,
    })),
  };
}

let trustedCache: { at: number; list: ActivePartner[] } | null = null;
/** For the assistant: trusted partners, read at most every 5 minutes. */
export async function trustedPartners(): Promise<ActivePartner[]> {
  if (trustedCache && Date.now() - trustedCache.at < 5 * 60_000) return trustedCache.list;
  const { partners, live } = await loadPartners();
  trustedCache = { at: Date.now(), list: live ? partners.filter((p) => p.trusted) : trustedCache?.list ?? [] };
  return trustedCache.list;
}

/** Is this user on an active (demo) Premium plan? Decided server-side only. Admins always are, without buying one. */
export async function loadPremium(user: { id: string; role: string }): Promise<{ active: boolean; expiresAt: string | null }> {
  if (user.role === "admin") return { active: true, expiresAt: null };
  const res = await queryDb<{ expires_at: string }>(
    `SELECT expires_at::text FROM public.premium_subscriptions
     WHERE user_id = $1::uuid AND status = 'active' AND expires_at > NOW();`,
    [user.id]
  );
  const row = res.ok ? res.rows[0] : undefined;
  return { active: Boolean(row), expiresAt: row?.expires_at ?? null };
}

/** Instant calls this user already used in the last 30 days. */
export async function premiumConsultsUsed(userId: string): Promise<number> {
  const res = await queryDb<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM public.hospital_leads
     WHERE user_id = $1::uuid AND kind = 'online_consult' AND consult_tier = 'premium' AND created_at > NOW() - INTERVAL '30 days';`,
    [userId]
  );
  return res.ok ? Number(res.rows[0]?.n ?? 0) : 0;
}

export async function loadActivePartner(facilityId: string) {
  const res = await queryDb<{ facility_id: string; display_name: string; accepts_online_consults: boolean; pct: string | null; pct_on: string | null }>(
    `SELECT facility_id, display_name, accepts_online_consults,
            to_jsonb(p)->>'premium_discount_pct' AS pct, to_jsonb(p)->>'premium_discount_on' AS pct_on
     FROM public.partner_hospitals p WHERE facility_id = $1 AND status = 'active';`,
    [facilityId]
  );
  return res.ok ? res.rows[0] ?? null : null;
}
