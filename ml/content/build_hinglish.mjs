// Merges the hand-written Hinglish text into data/conditions.hinglish.json and checks that
// every list has the same length and the same numbers as the English original.
import fs from "node:fs";
const KEY = { s: "symptoms", c: "causes", p: "prevention", w: "whenToSeeDoctor" };
const conds = JSON.parse(fs.readFileSync("data/conditions.json", "utf8"));
const OUT = "data/conditions.hinglish.json";
const out = JSON.parse(fs.readFileSync(OUT, "utf8"));
for (const block of fs.readFileSync("ml/content/hinglish_part2.txt", "utf8").split(/^#/m).slice(1)) {
  const [slug, summary, ...lines] = block.trim().split(/\r?\n/);
  out[slug] = { summary, ...Object.fromEntries(lines.map((l) => [KEY[l[0]], l.slice(3).split(" | ")])) };
}
const nums = (v) => (JSON.stringify(v).match(/\d+(?:\.\d+)?/g) ?? []).sort().join();
let bad = 0;
for (const c of conds) {
  const h = out[c.slug];
  for (const f of Object.values(KEY)) {
    if (h?.[f]?.length !== c[f].en.length || nums(h[f]) !== nums(c[f].en)) { bad++; console.log(c.slug, f, h?.[f]?.length, c[f].en.length, nums(h?.[f]), "/", nums(c[f].en)); }
  }
  if (/[\u0900-\u097F—]/.test(JSON.stringify(h))) { bad++; console.log(c.slug, "script"); }
  delete h.treatmentApproaches;
}
fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(conds.map((c) => [c.slug, out[c.slug]])), null, 1));
console.log(Object.keys(out).length, "conditions,", bad, "problems");
