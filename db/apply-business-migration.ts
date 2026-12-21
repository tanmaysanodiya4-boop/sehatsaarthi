/**
 * Applies only db/migrations/business.sql (additive: partner hospitals, leads, premium).
 * Run via: npx tsx db/apply-business-migration.ts
 */
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("Missing DATABASE_URL in .env.local");
  const sql = fs.readFileSync(path.resolve(process.cwd(), "db/migrations/business.sql"), "utf8");
  const client = new Client({
    connectionString: url,
    ssl: url.includes("localhost") || url.includes("127.0.0.1") ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    await client.query(sql);
    const { rows } = await client.query(
      "SELECT facility_id, display_name, city, status, is_demo FROM public.partner_hospitals ORDER BY display_name"
    );
    console.log(`Applied business.sql. Partner hospitals: ${rows.length}`);
    for (const r of rows) console.log(`  - ${r.display_name} (${r.city ?? "?"}) ${r.status}${r.is_demo ? " [demo]" : ""}`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
