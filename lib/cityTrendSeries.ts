/**
 * Deterministic monthly cost series generator for /cost "Across cities" stock-style chart.
 *
 * When real historical records from Postgres `price_history` are unavailable for a city/treatment
 * pair, we deterministically synthesize a 24-month trajectory anchored so the final point (month 24)
 * equals the exact current estimate from `/lib/costEstimator.ts`, using a seeded mulberry32 PRNG.
 *
 * Clearly labelled in UI: "Modeled trend, not real market data."
 */

export type TrendWindow = "3M" | "6M" | "1Y" | "2Y";

export interface MonthlyTrendPoint {
  monthKey: string; // e.g. "2026-12"
  monthLabel: string; // e.g. "Dec '26"
  values: Record<string, number>; // citySlug -> INR amount
}

/**
 * Deterministic seeded 32-bit PRNG (Mulberry32) so charts are reproducible across reloads.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Build a 24-month deterministic trajectory for each city, ending cleanly on `expectedInr`,
 * optionally blending any live `price_history` points passed in from `/api/cost-trends`.
 */
export function buildCityMonthlyTrend(params: {
  cities: Array<{
    slug: string;
    cityName: string;
    expectedInr: number;
  }>;
  treatmentId: string;
  hospitalType: string;
  roomType: string;
  window: TrendWindow;
  anchorDate?: Date;
  liveOverrides?: Record<string, Record<string, number>>; // citySlug -> { "YYYY-MM": value }
}): Array<Record<string, string | number>> {
  const {
    cities,
    treatmentId,
    hospitalType,
    roomType,
    window,
    anchorDate = new Date(2026, 11, 1),
    liveOverrides = {},
  } = params;

  const totalMonths = 24;
  const count =
    window === "3M" ? 3 : window === "6M" ? 6 : window === "1Y" ? 12 : 24;

  // Build backwards month labels for 24 months ending at anchorDate
  const months: Array<{ monthKey: string; monthLabel: string }> = [];
  for (let idx = totalMonths - 1; idx >= 0; idx--) {
    const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - idx, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yy = String(yyyy).slice(-2);
    months.push({
      monthKey: `${yyyy}-${mm}`,
      monthLabel: `${MONTH_NAMES[d.getMonth()]} '${yy}`,
    });
  }

  // Generate full 24-month INR series per city anchored to month 23 = expectedInr
  const citySeries = new Map<string, number[]>();
  for (const c of cities) {
    const rng = mulberry32(
      hashString(`${treatmentId}|${hospitalType}|${roomType}|${c.slug}`)
    );
    const vals = new Array<number>(totalMonths).fill(c.expectedInr);
    // Start 24 months ago ~6-10% lower (healthcare CPI drift) and step forward smoothly
    const startDrift = 0.91 + rng() * 0.04;
    let curFactor = startDrift;
    for (let i = 0; i < totalMonths - 1; i++) {
      const seasonal = Math.sin((i / 12) * Math.PI * 2) * 0.012;
      const noise = (rng() - 0.45) * 0.018;
      const stepFactor = Math.max(0.84, Math.min(1.06, curFactor + seasonal + noise));
      vals[i] = Math.max(100, Math.round(c.expectedInr * stepFactor));
      // Smoothly mean-revert toward 1.0 by the final month
      curFactor += (1.0 - curFactor) * 0.14;
    }
    vals[totalMonths - 1] = c.expectedInr;

    // Apply any real price_history overrides from DB
    const dbMap = liveOverrides[c.slug];
    if (dbMap) {
      for (let i = 0; i < totalMonths; i++) {
        const mk = months[i].monthKey;
        if (typeof dbMap[mk] === "number" && dbMap[mk] > 0) {
          vals[i] = Math.round(dbMap[mk]);
        }
      }
    }

    citySeries.set(c.slug, vals);
  }

  const startIdx = totalMonths - count;
  const rows: Array<Record<string, string | number>> = [];
  for (let i = startIdx; i < totalMonths; i++) {
    const row: Record<string, string | number> = {
      monthKey: months[i].monthKey,
      monthLabel: months[i].monthLabel,
    };
    for (const c of cities) {
      const arr = citySeries.get(c.slug)!;
      const rawVal = arr[i];
      const baseVal = arr[startIdx] || 1;
      row[c.slug] = rawVal;
      row[`${c.slug}_pct`] = Math.round(((rawVal - baseVal) / baseVal) * 1000) / 10;
    }
    rows.push(row);
  }

  return rows;
}
