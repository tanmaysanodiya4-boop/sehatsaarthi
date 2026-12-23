/**
 * Keeps slow or dropped database connections away from the user. Server only.
 *
 * Order: fresh copy in memory, then a database load that gets a short head start, then the last
 * good copy in memory, then the copy bundled in /data. The database load always finishes in the
 * background, so the next request gets the newest data.
 */
import fs from "node:fs";
import path from "node:path";
import type { Hospital } from "@/lib/types";

const FRESH_MS = 60_000;
const HEAD_START_MS = 2_500;

interface Entry {
  at: number;
  body: string | null;
  loading: Promise<string | null> | null;
}
declare global {
  // eslint-disable-next-line no-var
  var __sehatLastGood: Record<string, Entry> | undefined;
}

/** `load` returns the JSON body, or null when the database could not answer. */
export async function lastGoodJson(key: string, load: () => Promise<string | null>, bundled: () => string | null): Promise<string | null> {
  const store = (globalThis.__sehatLastGood ??= {});
  const entry = (store[key] ??= { at: 0, body: null, loading: null });
  if (entry.body && Date.now() - entry.at < FRESH_MS) return entry.body;
  entry.loading ??= load()
    .catch(() => null)
    .then((body) => {
      if (body) {
        entry.body = body;
        entry.at = Date.now();
      }
      return body;
    })
    .finally(() => {
      entry.loading = null;
    });
  if (entry.body) return entry.body;
  const loading = entry.loading;
  const saved = bundled();
  if (!saved) return loading;
  return (await Promise.race([loading, new Promise<null>((r) => setTimeout(() => r(null), HEAD_START_MS))])) ?? saved;
}

const files = new Map<string, string | null>();
export function readBundled(name: string): string | null {
  if (!files.has(name)) {
    const p = path.join(process.cwd(), "data", name);
    files.set(name, fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);
  }
  return files.get(name) ?? null;
}

export const SNAPSHOT_FILE = "live_snapshot.json";

let byId: Map<string, Hospital> | null = null;
/** One hospital from the bundled copy, for detail and compare pages while the database is away. */
export function savedHospital(id: string): Hospital | undefined {
  if (!byId) {
    const raw = readBundled(SNAPSHOT_FILE);
    const list = raw ? (JSON.parse(raw) as { facilities: Hospital[] }).facilities : [];
    byId = new Map(list.map((h) => [h.id, h]));
  }
  return byId.get(id);
}
