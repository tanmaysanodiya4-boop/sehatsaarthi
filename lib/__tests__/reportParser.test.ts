/**
 * Unit tests for /lib/reportParser.ts and /lib/referenceRanges.ts
 * across all 3 synthetic sample reports.
 */

import {
  analyzeReport,
  parseReportText,
  SYNTHETIC_REPORT_SAMPLES,
} from "../reportParser";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function main() {
  console.log("=== Medical Report Summarizer (3 Sample Reports) ===\n");

  for (const sample of SYNTHETIC_REPORT_SAMPLES) {
    const parsed = parseReportText(sample.rawText);
    assert(parsed.length >= 3, `Sample ${sample.id} parsed too few items`);

    const analysis = analyzeReport(parsed, "en");
    console.log(`[${sample.id}] ${sample.labelEn}`);
    console.log(
      `  Parsed=${parsed.length} | Counts=${JSON.stringify(
        analysis.counts
      )} | Critical=${analysis.hasCritical} | Specialty=${
        analysis.suggestedSpecialty
      }`
    );
    analysis.items.forEach((it) => {
      console.log(
        `    - ${it.normalizedName}: ${it.value} ${it.unit} (${it.rangeLow}-${it.rangeHigh}) => [${it.status.toUpperCase()}]`
      );
    });
    console.log(`  Summary: ${analysis.staticSummaryEn}\n`);
  }

  // Verify Sample 3 triggers critical on Creatinine 3.4 (> 3.0 criticalHigh)
  const lk = analyzeReport(
    parseReportText(SYNTHETIC_REPORT_SAMPLES[2].rawText),
    "en"
  );
  assert(lk.hasCritical, "Sample 3 Creatinine 3.4 should trigger critical");
  assert(
    lk.suggestedSpecialty === "Nephrology",
    `Expected Nephrology for elevated creatinine, got ${lk.suggestedSpecialty}`
  );

  // Verify synonym normalization without printed range falls back to adult reference table
  const noRange = parseReportText("Hb: 9.8 g/dL\nFBS: 110 mg/dL");
  assert(noRange.length === 2, "Expected 2 synonym lines");
  assert(
    noRange[0].normalizedName === "Hemoglobin (Hb)" &&
      noRange[0].rangeSource === "indicative-adult",
    "Hb must normalize and use indicative-adult range"
  );
  assert(
    noRange[1].normalizedName === "Fasting Blood Glucose (FBS)",
    "FBS must normalize via synonym map"
  );

  console.log("PASS: All 3 sample report tests & synonym checks succeeded.");
}

main();
