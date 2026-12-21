/**
 * Export precomputed City Insights SQL views to /data/insights_snapshot.json
 * so /insights and /insights/city/[slug] work reliably even offline or without DB access.
 *
 * Run via: npm run db:export-snapshot
 */
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

function loadEnvLocal(): void {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL not set in environment or .env.local");
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes("localhost")
      ? false
      : { rejectUnauthorized: false },
  });

  try {
    console.log("Refreshing materialized views via refresh_insights_views()...");
    await pool.query("SELECT public.refresh_insights_views()");

    const [
      cityStatsRes,
      specialtyCovRes,
      serviceDistRes,
      priceIndexRes,
      completenessRes,
      districtCovRes,
    ] = await Promise.all([
      pool.query("SELECT * FROM public.city_stats ORDER BY total_facilities DESC, city_name ASC"),
      pool.query("SELECT * FROM public.city_specialty_coverage ORDER BY city_name ASC, facility_count DESC"),
      pool.query("SELECT * FROM public.city_service_distances ORDER BY city_name ASC"),
      pool.query("SELECT * FROM public.city_price_index ORDER BY city_name ASC, procedure_name ASC"),
      pool.query("SELECT * FROM public.city_data_completeness ORDER BY total_facilities DESC, city_name ASC"),
      pool.query("SELECT * FROM public.specialty_coverage_by_district()").catch(() => ({ rows: [] })),
    ]);

    const snapshot = {
      exportedAt: new Date().toISOString(),
      sourceNote:
        "Snapshot exported from Supabase Postgres materialized views (OSM facilities + HBP 2022 rates + modeled quality/prices). Unknown PM-JAY/NABH remains null.",
      counts: {
        city_stats: cityStatsRes.rows.length,
        city_specialty_coverage: specialtyCovRes.rows.length,
        city_service_distances: serviceDistRes.rows.length,
        city_price_index: priceIndexRes.rows.length,
        city_data_completeness: completenessRes.rows.length,
        districts: districtCovRes.rows.length,
      },
      city_stats: cityStatsRes.rows,
      city_specialty_coverage: specialtyCovRes.rows,
      city_service_distances: serviceDistRes.rows,
      city_price_index: priceIndexRes.rows,
      city_data_completeness: completenessRes.rows,
      districts: districtCovRes.rows,
    };

    const outPath = path.join(process.cwd(), "data", "insights_snapshot.json");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), "utf8");

    console.log("Exported snapshot successfully:", snapshot.counts);
    console.log("Saved to:", outPath);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to export insights snapshot:", err instanceof Error ? err.message : err);
  process.exit(1);
});
