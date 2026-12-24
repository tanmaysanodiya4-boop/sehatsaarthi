/**
 * Our own danger and department model (ml/triage).
 * Run via: npx tsx lib/__tests__/triageModel.test.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { gzipSync } from "node:zlib";
import triage from "../../public/model/triage_metrics.json";
import { readDanger, readDepartments, setDangerModel, setDepartmentModel, triageText } from "../assistant/triageModel";
import { detectUrgentHelp, isDangerNow } from "../assistant/urgentHelp";
import { analyze } from "../symptomEngine";
import { triageModelPoint } from "../modelFacts";
import { version } from "../assistant/triageVersion.json";

const read = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));
type Row = { kind: string; label: string; text: string };
const dev = read("ml/triage/dev.json") as Row[];

// Until the model is loaded, the fixed rules work alone.
assert.equal(readDanger("papa ko hosh nahi aa raha"), null);
const rulesSaid = dev.map((r) => isDangerNow(r.text));

setDangerModel(read("public/model/triage_phone.json"));
setDepartmentModel(read("lib/assistant/triageDepartments.json"));

// TypeScript gives the same answer as the trained Python model.
const samples = read("ml/triage/samples.json") as Array<{ t: string; danger: number; department: string; share: number }>;
assert.ok(samples.length >= 50);
for (const s of samples) {
  if (triageText(s.t) !== s.t) continue; // already clean text; a few words shorten further when cleaned twice
  const d = readDanger(s.t);
  const p = readDepartments(s.t);
  if (d) assert.ok(Math.abs(d.danger - s.danger) < 0.005, `${s.t}: ${d.danger} vs ${s.danger}`);
  if (p) assert.ok(p[0].specialty === s.department && Math.abs(p[0].share - s.share) < 0.005, s.t);
}
assert.ok(samples.filter((s) => triageText(s.t) === s.t).length >= 45);

// The model only ever adds an alarm. It never cancels one.
dev.forEach((r, i) => { if (rulesSaid[i]) assert.ok(isDangerNow(r.text), `model cancelled an alarm: ${r.text}`); });

// Danger said in many ways, with no exact keyword.
for (const text of [
  "papa ka ek taraf ka haath pair nahi hil raha aur muh tedha ho gaya", "seene me bahut tez dard ho raha hai pasina bhi", "didi ke saans bilkul nahi aa rahi neele pad gaye hai",
  "chacha ji ko behosh hue 5 minute ho gaye uth nahi rahe", "मम्मी का मुंह टेढ़ा हो गया और बोल नहीं पा रही हैं", "my father collapsed and is not responding", "khoon nahi ruk raha hai haath se bahut gehra kata hai",
]) assert.ok(isDangerNow(text), `missed: ${text}`);

// Said NOT to be there.
for (const text of ["nahi, seene mein dard nahi hai aur pasina bhi nahi hai", "no chest pain, just gas", "सीने में दर्द नहीं है", "khana kha liya", "Mere ko bahut tension ho rahi hai.", "papa ko saans phoolti hai seedhi chadhne par"])
  assert.ok(!isDangerNow(text), `false alarm: ${text}`);
// ...but "the pain is not stopping" is not a denial.
assert.match(triageText("seene me dard nahi ruk raha"), /dard nahi ruk/);

// Everyday messages with the model on.
const src = fs.readFileSync("lib/__tests__/urgentHelp.test.ts", "utf8");
const everyday = [...src.slice(src.indexOf("Everyday messages must not"), src.indexOf("false alarm: ")).matchAll(/"([^"]{4,})"/g)].map((m) => m[1]);
assert.ok(everyday.length > 20);
for (const text of everyday) if (text.length < 90) assert.ok(!detectUrgentHelp(text) || detectUrgentHelp(text)?.level !== "emergency", `false alarm: ${text}`);

// Practice set: a retrained model must not be worse than this.
const share = (g: Row[], ok: (r: Row) => boolean) => g.filter(ok).length / g.length;
const calledEmergency = (r: Row) => isDangerNow(r.text) || analyze(r.text).urgency === "emergency";
assert.ok(share(dev.filter((r) => r.kind === "danger"), calledEmergency) >= 0.97);
assert.ok(share(dev.filter((r) => r.kind === "care"), calledEmergency) <= 0.08);
assert.ok(share(dev.filter((r) => r.kind === "care"), (r) => analyze(r.text).primarySpecialty === r.label) >= 0.84);

// The app, the phone file and the published scores all belong to the same model.
for (const f of ["public/model/triage_phone.json", "lib/assistant/triageDepartments.json", "public/model/triage_metrics.json"]) assert.equal((read(f) as { version: string }).version, version, f);

// Small enough for a slow phone connection.
assert.ok(gzipSync(fs.readFileSync("public/model/triage_phone.json")).length < 100_000);

// What we tell people includes the bad news, not just the good.
for (const lang of ["en", "hi"] as const) {
  const point = triageModelPoint(lang);
  for (const v of [triage.rulesAndModel.dangerFound, triage.rulesAndModel.falseAlarmOrdinaryIllness, triage.rulesAndModel.departmentRight]) assert.ok(point.includes(`${Math.round(v * 100)}%`));
}
assert.match(triageModelPoint("en"), /written by AI.*no doctor has checked/);
console.log("triageModel: all OK");
