/**
 * Unit tests for /lib/reportParser.ts, /lib/referenceRanges.ts, and /lib/findingsToSpecialty.ts
 * covering 3 synthetic sample reports, boundary values, Hindi Devanagari digits,
 * unreadable line tracking, specialty ranking, and honest guidance rules.
 */

import {
  analyzeReport,
  classifyReportValue,
  parseReportText,
  parseReportTextDetailed,
  SYNTHETIC_REPORT_SAMPLES,
} from "../reportParser";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function main() {
  console.log("=== Medical Report Analyzer (3 Samples + Boundary + Unreadable) ===\n");

  for (const sample of SYNTHETIC_REPORT_SAMPLES) {
    const parsed = parseReportText(sample.rawText);
    assert(parsed.length >= 3, `Sample ${sample.id} parsed too few items`);

    const analysis = analyzeReport(parsed, "en");
    console.log(`[${sample.id}] ${sample.labelEn}`);
    console.log(
      `  Parsed=${parsed.length} | Counts=${JSON.stringify(
        analysis.counts
      )} | Critical=${analysis.hasCritical} | TopSpecialty=${
        analysis.suggestedSpecialty
      }`
    );
    console.log(
      `  Ranked: ${analysis.rankedSpecialties
        .map((r) => `${r.clinicalLabel} (score=${r.score})`)
        .join(" > ")}`
    );
    analysis.items.forEach((it) => {
      console.log(
        `    - ${it.normalizedName}: ${it.value} ${it.unit} (${it.rangeLow}-${it.rangeHigh}) => [${it.status.toUpperCase()}]`
      );
    });
    assert(
      analysis.honestGuidance.questionsToAsk.length >= 4 &&
        analysis.honestGuidance.questionsToAsk.length <= 8,
      "Expected 4-8 tailored questions"
    );
    assert(
      analysis.honestGuidance.genericsNote.includes("Jan Aushadhi"),
      "Expected Jan Aushadhi generics note"
    );
    assert(
      !analysis.honestGuidance.treatmentCategories
        .join(" ")
        .toLowerCase()
        .match(/\b(paracetamol|metformin|atorvastatin|mg)\b/),
      "Guidance must contain zero medicine names or dosages"
    );
    console.log(`  Summary: ${analysis.staticSummaryEn}\n`);
  }

  // Verify Sample 3 triggers critical on Creatinine 3.4 -> Nephrology
  const lk = analyzeReport(
    parseReportText(SYNTHETIC_REPORT_SAMPLES[2].rawText),
    "en"
  );
  assert(lk.hasCritical, "Sample 3 Creatinine 3.4 should trigger critical");
  assert(
    lk.suggestedSpecialty === "Nephrology",
    `Expected Nephrology for elevated creatinine, got ${lk.suggestedSpecialty}`
  );

  // Boundary classification checks
  assert(classifyReportValue(12.0, 12.0, 16.5, 7.0, 20.0) === "normal", "Exact low boundary must be normal");
  assert(classifyReportValue(16.5, 12.0, 16.5, 7.0, 20.0) === "normal", "Exact high boundary must be normal");
  assert(classifyReportValue(17.0, 12.0, 16.5, 7.0, 20.0) === "borderline", "Just above upper boundary must be borderline");
  assert(classifyReportValue(11.6, 12.0, 16.5, 7.0, 20.0) === "borderline", "Just below lower boundary must be borderline");
  assert(classifyReportValue(6.8, 12.0, 16.5, 7.0, 20.0) === "critical", "Below criticalLow must be critical");

  // Hindi Devanagari digits + synonym fallback
  const hindiDigits = parseReportText("Hemoglobin (Hb): १०.४ g/dL\nFBS: ११० mg/dL");
  assert(hindiDigits.length === 2, "Devanagari digits must parse cleanly");
  assert(hindiDigits[0].value === 10.4, `Expected 10.4, got ${hindiDigits[0].value}`);
  assert(hindiDigits[1].value === 110, `Expected 110, got ${hindiDigits[1].value}`);

  // Unreadable lines surfacing
  const messyReport = `SYNTHETIC DIAGNOSTIC REPORT
Hemoglobin (Hb): 10.4 g/dL (12.0 - 16.5)
Blur smudge --- illegible text here
Serum Creatinine: pending sample repeat
Total Cholesterol: 215 mg/dL (120 - 200)`;

  const detailed = parseReportTextDetailed(messyReport);
  assert(detailed.items.length === 2, `Expected 2 valid lines, got ${detailed.items.length}`);
  assert(
    detailed.unreadableLines.length === 2,
    `Expected 2 unreadable lines surfaced, got ${detailed.unreadableLines.length}`
  );
  // Names that only look alike must never be mixed up.
  const nameOf = (line: string) => parseReportText(line)[0]?.normalizedName;
  const names: Array<[string, string]> = [
    ["Fasting Blood Glucose 168 mg/dL 70 - 99", "Fasting Blood Glucose (FBS)"],
    ["Serum AST: 44 U/L (8 - 40)", "SGOT (AST)"],
    ["Platelets: 240000 /uL (150000 - 410000)", "Platelet Count"],
    ["HDL Cholesterol: 45 mg/dL (40 - 60)", "HDL Cholesterol"],
    ["Mean Corpuscular Hemoglobin: 28 pg (27 - 32)", "Mean Corpuscular Hemoglobin"],
    ["Direct Bilirubin: 0.2 mg/dL (0 - 0.3)", "Direct Bilirubin"],
    ["HBsAg: 0.1 S/CO (0 - 1)", "HBsAg"],
  ];
  for (const [line, want] of names) assert(nameOf(line) === want, `"${line}" was read as "${nameOf(line)}"`);
  console.log("Unreadable lines captured:", detailed.unreadableLines);
  console.log("\nPASS: All 3 sample reports, boundaries, Hindi digits, and unreadable line tests passed.");
}

main();
