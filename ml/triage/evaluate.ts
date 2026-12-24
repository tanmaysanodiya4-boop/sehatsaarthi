/**
 * Scores the whole triage path exactly as the app runs it: fixed rules first, then our own model.
 *   npx tsx ml/triage/evaluate.ts dev [rules] [show]   while improving (rules = model off, show = list mistakes)
 *   npx tsx ml/triage/evaluate.ts test                 only for a finished model: writes public/model/triage_metrics.json
 */
import fs from "node:fs";
import { analyze } from "../../lib/symptomEngine";
import { setDangerModel, setDepartmentModel } from "../../lib/assistant/triageModel";
import { detectUrgentHelp, isDangerNow } from "../../lib/assistant/urgentHelp";

const split = process.argv[2] === "test" ? "test" : "dev";
const show = process.argv.includes("show") && split === "dev";
const switchModelOn = () => {
  setDangerModel(JSON.parse(fs.readFileSync("public/model/triage_phone.json", "utf8")));
  setDepartmentModel(JSON.parse(fs.readFileSync("lib/assistant/triageDepartments.json", "utf8")));
};
type Row = { kind: "care" | "danger" | "lookalike"; label: string; text: string };
const rows = JSON.parse(fs.readFileSync(`ml/triage/${split}.json`, "utf8")) as Row[];

const run = () => rows.map((r) => {
  const a = analyze(r.text);
  const opens = isDangerNow(r.text) || a.isSelfHarm;
  return { ...r, opens, emergency: opens || a.urgency === "emergency", urgency: a.urgency, help: detectUrgentHelp(r.text)?.level ?? "", dept: a.primarySpecialty };
});
type Result = ReturnType<typeof run>;
const share = (g: Result, ok: (r: Result[number]) => boolean) => Math.round((1e4 * g.filter(ok).length) / g.length) / 1e4;
const score = (res: Result) => {
  const of = (kind: Row["kind"]) => res.filter((r) => r.kind === kind);
  return {
    dangerFound: share(of("danger"), (r) => r.emergency),
    dangerOpens108: share(of("danger"), (r) => r.opens),
    falseAlarmOrdinaryIllness: share(of("care"), (r) => r.emergency),
    falseAlarmSoundsDangerous: share(of("lookalike"), (r) => r.emergency),
    departmentRight: share(of("care"), (r) => r.dept === r.label),
  };
};

const rulesOnly = process.argv.includes("rules") || split === "test" ? run() : null;
if (rulesOnly) console.log("rules only      ", score(rulesOnly));
if (process.argv.includes("rules")) process.exit(0);
switchModelOn();
const res = run();
const final = score(res);
console.log("rules and model ", final);
if (split === "test" && rulesOnly) {
  const count = (k: Row["kind"]) => rows.filter((r) => r.kind === k).length;
  const file = {
    modelType: "Logistic regression over letter groups, words and word pairs",
    version: (JSON.parse(fs.readFileSync("public/model/triage_phone.json", "utf8")) as { version: string }).version,
    testMessages: rows.length, dangerMessages: count("danger"), illnessMessages: count("care"), soundsDangerousMessages: count("lookalike"),
    departments: new Set(rows.filter((r) => r.kind === "care").map((r) => r.label)).size,
    rulesOnly: score(rulesOnly), rulesAndModel: final,
    note: "Test messages were written by a language model that wrote none of the learning messages. They are not from real patients, and no doctor has checked this model. Scored twice: the second time after a fix for vomiting, loose motions and headache that came from our own list of everyday complaints. Nobody read the test messages.",
  };
  fs.writeFileSync("public/model/triage_metrics.json", JSON.stringify(file, null, 2) + "\n");
}
for (const kind of ["danger", "care"] as const) {
  console.log(`\n${kind}: by type`);
  for (const label of [...new Set(res.filter((r) => r.kind === kind).map((r) => r.label))]) {
    const g = res.filter((r) => r.kind === kind && r.label === label);
    const ok = g.filter((r) => (kind === "danger" ? r.emergency : r.dept === label)).length;
    const wrong = kind === "care" ? [...new Set(g.filter((r) => r.dept !== label).map((r) => r.dept))].join(", ") : "";
    console.log(" ", label.padEnd(36), `${ok}/${g.length}`, wrong);
  }
}
if (show) {
  for (const r of res) {
    if (r.emergency !== (r.kind === "danger")) console.log(r.emergency ? "FALSE ALARM" : "MISSED", `[${r.label}]`, r.urgency, r.help, "|", r.text.slice(0, 170));
  }
}
process.exit(0);
