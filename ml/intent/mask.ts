/** Prepares sentences for training exactly the way the app does: names become tags. */
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { maskEntities } from "../../lib/assistant/entities";
import { cleanText } from "../../lib/assistant/linearModel";
import { getHospitalIndex } from "../../lib/assistant/hospitalIndex";

(async () => {
  const index = getHospitalIndex();
  for (const split of ["train", "dev", "test"]) {
    if (!fs.existsSync(`ml/intent/${split}.json`)) continue;
    const rows = JSON.parse(fs.readFileSync(`ml/intent/${split}.json`, "utf8")) as Array<{ intent: string; text: string; by?: string }>;
    if (split === "train") rows.push(...JSON.parse(execFileSync("python", ["ml/intent/phrases.py"], { encoding: "utf8" })));
    const out = rows.map((r) => {
      const masked = maskEntities(r.text, index);
      return { ...r, masked, clean: cleanText(masked) };
    });
    fs.writeFileSync(`ml/intent/${split}.masked.json`, JSON.stringify(out).replace(/\},\{/g, "},\n{"));
  }
  console.log(`masked with ${index.list.length} hospitals`);
  process.exit(0);
})();
