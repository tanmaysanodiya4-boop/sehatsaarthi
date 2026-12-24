import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("Missing DATABASE_URL in .env.local");
    process.exit(1);
  }

  const authRaw = fs.readFileSync(
    path.resolve(process.cwd(), "db/migrations/auth.sql"),
    "utf8"
  );
  const portalSql = fs.readFileSync(
    path.resolve(process.cwd(), "db/migrations/portal.sql"),
    "utf8"
  );
  const addendumSql = fs.readFileSync(
    path.resolve(process.cwd(), "db/migrations/addendum_treatments.sql"),
    "utf8"
  );
  const insightsSql = fs.readFileSync(
    path.resolve(process.cwd(), "db/migrations/insights_views.sql"),
    "utf8"
  );
  const appointmentsSql = fs.readFileSync(
    path.resolve(process.cwd(), "db/migrations/appointments.sql"),
    "utf8"
  );
  const businessSql = fs.readFileSync(
    path.resolve(process.cwd(), "db/migrations/business.sql"),
    "utf8"
  ) + "\n" + fs.readFileSync(path.resolve(process.cwd(), "db/migrations/ratings_offers.sql"), "utf8")
    + "\n" + fs.readFileSync(path.resolve(process.cwd(), "db/migrations/followup_visits.sql"), "utf8");

  // Separate ALTER TYPE ... ADD VALUE statements so PostgreSQL runs them outside multi-statement tx
  const alterLines: string[] = [];
  const authBodyLines: string[] = [];
  for (const line of authRaw.split(/\r?\n/)) {
    if (line.trim().toUpperCase().startsWith("ALTER TYPE PROVENANCE_TYPE ADD VALUE")) {
      alterLines.push(line.trim());
    } else {
      authBodyLines.push(line);
    }
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl:
      databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log("=== Applying Auth & Portal Migrations ===");

    for (const stmt of alterLines) {
      await client.query(stmt);
    }
    console.log("Applied enum extensions (hospital_verified, hospital_reported).");

    await client.query(authBodyLines.join("\n"));
    console.log("Applied db/migrations/auth.sql successfully.");

    await client.query(portalSql);
    console.log("Applied db/migrations/portal.sql successfully.");

    await client.query(addendumSql);
    console.log("Applied db/migrations/addendum_treatments.sql successfully.");

    await client.query(insightsSql);
    console.log("Applied db/migrations/insights_views.sql (5 City Insights views) successfully.");

    await client.query(appointmentsSql);
    console.log("Applied db/migrations/appointments.sql successfully.");

    await client.query(businessSql);
    console.log("Applied db/migrations/business.sql (partners, leads, premium) successfully.");

    const tables = await client.query<{
      tablename: string;
      rowsecurity: boolean;
    }>(`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename IN (
          'profiles',
          'hospital_claims',
          'patient_plans',
          'appointments',
          'reports',
          'emergency_alerts',
          'alert_targets',
          'facility_availability',
          'appointment_requests',
          'facility_price_overrides',
          'facility_events'
        )
      ORDER BY tablename;
    `);
    console.log("\nMigration Tables:");
    for (const t of tables.rows) {
      console.log(`  - ${t.tablename.padEnd(28)} rls=${t.rowsecurity}`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
