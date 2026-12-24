/** Runs a test file with our triage model switched on: npx tsx ml/triage/with-model.ts lib/__tests__/urgentHelp.test.ts */
import fs from "node:fs";
import path from "node:path";
import { setDangerModel, setDepartmentModel } from "../../lib/assistant/triageModel";

setDangerModel(JSON.parse(fs.readFileSync("public/model/triage_phone.json", "utf8")));
setDepartmentModel(JSON.parse(fs.readFileSync("lib/assistant/triageDepartments.json", "utf8")));
require(path.resolve(process.argv[2]));
