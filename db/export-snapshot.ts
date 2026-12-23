/**
 * Export precomputed City Insights SQL views to /data/insights_snapshot.json
 * so /insights and /insights/city/[slug] work reliably even offline or without DB access.
 *
 * Run via: npm run db:export-snapshot
 */
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { inMpSql } from "../lib/mpFilter";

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
    // Same view definitions as db/migrations/insights_views.sql, but run on a temporary table that
    // holds only hospitals inside Madhya Pradesh. Nothing in the database is changed.
    const client = await pool.connect();
    await client.query(`CREATE TEMP TABLE mp_facilities AS SELECT f.* FROM public.facilities f WHERE ${inMpSql("f")}`);
    await client.query("CREATE INDEX ON mp_facilities (id); CREATE INDEX ON mp_facilities (district_id); CREATE INDEX ON mp_facilities USING gist (geom); ANALYZE mp_facilities");
    const onlyMp = (sql: string) => sql.replace(/\b(FROM|JOIN)\s+(public\.)?facilities\b/gi, "$1 mp_facilities");
    const migration = fs.readFileSync(path.join(process.cwd(), "db", "migrations", "insights_views.sql"), "utf8");
    const view = (name: string, order: string) => {
      const body = migration.match(new RegExp(`CREATE MATERIALIZED VIEW public\\.${name} AS\\s([\\s\\S]*?);`))?.[1];
      if (!body) throw new Error(`View ${name} not found in the migration`);
      return client.query(`SELECT * FROM (${onlyMp(body)}) v ORDER BY ${order}`);
    };
    const cityStatsRes = await view("city_stats", "total_facilities DESC, city_name ASC");
    const specialtyCovRes = await view("city_specialty_coverage", "city_name ASC, facility_count DESC");
    const serviceDistRes = await view("city_service_distances", "city_name ASC");
    const priceIndexRes = await view("city_price_index", "city_name ASC, procedure_name ASC");
    const completenessRes = await view("city_data_completeness", "total_facilities DESC, city_name ASC");
    const districtSql = (await client.query("SELECT prosrc FROM pg_proc WHERE proname = 'specialty_coverage_by_district'")).rows[0].prosrc as string;
    const districtCovRes = await client.query(onlyMp(districtSql));
    client.release();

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
    fs.writeFileSync(outPath, JSON.stringify(snapshot), "utf8");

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
