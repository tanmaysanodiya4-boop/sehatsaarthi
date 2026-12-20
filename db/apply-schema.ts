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

  const schemaSql = fs.readFileSync(
    path.resolve(process.cwd(), "db/schema.sql"),
    "utf8"
  );
  const rlsSql = fs.readFileSync(
    path.resolve(process.cwd(), "db/rls.sql"),
    "utf8"
  );

  const client = new Client({
    connectionString: databaseUrl,
    ssl:
      databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log("=== STAGE A: Applying schema.sql & rls.sql ===");

    await client.query(schemaSql);
    console.log("Applied db/schema.sql successfully.");

    await client.query(rlsSql);
    console.log("Applied db/rls.sql successfully.");

    // Verify PostGIS
    const extRes = await client.query<{
      extname: string;
      extversion: string;
      schema: string;
    }>(
      "SELECT extname, extversion, extnamespace::regnamespace::text AS schema FROM pg_extension WHERE extname = 'postgis';"
    );
    console.log("PostGIS status:", extRes.rows[0]);

    // List tables and RLS enabled status
    const tablesRes = await client.query<{
      table_name: string;
      rls_enabled: boolean;
      policy_count: string;
    }>(`
      SELECT
        t.tablename AS table_name,
        t.rowsecurity AS rls_enabled,
        COUNT(p.policyname)::text AS policy_count
      FROM pg_tables t
      LEFT JOIN pg_policies p
        ON p.schemaname = t.schemaname AND p.tablename = t.tablename
      WHERE t.schemaname = 'public'
        AND t.tablename <> 'spatial_ref_sys'
      GROUP BY t.tablename, t.rowsecurity
      ORDER BY t.tablename;
    `);
    console.log(`\nPublic Tables (${tablesRes.rows.length}):`);
    for (const row of tablesRes.rows) {
      console.log(
        `  - ${row.table_name.padEnd(28)} rls=${String(row.rls_enabled).padEnd(5)} policies=${row.policy_count}`
      );
    }

    // List custom indexes (GiST & btree)
    const idxRes = await client.query<{
      tablename: string;
      indexname: string;
    }>(`
      SELECT tablename, indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname LIKE 'idx_%'
      ORDER BY tablename, indexname;
    `);
    console.log(`\nCustom Indexes (${idxRes.rows.length}):`);
    for (const row of idxRes.rows) {
      console.log(`  - ${row.tablename}.${row.indexname}`);
    }

    // List our 4 RPC functions
    const rpcRes = await client.query<{
      routine_name: string;
    }>(`
      SELECT routine_name
      FROM information_schema.routines
      WHERE routine_schema = 'public'
        AND routine_name IN (
          'nearby_facilities',
          'nearest_with_service',
          'specialty_coverage_by_district',
          'compare_facilities'
        )
      ORDER BY routine_name;
    `);
    console.log(`\nRPC Functions (${rpcRes.rows.length}):`);
    for (const row of rpcRes.rows) {
      console.log(`  - ${row.routine_name}()`);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown schema error";
    console.error("Stage A verification failed:", msg);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main();
