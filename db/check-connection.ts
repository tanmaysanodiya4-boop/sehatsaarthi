import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";

// Load environment variables strictly from .env.local without logging secrets
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!databaseUrl) {
    console.error("Missing DATABASE_URL in .env.local");
    process.exit(1);
  }
  if (!supabaseUrl) {
    console.error("Missing SUPABASE_URL in .env.local");
    process.exit(1);
  }
  if (!serviceKey) {
    console.error("Missing SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }

  const isLocalDb =
    databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1");

  const client = new Client({
    connectionString: databaseUrl,
    ssl: isLocalDb ? false : { rejectUnauthorized: false },
  });

  try {
    await client.connect();

    const versionRes = await client.query<{ version: string }>(
      "SELECT version() AS version;"
    );
    const dbNameRes = await client.query<{ db: string }>(
      "SELECT current_database() AS db;"
    );
    const postgisAvailRes = await client.query<{
      name: string;
      default_version: string;
      installed_version: string | null;
    }>(
      "SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name = 'postgis';"
    );
    const postgisEnabledRes = await client.query<{
      extname: string;
      extversion: string;
    }>(
      "SELECT extname, extversion FROM pg_extension WHERE extname = 'postgis';"
    );

    const pgVersion = versionRes.rows[0]?.version ?? "unknown";
    const currentDatabase = dbNameRes.rows[0]?.db ?? "unknown";
    const postgisAvailable = postgisAvailRes.rows.length > 0;
    const postgisAvailableVersion =
      postgisAvailRes.rows[0]?.default_version ?? null;
    const postgisEnabled = postgisEnabledRes.rows.length > 0;
    const postgisEnabledVersion =
      postgisEnabledRes.rows[0]?.extversion ?? null;

    console.log("Postgres connection: OK");
    console.log("Postgres version:", pgVersion);
    console.log("Current database:", currentDatabase);
    console.log(
      "PostGIS extension available:",
      postgisAvailable
        ? `yes (default v${postgisAvailableVersion})`
        : "no"
    );
    console.log(
      "PostGIS extension enabled:",
      postgisEnabled
        ? `yes (installed v${postgisEnabledVersion})`
        : "no"
    );
  } catch (err) {
    // Log only high-level message to avoid ever printing credentials
    const msg = err instanceof Error ? err.message : "Unknown database error";
    console.error("Postgres connection failed:", msg.replace(/:\/\/[^@]+@/g, "://***:***@"));
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }

  try {
    const restEndpoint = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/`;
    const res = await fetch(restEndpoint, {
      method: "GET",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
    console.log(`Supabase REST check HTTP status: ${res.status} ${res.statusText}`);
    if (!res.ok) {
      process.exitCode = 1;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown fetch error";
    console.error("Supabase REST check failed:", msg);
    process.exitCode = 1;
  }
}

main();
