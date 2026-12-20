/**
 * Unit tests for /lib/billParser.ts and /lib/billAnalyzer.ts using both
 * synthetic sample bills (fair vs inflated).
 */

import { analyzeBill } from "../billAnalyzer";
import { parseBillText, SYNTHETIC_SAMPLE_BILLS } from "../billParser";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function main() {
  const fairSample = SYNTHETIC_SAMPLE_BILLS.find((b) => b.id === "fair")!;
  const inflatedSample = SYNTHETIC_SAMPLE_BILLS.find((b) => b.id === "inflated")!;

  const fairParsed = parseBillText(fairSample.rawText);
  assert(fairParsed.items.length === 6, `Expected 6 fair lines, got ${fairParsed.items.length}`);
  assert(fairParsed.statedTotal === 36200, `Expected statedTotal 36200, got ${fairParsed.statedTotal}`);

  const fairAnalysis = analyzeBill({
    items: fairParsed.items,
    treatmentId: fairSample.treatmentId,
    city: fairSample.city,
    hospitalType: fairSample.hospitalType,
    roomType: fairSample.roomType,
    statedTotal: fairParsed.statedTotal,
  });
  assert(fairAnalysis.fairPriceScore >= 75, `Fair bill should score >=75, got ${fairAnalysis.fairPriceScore}`);
  assert(fairAnalysis.flagCounts.red === 0, "Fair bill should have 0 red flags");
  assert(fairAnalysis.questionsToAsk.length === 5, "Must generate 5 questions");

  const infParsed = parseBillText(inflatedSample.rawText);
  assert(infParsed.items.length === 7, `Expected 7 inflated lines, got ${infParsed.items.length}`);
  assert(infParsed.statedTotal === 151500, `Expected 151500, got ${infParsed.statedTotal}`);

  const infAnalysis = analyzeBill({
    items: infParsed.items,
    treatmentId: inflatedSample.treatmentId,
    city: inflatedSample.city,
    hospitalType: inflatedSample.hospitalType,
    roomType: inflatedSample.roomType,
    statedTotal: infParsed.statedTotal,
  });
  assert(infAnalysis.fairPriceScore < 55, `Inflated bill should score <55, got ${infAnalysis.fairPriceScore}`);
  assert(infAnalysis.flagCounts.duplicates >= 1, "Must detect duplicate lab panel");
  assert(infAnalysis.flagCounts.miscExcess, "Must detect >10% misc charges");
  assert(infAnalysis.flagCounts.lumpSums >= 1, "Must detect round lump sum");
  assert(infAnalysis.estimatedOvercharge.high > 20000, "Must estimate significant overcharge");
  assert(infAnalysis.questionsToAsk.length === 5, "Must generate 5 questions");

  console.log("PASS: Bill Parser & Analyzer tests succeeded.");
  console.log("Fair Bill -> Score:", fairAnalysis.fairPriceScore, "Overcharge:", fairAnalysis.estimatedOvercharge);
  console.log("Inflated Bill -> Score:", infAnalysis.fairPriceScore, "Flags:", infAnalysis.flagCounts, "Overcharge:", infAnalysis.estimatedOvercharge);
}

main();
