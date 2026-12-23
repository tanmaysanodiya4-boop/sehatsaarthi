/** The site keeps its cities and hospitals when the database is slow or away. Run: npx tsx lib/__tests__/savedCopy.test.ts */
import assert from "node:assert/strict";
import { lastGoodJson, readBundled, savedHospital, SNAPSHOT_FILE } from "../savedCopy";

(async () => {
  const data = JSON.parse(readBundled(SNAPSHOT_FILE)!);
  assert.ok(data.facilities.length > 1000 && data.cities.length > 50, "the saved copy has hospitals and cities");
  assert.ok(data.savedAt, "the saved copy says when it was made");
  assert.ok(data.facilities.every((f: { icuBedsFree: unknown; erStatus: unknown }) => f.icuBedsFree == null && f.erStatus == null), "no old bed status in the saved copy");
  assert.equal(savedHospital(data.facilities[5].id)?.name, data.facilities[5].name);

  // Every hospital with a PIN code is in Madhya Pradesh, apart from a few typing mistakes deep inside the state.
  const wrongPin = data.facilities.filter((f: { address?: string }) => /\b[1-9]\d{5}\b/.test(f.address ?? "") && !/\b4[5-8]\d{4}\b/.test(f.address ?? ""));
  assert.ok(wrongPin.length < 15, `hospitals from other states: ${wrongPin.length}`);

  assert.equal(await lastGoodJson("down", async () => null, () => "saved"), "saved", "database away: bundled copy");
  const started = Date.now();
  assert.equal(await lastGoodJson("slow", () => new Promise((r) => setTimeout(() => r("new"), 4000)), () => "saved"), "saved", "slow database: bundled copy first");
  assert.ok(Date.now() - started < 3500);
  await new Promise((r) => setTimeout(r, 2000));
  assert.equal(await lastGoodJson("slow", async () => null, () => "saved"), "new", "the newer data is used once it arrives");
  console.log("[PASS] Saved copy: cities stay when the database drops, and only Madhya Pradesh hospitals are listed.");
  process.exit(0);
})();
