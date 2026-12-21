import assert from "node:assert/strict";
import { estimateForCityCatalog } from "../costEstimator";
import { buildCityMonthlyTrend } from "../cityTrendSeries";
import { getAllTreatments } from "../data";

const sampleTreatment = getAllTreatments()[0];
assert.ok(sampleTreatment, "At least one treatment must exist in catalog");

// 1. Known hub city (Bhopal) -> exact city factor, not tier fallback
const bhopalEst = estimateForCityCatalog({
  cityName: "Bhopal",
  treatmentId: sampleTreatment.id,
  hospitalType: "private",
  roomType: "semi-private",
  ageBand: "36-55",
  treatmentOverride: sampleTreatment,
});
assert.ok(bhopalEst, "Bhopal estimate should resolve");
assert.equal(bhopalEst.isTierFallback, false);
assert.ok(bhopalEst.low <= bhopalEst.expected && bhopalEst.expected <= bhopalEst.high);

// 2. Non-hub town -> tier fallback flag must be true
const sehoreEst = estimateForCityCatalog({
  cityName: "Sehore",
  tierLabel: "Z",
  treatmentId: sampleTreatment.id,
  hospitalType: "private",
  roomType: "semi-private",
  ageBand: "36-55",
  treatmentOverride: sampleTreatment,
});
assert.ok(sehoreEst, "Sehore tier-level estimate should resolve");
assert.equal(sehoreEst.isTierFallback, true);
assert.equal(sehoreEst.tierLabel, "Z");
assert.ok(sehoreEst.low <= sehoreEst.expected && sehoreEst.expected <= sehoreEst.high);

// 3. Window lengths & determinism in buildCityMonthlyTrend
const citiesInput = [
  { slug: "bhopal", cityName: "Bhopal", expectedInr: bhopalEst.expected },
  { slug: "sehore", cityName: "Sehore", expectedInr: sehoreEst.expected },
];

for (const [win, expectedLen] of [
  ["3M", 3],
  ["6M", 6],
  ["1Y", 12],
  ["2Y", 24],
] as const) {
  const runA = buildCityMonthlyTrend({
    cities: citiesInput,
    treatmentId: sampleTreatment.id,
    hospitalType: "private",
    roomType: "semi-private",
    window: win,
  });
  const runB = buildCityMonthlyTrend({
    cities: citiesInput,
    treatmentId: sampleTreatment.id,
    hospitalType: "private",
    roomType: "semi-private",
    window: win,
  });

  assert.equal(runA.length, expectedLen, `Window ${win} length should be ${expectedLen}`);
  assert.deepEqual(runA, runB, `Series for ${win} must be deterministic`);

  // Start of window % change is always 0
  assert.equal(runA[0].bhopal_pct, 0);
  assert.equal(runA[0].sehore_pct, 0);

  // Final month matches exact current expected INR
  const last = runA[runA.length - 1];
  assert.equal(last.bhopal, bhopalEst.expected);
  assert.equal(last.sehore, sehoreEst.expected);
}

// 4. Live price_history overrides must take precedence over modeled point
const withLive = buildCityMonthlyTrend({
  cities: citiesInput,
  treatmentId: sampleTreatment.id,
  hospitalType: "private",
  roomType: "semi-private",
  window: "6M",
  anchorDate: new Date(2026, 11, 1),
  liveOverrides: {
    bhopal: {
      "2026-10": 42000,
    },
  },
});
const octRow = withLive.find((r) => r.monthKey === "2026-10");
assert.ok(octRow, "Oct 2026 row must exist in 6M window");
assert.equal(octRow.bhopal, 42000, "Live override must replace modeled Oct point");

console.log(
  `[PASS] costCharts tests passed (${sampleTreatment.id}: Bhopal ₹${bhopalEst.expected}, Sehore ₹${sehoreEst.expected}, windows 3M/6M/1Y/2Y & live overrides verified).`
);
