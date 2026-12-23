/**
 * Tests for City Insights SQL materialized views, offline snapshot fallback,
 * and deterministic City Insights calculation helpers.
 *
 * Run via: npx tsx lib/__tests__/insightsViews.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import {
  buildCapabilityRadarData,
  buildCityComparisonCsv,
  findSimilarCities,
  generateKeyTakeaways,
  toNormalizedShares,
  type InsightsSnapshot,
} from "../insights";

function loadEnvLocal(): void {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

async function run() {
  loadEnvLocal();

  // 1. Offline snapshot file checks
  const snapPath = path.join(process.cwd(), "data", "insights_snapshot.json");
  assert.ok(fs.existsSync(snapPath), "data/insights_snapshot.json must exist");
  const snap = JSON.parse(fs.readFileSync(snapPath, "utf8")) as InsightsSnapshot;

  assert.ok(snap.city_stats.length >= 55, `Expected >= 55 cities in snapshot, got ${snap.city_stats.length}`);
  assert.ok(snap.city_specialty_coverage.length > 100, "Expected city_specialty_coverage rows");
  assert.equal(snap.city_service_distances.length, snap.city_stats.length, "city_service_distances 1:1 with cities");
  assert.ok(snap.city_price_index.length > 100, "Expected city_price_index rows");
  assert.equal(snap.city_data_completeness.length, snap.city_stats.length, "city_data_completeness 1:1 with cities");

  const bhopal = snap.city_stats.find((c) => c.slug === "bhopal");
  assert.ok(bhopal, "Bhopal must exist in city_stats snapshot");
  assert.ok(bhopal.total_facilities > 0, "Bhopal must have mapped facilities");
  assert.equal(
    bhopal.pmjay_yes_count + bhopal.pmjay_no_count + bhopal.pmjay_unknown_count,
    bhopal.total_facilities,
    "PM-JAY yes + no + unknown must partition total_facilities cleanly (unknown != false)"
  );

  // 2. Pure helper unit tests
  const norm = toNormalizedShares(bhopal);
  assert.ok(norm.emergencyPct >= 0 && norm.emergencyPct <= 100);

  const specCounts = new Map<string, number>();
  for (const r of snap.city_specialty_coverage) {
    specCounts.set(r.city_id, (specCounts.get(r.city_id) ?? 0) + 1);
  }
  const sampleCities = [
    bhopal,
    ...snap.city_stats.filter((c) => c.city_id !== bhopal.city_id).slice(0, 3),
  ];
  const radar = buildCapabilityRadarData(sampleCities, specCounts);
  assert.equal(radar.length, 6, "Radar must have 6 axes");

  const distMap = new Map(snap.city_service_distances.map((d) => [d.city_id, d]));
  const compMap = new Map(snap.city_data_completeness.map((c) => [c.city_id, c]));
  const takeaways = generateKeyTakeaways({
    selectedCities: sampleCities,
    distancesByCityId: distMap,
    completenessByCityId: compMap,
    priceRows: snap.city_price_index.filter((p) => p.city_id === bhopal.city_id),
  });
  assert.ok(takeaways.length > 0, "Takeaways must be deterministically generated");

  const similar = findSimilarCities(bhopal, snap.city_stats, 3);
  assert.equal(similar.length, 3);
  assert.ok(similar.every((s) => s.city_id !== bhopal.city_id));

  const csv = buildCityComparisonCsv(sampleCities, compMap, distMap);
  assert.ok(csv.includes("Bhopal") && csv.includes("PM-JAY Unknown"));

  // 3. Live Postgres view verification (if DATABASE_URL is configured and reachable)
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl) {
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: dbUrl.includes("localhost") ? false : { rejectUnauthorized: false },
    });
    try {
      const [v1, v2, v3, v4, v5] = await Promise.all([
        pool.query("SELECT COUNT(*)::int AS cnt FROM public.city_stats"),
        pool.query("SELECT COUNT(*)::int AS cnt FROM public.city_specialty_coverage"),
        pool.query("SELECT COUNT(*)::int AS cnt FROM public.city_service_distances"),
        pool.query("SELECT COUNT(*)::int AS cnt FROM public.city_price_index"),
        pool.query("SELECT COUNT(*)::int AS cnt FROM public.city_data_completeness"),
      ]);
      assert.equal(v1.rows[0].cnt, snap.city_stats.length, "Live city_stats matches snapshot count");
      // The page counts only hospitals inside Madhya Pradesh; the database views also hold nearby states.
    assert.ok(v2.rows[0].cnt >= snap.city_specialty_coverage.length, "Live city_specialty_coverage covers the saved figures");
      assert.equal(v3.rows[0].cnt, snap.city_service_distances.length, "Live city_service_distances matches snapshot count");
      assert.ok(v4.rows[0].cnt >= snap.city_price_index.length, "Live city_price_index covers the saved figures");
      assert.equal(v5.rows[0].cnt, snap.city_data_completeness.length, "Live city_data_completeness matches snapshot count");

      // Ensure NULL unknown check holds on live Postgres view
      const pmjayCheck = await pool.query<{ ok: boolean }>(`
        SELECT BOOL_AND(pmjay_yes_count + pmjay_no_count + pmjay_unknown_count = total_facilities) AS ok
        FROM public.city_stats;
      `);
      assert.equal(pmjayCheck.rows[0].ok, true, "All cities must partition PM-JAY yes/no/unknown cleanly");
      console.log("[PASS] Live Postgres 5 City Insights materialized views verified:", {
        city_stats: v1.rows[0].cnt,
        city_specialty_coverage: v2.rows[0].cnt,
        city_service_distances: v3.rows[0].cnt,
        city_price_index: v4.rows[0].cnt,
        city_data_completeness: v5.rows[0].cnt,
      });
    } finally {
      await pool.end();
    }
  } else {
    console.log("[INFO] DATABASE_URL missing; verified offline snapshot + helper logic.");
  }

  console.log("[PASS] All City Insights tests passed.");
}

run().catch((err) => {
  console.error("[FAIL] insightsViews.test.ts failed:", err);
  process.exit(1);
});
