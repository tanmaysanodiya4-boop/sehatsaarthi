/**
 * Unit tests for /lib/recommend.ts multi-criteria normalization, weight sums,
 * badge assignment, preference sensitivity, and EN/Hindi explanations.
 */

import { getHospitalById, getTreatmentById } from "../lib/data";
import {
  computeNormalizedWeights,
  rankHospitals,
  type CompareCandidate,
} from "../lib/recommend";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function main() {
  // 1. Weights always sum to 1.0 even with extreme sliders
  const w1 = computeNormalizedWeights({
    lowCost: 5,
    nearby: 0,
    quality: 2,
    facilities: 3,
  });
  const sum1 =
    w1.cost +
    w1.distance +
    w1.rating +
    w1.specialty +
    w1.facilitiesMatch +
    w1.emergency;
  assert(Math.abs(sum1 - 1.0) < 1e-9, `Weights must sum to 1, got ${sum1}`);

  const wZero = computeNormalizedWeights({
    lowCost: 0,
    nearby: 0,
    quality: 0,
    facilities: 0,
  });
  const sumZero =
    wZero.cost +
    wZero.distance +
    wZero.rating +
    wZero.specialty +
    wZero.facilitiesMatch +
    wZero.emergency;
  assert(Math.abs(sumZero - 1.0) < 1e-9, "Zero sliders should normalize to 1");

  // 2. Compare 3 Bhopal hospitals for Cardiology (Angioplasty trt-09)
  const trt = getTreatmentById("trt-09")!;
  const h1 = getHospitalById("bhp-01")!; // Govt, 1200 beds, low cost
  const h2 = getHospitalById("bhp-04")!; // Private cardiac, higher cost
  const h3 = getHospitalById("bhp-05")!; // Trust, mid cost

  const candidates: CompareCandidate[] = [
    {
      hospital: h1,
      distanceKm: 1.9,
      estimatedCost: 65000,
      costLow: 55000,
      costHigh: 75000,
      itemized: {
        consultation: 3900,
        diagnostics: 9100,
        procedure: 40300,
        medicines: 7800,
        followUp: 3900,
      },
    },
    {
      hospital: h2,
      distanceKm: 5.2,
      estimatedCost: 175000,
      costLow: 148000,
      costHigh: 202000,
      itemized: {
        consultation: 10500,
        diagnostics: 24500,
        procedure: 108500,
        medicines: 21000,
        followUp: 10500,
      },
    },
    {
      hospital: h3,
      distanceKm: 3.9,
      estimatedCost: 112000,
      costLow: 95000,
      costHigh: 129000,
      itemized: {
        consultation: 6720,
        diagnostics: 15680,
        procedure: 69440,
        medicines: 13440,
        followUp: 6720,
      },
    },
  ];

  const rankedCostFirst = rankHospitals(candidates, trt, {
    lowCost: 5,
    nearby: 2,
    quality: 1,
    facilities: 1,
  });

  assert(rankedCostFirst.length === 3, "Expected 3 ranked hospitals");
  assert(
    rankedCostFirst[0].candidate.hospital.id === "bhp-01",
    "Expected lowest-cost nearby hospital to rank #1 under lowCost=5"
  );
  assert(rankedCostFirst[0].badges.bestValue, "#1 must carry bestValue badge");
  assert(
    rankedCostFirst.some((r) => r.badges.lowestCost),
    "Must mark lowestCost badge"
  );
  assert(
    rankedCostFirst.some((r) => r.badges.nearest),
    "Must mark nearest badge"
  );

  for (const r of rankedCostFirst) {
    assert(
      r.totalScore >= 0 && r.totalScore <= 100,
      `Score out of bounds: ${r.totalScore}`
    );
    assert(r.explanation.en.length > 10, "Missing EN explanation");
    assert(r.explanation.hi.length > 10, "Missing HI explanation");
  }

  console.log("PASS: Recommendation engine unit tests succeeded.");
  rankedCostFirst.forEach((r) => {
    console.log(
      `#${r.rank} ${r.candidate.hospital.name} | Score=${r.totalScore} | EN="${r.explanation.en}"`
    );
  });
}

main();
