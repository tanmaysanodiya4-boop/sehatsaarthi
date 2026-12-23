/**
 * Saves the public hospital list to /data/live_snapshot.json, shown when the database is slow or away.
 * Live bed and emergency-room status is removed, because an old value could mislead someone.
 *
 * Run: npm run db:export-live
 */
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: path.join(process.cwd(), ".env.local"), quiet: true });

async function main() {
  const { buildSnapshot } = await import("../lib/snapshotServer");
  const { NextRequest } = await import("next/server");
  const data = await (await buildSnapshot(new NextRequest("http://localhost/api/data/snapshot"))).json();
  if (data.mode !== "live" || data.facilities.length < 500 || data.cities.length < 20) throw new Error("Database did not answer fully. Nothing was saved.");
  for (const f of data.facilities) {
    f.erStatus = null;
    f.icuBedsFree = null;
    f.generalBedsFree = null;
    f.availabilityUpdatedAt = null;
  }
  data.savedAt = new Date().toISOString();
  const file = path.join(process.cwd(), "data", "live_snapshot.json");
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(`Saved ${data.facilities.length} hospitals, ${data.cities.length} cities (${Math.round(fs.statSync(file).size / 1024)} KB).`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
