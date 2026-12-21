/**
 * Model-honesty guardrails.
 * 1. No user-visible string may hard-code a model number (tree count, MAE, RMSE, R², rows, coverage)
 *    — those must come from lib/modelFacts.ts (which reads /public/model/metrics.json).
 * 2. No file may claim the ML model is "more accurate" / "outperforms" / "beats" unless metrics.json proves it.
 * 3. The generated comparison sentence switches correctly in both directions.
 *
 * Run via: npx.cmd tsx lib/__tests__/modelHonesty.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import metrics from "../../public/model/metrics.json";
import { comparisonSentenceFor, mlHasLowerError, MODEL_FACTS } from "../modelFacts";

const root = process.cwd();

function collect(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...collect(full, exts));
    else if (exts.some((x) => e.name.endsWith(x))) out.push(full);
  }
  return out;
}

const scanFiles = [
  ...collect(path.join(root, "app"), [".tsx", ".ts"]),
  ...collect(path.join(root, "components"), [".tsx", ".ts"]),
  ...collect(path.join(root, "lib"), [".ts", ".tsx"]).filter(
    (f) => !f.includes("__tests__") && !f.endsWith("modelFacts.ts")
  ),
  path.join(root, "README.md"),
  // docs/DATA_SOURCES.md is generated from metrics.json by `npm run docs:sources`, so it is exempt.
  ...collect(path.join(root, "docs"), [".md"]).filter((f) => !f.endsWith("DATA_SOURCES.md")),
].filter((f) => fs.existsSync(f));

// Every spelling of each model number that could appear in copy.
function variants(n: number, decimals: number[]): string[] {
  const out = new Set<string>();
  for (const d of decimals) {
    const fixed = n.toFixed(d);
    out.add(fixed);
    if (Math.abs(n) >= 1000) out.add(Number(fixed).toLocaleString("en-IN", { minimumFractionDigits: d }));
  }
  return [...out];
}
const bc = metrics.baselineComparison;
const modelNumbers = [
  ...variants(metrics.hyperparameters.n_estimators, [0]),
  "120", // the old, wrong tree count
  ...variants(metrics.maeInr, [0, 2]),
  ...variants(bc.baselineMaeInr, [0, 2]),
  ...variants(metrics.rmseInr, [0, 2]),
  ...variants(bc.baselineRmseInr, [0, 2]),
  ...variants(metrics.r2Inr, [2, 3, 4]),
  ...variants(metrics.r2Log, [2, 3, 4]),
  ...variants(bc.baselineR2Inr, [2, 3, 4]),
  ...variants(metrics.totalRows, [0]),
  ...variants(metrics.trainRows, [0]),
  ...variants(metrics.testRows, [0]),
  "5,034",
  "5034",
];
const escaped = modelNumbers.map((v) => v.replace(/[.,]/g, (c) => `\\${c}`));
const numberRe = new RegExp(`(?<![\\d.,])(?:${escaped.join("|")})(?![\\d])`);
const modelContextRe =
  /\b(trees?|MAE|RMSE|R²|R2|model|GBT|Gradient|episodes|test cases|held-out|training rows|avg\.? error)\b|ट्री|मॉडल|त्रुटि|मामलों|ग्रेडिएंट/i;

// Text that reaches a user: string literals and JSX text on a single line.
const literalRe = /"([^"\n]{3,})"|`([^`\n]{3,})`|>([^<>{}\n]{3,})</g;

const literalViolations: string[] = [];
for (const file of scanFiles) {
  const rel = path.relative(root, file).replace(/\\/g, "/");
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    const isMd = rel.endsWith(".md");
    const pieces = isMd ? [line] : [...line.matchAll(literalRe)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");
    for (const p of pieces) {
      if (numberRe.test(p) && modelContextRe.test(p)) {
        literalViolations.push(`${rel}:${i + 1}: ${p.trim().slice(0, 120)}`);
      }
    }
  });
}
assert.deepEqual(
  literalViolations,
  [],
  `Hard-coded model numbers found (use lib/modelFacts.ts):\n${literalViolations.join("\n")}`
);

// 2. Superiority claims about the ML model.
const claimRe =
  /(ML|model|मॉडल)[^.\n"]{0,60}\b(more accurate|outperforms?|beats|improves MAE|better MAE|lower error than the formula)\b|बेहतर MAE|ML मॉडल[^।\n"]{0,40}बेहतर/i;
const claimViolations: string[] = [];
if (!mlHasLowerError) {
  for (const file of scanFiles) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    fs.readFileSync(file, "utf8")
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (claimRe.test(line)) claimViolations.push(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`);
      });
  }
}
assert.deepEqual(
  claimViolations,
  [],
  `ML superiority claims found but metrics.json shows the formula has lower MAE:\n${claimViolations.join("\n")}`
);

// 3. Generated sentence switches on the numbers.
const worse = comparisonSentenceFor({ mlMaeInr: 7000, formulaMaeInr: 4000, testRows: 100 }, "en");
assert.match(worse, /simple pricing formula currently has the lower average error/);
assert.doesNotMatch(worse, /ML model has the lower/);
const better = comparisonSentenceFor({ mlMaeInr: 3000, formulaMaeInr: 4000, testRows: 100 }, "en");
assert.match(better, /ML model has the lower average error/);
assert.equal(MODEL_FACTS.treeCount, metrics.hyperparameters.n_estimators);
assert.equal(mlHasLowerError, metrics.maeInr < bc.baselineMaeInr);

console.log(
  `[PASS] Model honesty: ${scanFiles.length} files scanned, no hard-coded model numbers, no unproven ML claims (ML MAE ${MODEL_FACTS.mlMaeInr} vs formula ${MODEL_FACTS.formulaMaeInr}).`
);
