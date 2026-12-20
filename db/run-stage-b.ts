import dotenv from "dotenv";
import path from "node:path";
import { Pool } from "pg";
import { seedSourcesAndGeography } from "./ingest-geography";
import { ingestOsmAndDistrictHospitals } from "./ingest-osm";
import { runHbpAndTreatmentsImport } from "./import-hbp";
import { runAccreditationsAndPmjay } from "./ingest-accreditations";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("Missing DATABASE_URL in .env.local");
    process.exit(1);
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl:
      databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
  });

  const client = await pool.connect();

  try {
    console.log("=== STAGE B: REAL DATA INGESTION (Madhya Pradesh) ===");

    console.log("\n[B1 & B2] Seeding sources & MP 55-district / city geography...");
    const geoRes = await seedSourcesAndGeography(client);
    console.log("Geography seeded:", geoRes);

    console.log("\n[B3 & B4] Fetching OpenStreetMap Overpass data + ensuring district HQs...");
    const osmRes = await ingestOsmAndDistrictHospitals(client);
    console.log("OSM & District Hospital summary:", osmRes);

    console.log("\n[B5 & B6] Acquiring HBP 2022 rates (with fallback) & expanding to 100 treatments...");
    const hbpRes = await runHbpAndTreatmentsImport(client);
    console.log("HBP Mode used:", hbpRes.mode);
    console.log("HBP Download / Validation Log:");
    for (const a of hbpRes.attempts) {
      console.log(
        `  - ${a.url} | HTTP=${a.httpStatus} | bytes=${a.bytes} | sha256=${a.sha256 ? a.sha256.slice(0, 12) + "..." : "none"} | ${a.outcome}`
      );
    }

    console.log("\n[B7] Checking accreditation & PM-JAY portals / NULL unknown safety...");
    const accRes = await runAccreditationsAndPmjay(client);
    console.log("Accreditations summary:", accRes);

    // =========================================================================
    // STAGE B VERIFICATION QUERIES
    // =========================================================================
    console.log("\n==========================================================");
    console.log("STAGE B VERIFICATION REPORT");
    console.log("==========================================================");

    const countQueries = [
      "sources",
      "states",
      "districts",
      "cities",
      "facilities",
      "facility_services",
      "hbp_rates",
      "treatments",
      "treatment_hbp_map",
      "accreditations",
      "pmjay_empanelment",
    ];
    console.log("\n1. Table Row Counts:");
    for (const tbl of countQueries) {
      const r = await client.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM ${tbl};`);
      console.log(`  - ${tbl.padEnd(22)} ${r.rows[0].c}`);
    }

    console.log("\n2. Facilities Breakdown by Provenance & Type:");
    const provRes = await client.query<{
      provenance: string;
      facility_type: string;
      cnt: string;
    }>(`
      SELECT provenance::text, facility_type::text, COUNT(*)::text AS cnt
      FROM facilities
      GROUP BY provenance, facility_type
      ORDER BY provenance, COUNT(*) DESC;
    `);
    for (const r of provRes.rows) {
      console.log(`  - [${r.provenance}] ${r.facility_type.padEnd(24)} ${r.cnt}`);
    }

    console.log("\n3. PM-JAY Empanelment & Accreditations Nullness Audit:");
    const nullAudit = await client.query<{
      total: string;
      null_emp: string;
      true_emp: string;
      false_emp: string;
    }>(`
      SELECT
        COUNT(*)::text AS total,
        COUNT(*) FILTER (WHERE empanelled IS NULL)::text AS null_emp,
        COUNT(*) FILTER (WHERE empanelled IS TRUE)::text AS true_emp,
        COUNT(*) FILTER (WHERE empanelled IS FALSE)::text AS false_emp
      FROM pmjay_empanelment;
    `);
    console.log("  pmjay_empanelment:", nullAudit.rows[0]);

    console.log("\n4. Coverage by City Tier (Bhopal Capital vs Tier Y Cities vs Tier Z Towns):");
    const tierRes = await client.query<{
      bucket: string;
      cities_count: string;
      facilities_count: string;
    }>(`
      SELECT
        CASE
          WHEN c.is_state_capital THEN 'Bhopal (State Capital · Tier Y)'
          WHEN c.tier_label = 'Y' THEN 'Other Tier Y Cities'
          ELSE 'Tier Z Towns & District HQs'
        END AS bucket,
        COUNT(DISTINCT c.id)::text AS cities_count,
        COUNT(DISTINCT f.id)::text AS facilities_count
      FROM cities c
      LEFT JOIN facilities f ON f.city_id = c.id
      GROUP BY 1
      ORDER BY 1;
    `);
    for (const r of tierRes.rows) {
      console.log(
        `  - ${r.bucket.padEnd(36)} cities=${r.cities_count.padStart(3)} facilities=${r.facilities_count.padStart(4)}`
      );
    }

    console.log("\n5. Top Cities/Towns by Facility Count:");
    const topCities = await client.query<{
      name: string;
      tier_label: string;
      cnt: string;
    }>(`
      SELECT c.name, c.tier_label::text, COUNT(f.id)::text AS cnt
      FROM cities c
      LEFT JOIN facilities f ON f.city_id = c.id
      GROUP BY c.id, c.name, c.tier_label
      ORDER BY COUNT(f.id) DESC, c.name ASC
      LIMIT 15;
    `);
    for (const r of topCities.rows) {
      console.log(`  - ${r.name.padEnd(28)} (Tier ${r.tier_label}) -> ${r.cnt}`);
    }

    console.log("\n6. Gap List — Cities/Towns with Fewer Than 3 Mapped Facilities ('limited map data'):");
    const gapRes = await client.query<{
      id: string;
      name: string;
      tier_label: string;
      cnt: string;
    }>(`
      SELECT c.id, c.name, c.tier_label::text, COUNT(f.id)::text AS cnt
      FROM cities c
      LEFT JOIN facilities f ON f.city_id = c.id
      GROUP BY c.id, c.name, c.tier_label
      HAVING COUNT(f.id) < 3
      ORDER BY COUNT(f.id) ASC, c.name ASC;
    `);
    console.log(`  Total towns/cities with < 3 facilities: ${gapRes.rows.length}`);
    for (const r of gapRes.rows) {
      console.log(`  - ${r.name.padEnd(28)} (Tier ${r.tier_label}, id=${r.id}): ${r.cnt} facilities`);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Stage B failed:", err);
  process.exit(1);
});
