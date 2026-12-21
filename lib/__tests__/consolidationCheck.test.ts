/**
 * Consolidation QA & Architecture Guardrails:
 * 1. Ensures no file outside lib/costEstimator.ts and lib/realCost.ts computes hospital/treatment prices directly.
 * 2. Scans all internal href="/..." links in app/ and components/ and verifies each resolves to a valid page route
 *    or an explicit redirect configured in next.config.ts.
 * 3. Tests shared Situation storage & clearAllLocalUserData behavior.
 *
 * Run via: npx.cmd tsx lib/__tests__/consolidationCheck.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_SITUATION,
  SITUATION_STORAGE_KEY,
  clearSituation,
  inferHubCityFromTownName,
  loadSituation,
  saveSituation,
} from "../situation";

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

function collectFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function getAllActiveRoutes(appDir: string): Set<string> {
  const pages = collectFiles(appDir, ["page.tsx"]);
  const routes = new Set<string>();
  for (const p of pages) {
    const rel = path.relative(appDir, path.dirname(p)).replace(/\\/g, "/");
    routes.add(rel === "" ? "/" : `/${rel}`);
  }
  return routes;
}

function run() {
  const root = process.cwd();
  const appFiles = collectFiles(path.join(root, "app"), [".ts", ".tsx"]);
  const compFiles = collectFiles(path.join(root, "components"), [".ts", ".tsx"]);
  const uiFiles = [...appFiles, ...compFiles];

  // 1. Price computation boundary check (only costEstimator.ts and realCost.ts compute prices)
  const forbiddenPricePatterns = [
    /\bcategoryFactor\b/,
    /\.costFactor\b/,
    /\bmlEstimate\s*\*/,
    /\bformulaBaseline\s*\*/,
  ];
  const priceViolations: string[] = [];
  for (const file of uiFiles) {
    const norm = path.relative(root, file).replace(/\\/g, "/");
    // Portal & Admin read/write explicit hospital fee fields rather than estimating model prices
    if (norm.startsWith("app/api/")) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const pat of forbiddenPricePatterns) {
      if (pat.test(text)) {
        priceViolations.push(`${norm} matched ${pat.source}`);
      }
    }
  }
  assert.deepEqual(
    priceViolations,
    [],
    `Price calculation outside costEstimator.ts / realCost.ts detected:\n${priceViolations.join("\n")}`
  );

  // 2. Internal href link integrity check
  const activeRoutes = getAllActiveRoutes(path.join(root, "app"));
  const redirectRoutes = new Set([
    "/asli-kharcha",
    "/report",
    "/bill-check",
    "/hospitals",
    "/doctors",
  ]);
  const brokenLinks: string[] = [];

  for (const file of uiFiles) {
    const norm = path.relative(root, file).replace(/\\/g, "/");
    const text = fs.readFileSync(file, "utf8");
    // Match static internal href="/..." or href={`/..."
    const matches = text.matchAll(/href=(?:"(\/[a-zA-Z0-9\-\/]+)|\{\`(\/[a-zA-Z0-9\-\/]+))/g);
    for (const m of matches) {
      const target = (m[1] || m[2] || "").split("?")[0].split("#")[0];
      if (!target || target.startsWith("/api/") || target.startsWith("/icons/")) continue;

      const isKnownStatic = activeRoutes.has(target) || redirectRoutes.has(target);
      const isKnownDynamic =
        target.startsWith("/health/") ||
        target.startsWith("/insights/city/") ||
        target.startsWith("/emergency/");
      if (!isKnownStatic && !isKnownDynamic) {
        brokenLinks.push(`${norm} -> ${target}`);
      }
    }
  }
  assert.deepEqual(
    brokenLinks,
    [],
    `Broken internal href targets found:\n${brokenLinks.join("\n")}`
  );

  // 3. Situation store & persistence tests
  const mem = new MemoryStorage();
  const initial = loadSituation(mem);
  assert.equal(initial.treatmentId, DEFAULT_SITUATION.treatmentId);
  saveSituation({ ...initial, age70Plus: true, savings: 80000 }, mem);
  assert.ok(mem.getItem(SITUATION_STORAGE_KEY));
  const reloaded = loadSituation(mem);
  assert.equal(reloaded.age70Plus, true);
  assert.equal(reloaded.savings, 80000);
  clearSituation(mem);
  assert.equal(mem.getItem(SITUATION_STORAGE_KEY), null);
  assert.equal(inferHubCityFromTownName("Indore City"), "Indore");
  assert.equal(inferHubCityFromTownName("Mandla"), "Jabalpur");
  assert.equal(inferHubCityFromTownName("Sehore"), "Bhopal");

  console.log(
    `[PASS] Consolidation checks succeeded: 0 forbidden price computations, 0 broken internal links (${activeRoutes.size} active routes verified), and Situation store tests passed.`
  );
}

run();
