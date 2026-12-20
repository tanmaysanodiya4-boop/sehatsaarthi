/**
 * Unit tests for /lib/realCost.ts covering:
 * 1. Empanelled hospital + eligible patient
 * 2. Non-empanelled hospital + empanelled lever
 * 3. 70+ senior patient (₹5L + ₹5L separate senior top-up)
 * 4. Far village vs nearby town travel & wage impact
 */

import { calculateRealCost } from "../realCost";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function main() {
  console.log("=== Asli Kharcha (Real Cost) Engine Tests ===\n");

  // 1. Empanelled hospital with eligible patient
  const case1 = calculateRealCost({
    treatmentId: "trt-09", // Coronary Angioplasty (pmjayCovered: true)
    hospitalId: "bhp-05", // Narmada Janseva Trust Hospital (pmjayEmpanelled: true)
    roomType: "general",
    homeTownId: "twn-sehore",
    attendants: 1,
    dailyWageLost: 500,
    savings: 40000,
    eligibility: {
      hasAyushmanCard: "yes",
      age70Plus: false,
      incomeBand: "low",
    },
  })!;
  assert(Boolean(case1), "Case 1 result missing");
  assert(case1.schemeCoverage.active, "Case 1 scheme coverage must be active");
  assert(case1.schemeCoverage.expected > 0, "Case 1 scheme coverage > 0");
  assert(
    case1.realOutOfPocket.expected < case1.stickerPrice.expected,
    "Case 1 real cost should be lower than sticker price"
  );
  console.log("1. Empanelled + Eligible:", {
    hospital: case1.hospitalName,
    stickerP50: case1.stickerPrice.expected,
    schemeCovered: case1.schemeCoverage.expected,
    genericsSaved: case1.medicinesSaving.expected,
    indirect: case1.indirectCosts.total,
    realExpected: case1.realOutOfPocket.expected,
    realP90: case1.realOutOfPocket.p90,
    affordability: case1.affordability.status,
  });

  // 2. Non-empanelled hospital with eligible patient
  const case2 = calculateRealCost({
    treatmentId: "trt-09",
    hospitalId: "ind-03", // Vijay Nagar Medicity (pmjayEmpanelled: false)
    roomType: "semi-private",
    homeTownId: "twn-dewas",
    attendants: 2,
    dailyWageLost: 600,
    savings: 50000,
    eligibility: {
      hasAyushmanCard: "yes",
      age70Plus: false,
      incomeBand: "lower_middle",
    },
  })!;
  assert(!case2.schemeCoverage.active, "Case 2 must NOT have active scheme");
  assert(case2.schemeCoverage.expected === 0, "Case 2 scheme expected === 0");
  assert(
    case2.levers.some((l) => l.kind === "empanelled_hospital"),
    "Case 2 must recommend an empanelled hospital lever"
  );
  console.log("2. Non-Empanelled Hospital:", {
    hospital: case2.hospitalName,
    stickerP50: case2.stickerPrice.expected,
    schemeCovered: case2.schemeCoverage.expected,
    realExpected: case2.realOutOfPocket.expected,
    topLever: case2.levers[0]?.titleEn,
  });

  // 3. 70+ senior patient (gets separate ₹5,00,000 senior top-up -> ₹10,00,000 cap)
  const case3 = calculateRealCost({
    treatmentId: "trt-07", // Total Knee Replacement
    hospitalId: "bhp-04", // Arera Heart (pmjayEmpanelled: true)
    roomType: "private",
    homeTownId: "twn-bhp-city",
    attendants: 1,
    dailyWageLost: 0,
    savings: 100000,
    eligibility: {
      hasAyushmanCard: "not_sure",
      age70Plus: true,
      incomeBand: "middle",
    },
  })!;
  assert(case3.schemeCoverage.mayBeEligible, "70+ patient may be eligible");
  assert(
    case3.schemeCoverage.senior70TopUp === 500_000,
    "70+ patient receives 5L separate senior top-up"
  );
  assert(
    case3.schemeCoverage.effectiveCap === 1_000_000,
    "Total effective cap should be 10L"
  );
  console.log("3. 70+ Senior Patient:", {
    effectiveCap: case3.schemeCoverage.effectiveCap,
    schemeCovered: case3.schemeCoverage.expected,
    note: case3.schemeCoverage.statusNoteEn,
    realExpected: case3.realOutOfPocket.expected,
  });

  // 4. Far village (Mandla -> Jabalpur) vs Nearby town (Jabalpur City -> Jabalpur)
  const farVillage = calculateRealCost({
    treatmentId: "trt-04", // Appendectomy
    hospitalId: "jbp-01",
    roomType: "general",
    homeTownId: "twn-mandla",
    attendants: 2,
    dailyWageLost: 500,
    savings: 15000,
    eligibility: {
      hasAyushmanCard: "no",
      age70Plus: false,
      incomeBand: "low",
    },
  })!;

  const nearCity = calculateRealCost({
    treatmentId: "trt-04",
    hospitalId: "jbp-01",
    roomType: "general",
    homeTownId: "twn-jbp-city",
    attendants: 2,
    dailyWageLost: 500,
    savings: 15000,
    eligibility: {
      hasAyushmanCard: "no",
      age70Plus: false,
      incomeBand: "low",
    },
  })!;

  assert(
    farVillage.distanceKm > nearCity.distanceKm + 50,
    "Far village must be >50km farther"
  );
  assert(
    farVillage.indirectCosts.travel > nearCity.indirectCosts.travel,
    "Far village travel cost must be higher"
  );
  assert(
    farVillage.realOutOfPocket.expected > nearCity.realOutOfPocket.expected,
    "Far village real out-of-pocket must exceed nearby city"
  );
  console.log("4. Far Village vs Nearby Town:", {
    far: {
      town: farVillage.homeTownName,
      km: farVillage.distanceKm,
      travel: farVillage.indirectCosts.travel,
      realExpected: farVillage.realOutOfPocket.expected,
    },
    near: {
      town: nearCity.homeTownName,
      km: nearCity.distanceKm,
      travel: nearCity.indirectCosts.travel,
      realExpected: nearCity.realOutOfPocket.expected,
    },
  });

  console.log("\nPASS: All 4 Asli Kharcha engine tests succeeded.");
}

main();
