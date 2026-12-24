/** What does the model make of a message? npx tsx ml/triage/ask.ts "message" "another" */
import fs from "node:fs";
import { readDanger, readDepartments, setDangerModel, setDepartmentModel } from "../../lib/assistant/triageModel";
import { triageText } from "../../lib/assistant/triageModel";
import { analyze } from "../../lib/symptomEngine";
setDangerModel(JSON.parse(fs.readFileSync("public/model/triage_phone.json", "utf8")));
setDepartmentModel(JSON.parse(fs.readFileSync("lib/assistant/triageDepartments.json", "utf8")));
for (const t of process.argv.slice(2)) {
  const d = readDanger(t), a = analyze(t);
  console.log(`${t}\n   [${triageText(t)}] danger ${d?.danger.toFixed(2)} ${d?.kind} ${d?.kindShare.toFixed(2)} | ${readDepartments(t)?.map((x) => `${x.specialty} ${x.share.toFixed(2)}`).join(", ")} | app: ${a.urgency}, ${a.primarySpecialty}, ${a.confidence}`);
}
