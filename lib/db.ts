import { Pool, type PoolClient, type QueryResultRow } from "pg";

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
 * Supabase's shared pooler answers on two ports. 5432 (session mode) lets only 15 clients in at once for the
 * whole project, and sleeping server instances keep their places, so a small crowd is turned away. 6543
 * (transaction mode) shares the same connections between many more clients. Every query here is a single
 * statement with no session state, which is what transaction mode needs. Other addresses are left as they are.
 */
export function crowdSafeUrl(databaseUrl: string): string {
  return databaseUrl.replace(/(\.pooler\.supabase\.com):5432(?=[/?]|$)/, "$1:6543");
}

/**
 * Server-only singleton Postgres pool. Returns null when DATABASE_URL is absent
 * so callers always fall back cleanly to local /data/*.json.
 */
export function getPool(): Pool | null {
  const configured = process.env.DATABASE_URL?.trim();
  if (!configured) return null;

  if (!global.__sehatPgPool) {
    const databaseUrl = crowdSafeUrl(configured);
    global.__sehatPgPool = new Pool({
      connectionString: databaseUrl,
      // Per server instance, and one hospital page alone asks 4 things at once. The crowd-safe port has room for
      // many instances with 10 each; any other database keeps the careful 4.
      max: Number(process.env.PG_POOL_MAX) || (databaseUrl.includes(".pooler.supabase.com:6543") ? 10 : 4),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      ssl:
        databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
    });
    // An idle connection dropped by the other side must not take the whole server down.
    global.__sehatPgPool.on("error", (err) => console.warn("[db] idle connection lost:", safeMessage(err)));
  }
  return global.__sehatPgPool;
}

const safeMessage = (err: unknown) =>
  (err instanceof Error ? err.message : "Database query failed").replace(/:\/\/[^@]+@/g, "://***:***@");

/**
 * Gets a connection. When it is refused quickly (too busy) it tries once more after a short wait: nothing has
 * been sent yet, so that is safe. After a long silence it gives up, so a page never waits twice.
 */
async function connectWithRetry(pool: Pool): Promise<PoolClient> {
  const started = Date.now();
  try {
    return await pool.connect();
  } catch (err) {
    if (Date.now() - started > 3_000) throw err;
    console.warn("[db] could not connect, trying once more:", safeMessage(err));
    await new Promise((r) => setTimeout(r, 250));
    return pool.connect();
  }
}

export async function queryDb<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<{ ok: true; rows: T[] } | { ok: false; error: string }> {
  const pool = getPool();
  if (!pool) {
    return { ok: false, error: "DATABASE_URL not configured" };
  }
  let client: PoolClient;
  try {
    client = await connectWithRetry(pool);
  } catch (err) {
    console.error("[db] no connection, pages will use the saved copy:", safeMessage(err));
    return { ok: false, error: safeMessage(err) };
  }
  let broken = false;
  try {
    const res = await client.query<T>(sql, params);
    return { ok: true, rows: res.rows };
  } catch (err) {
    // Errors from Postgres itself carry a severity and leave the connection usable. Anything else means it is gone.
    const severity = (err as { severity?: string }).severity;
    broken = !severity || severity === "FATAL" || severity === "PANIC";
    return { ok: false, error: safeMessage(err) };
  } finally {
    client.release(broken);
  }
}
