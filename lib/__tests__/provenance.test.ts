/**
 * Provenance wording guardrails.
 * Run via: npx.cmd tsx lib/__tests__/provenance.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  costSourceNote,
  footerStatement,
  hbpSentence,
  infoStripFacts,
  sourceTable,
  summarizeProvenance,
} from "../provenance";

const base = {
  mode: "live" as const,
  totalFacilities: 14892,
  osmFacilities: 14889,
  derivedFacilities: 0,
  totalTreatments: 140,
  hbpOfficial: 0,
  hbpModeled: 140,
  totalDoctors: 900,
};

// 1. No official rows -> illustrative wording, never "Official government".
const pending = summarizeProvenance(base);
assert.equal(hbpSentence(pending), "Reference prices are illustrative (official import pending)");
for (const s of [footerStatement(pending), costSourceNote(pending), ...infoStripFacts(pending).map((f) => f.en)]) {
  assert.doesNotMatch(s, /official government|government price references/i, s);
}
assert.equal(sourceTable(pending).find((r) => r.element === "Procedure reference rates")?.trust, "Modeled");

// 2. Official rows -> N of M wording.
const official = summarizeProvenance({ ...base, hbpOfficial: 60, hbpModeled: 80 });
assert.equal(hbpSentence(official), "Official government (PM-JAY HBP) reference rates for 60 of 140 procedures");
assert.match(footerStatement(official), /Government HBP reference rates are used where marked 'Official'\./);

// 3. Fixed trust levels.
const rows = sourceTable(official);
assert.equal(rows.find((r) => r.element === "Hospital-specific prices")?.trust, "Modeled");
assert.equal(rows.find((r) => r.element === "Doctors")?.trust, "Demo");
assert.equal(rows.find((r) => r.element === "Cost model training data")?.trust, "Synthetic");

// 4. Offline JSON fallback never claims OpenStreetMap counts.
const offline = summarizeProvenance({ ...base, mode: "offline", totalFacilities: 30 });
assert.match(footerStatement(offline), /Offline demo hospitals/);
assert.equal(offline.facilities.synthetic, 30);

// 5. Banned phrase anywhere in UI copy.
const root = process.cwd();
function collect(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...collect(full));
    else if (/\.(tsx?|md)$/.test(e.name)) out.push(full);
  }
  return out;
}
const hits: string[] = [];
for (const f of [...collect(path.join(root, "app")), ...collect(path.join(root, "components")), path.join(root, "lib", "i18n.ts")]) {
  if (/government price references|सरकारी मूल्य संदर्भ/i.test(fs.readFileSync(f, "utf8"))) hits.push(path.relative(root, f));
}
assert.deepEqual(hits, [], `Banned provenance phrase found in: ${hits.join(", ")}`);

console.log("[PASS] Provenance wording: illustrative/official switch, fixed trust levels, offline honesty, no banned phrases.");
