import { Pool, type QueryResultRow } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __sehatPgPool: Pool | undefined;
}

export function getServerFlags() {
  return {
    anonymizeDemoNames: process.env.ANONYMIZE_DEMO_NAMES === "true",
    showDemoRatings: process.env.SHOW_DEMO_RATINGS !== "false",
    adminPasscode: process.env.ADMIN_PASSCODE?.trim() || "sehat-admin-2026",
  };
}

export function hasDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Server-only singleton Postgres pool. Returns null when DATABASE_URL is absent
 * so callers always fall back cleanly to local /data/*.json.
 */
export function getPool(): Pool | null {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) return null;

  if (!global.__sehatPgPool) {
    global.__sehatPgPool = new Pool({
      connectionString: databaseUrl,
      // Supabase session-mode pooler allows only 15 clients in total (shared by every dev server,
      // script and the deployed app), so keep this small and release idle connections quickly.
      max: Number(process.env.PG_POOL_MAX) || 4,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      ssl:
        databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
    });
  }
  return global.__sehatPgPool;
}

export async function queryDb<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<{ ok: true; rows: T[] } | { ok: false; error: string }> {
  const pool = getPool();
  if (!pool) {
    return { ok: false, error: "DATABASE_URL not configured" };
  }
  try {
    const res = await pool.query<T>(sql, params);
    return { ok: true, rows: res.rows };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Database query failed";
    return { ok: false, error: msg.replace(/:\/\/[^@]+@/g, "://***:***@") };
  }
}
