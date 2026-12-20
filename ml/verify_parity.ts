/**
 * Verifies that pure TypeScript GBR tree-ensemble inference in /lib/costModel.ts
 * matches scikit-learn Python predictions across all 20 verification sample rows.
 */

import { getCostModelArtifact, predictLogCost } from "../lib/costModel";

function main() {
  const artifact = getCostModelArtifact();
  const samples = artifact.verificationSamples;

  if (!samples || samples.length !== 20) {
    throw new Error(`Expected 20 verification samples, got ${samples?.length}`);
  }

  let maxLogDiff = 0;
  let maxInrDiff = 0;

  samples.forEach((sample, idx) => {
    const tsLog = predictLogCost(sample.input);
    const tsInr = Math.exp(tsLog);
    const logDiff = Math.abs(tsLog - sample.pythonLogPrediction);
    const inrDiff = Math.abs(tsInr - sample.pythonInrPrediction);

    maxLogDiff = Math.max(maxLogDiff, logDiff);
    maxInrDiff = Math.max(maxInrDiff, inrDiff);

    console.log(
      `Row ${String(idx + 1).padStart(2, "0")}: ${sample.input.treatment_id} ${sample.input.city.padEnd(8)} | Py=₹${sample.pythonInrPrediction.toFixed(2)} | TS=₹${tsInr.toFixed(2)} | logDiff=${logDiff.toExponential(2)}`
    );

    if (logDiff > 1e-4) {
      throw new Error(`Parity mismatch at row ${idx + 1}: logDiff=${logDiff}`);
    }
  });

  console.log(
    `\nPASS: All ${samples.length} rows match Python within maxLogDiff=${maxLogDiff.toExponential(3)} (maxInrDiff=₹${maxInrDiff.toFixed(4)})`
  );
}

main();
