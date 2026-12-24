/** Server only: loads both parts of our own triage model. Import once from an API route. */
import dangerFile from "@/public/model/triage_phone.json";
import departmentFile from "./triageDepartments.json";
import { setDangerModel, setDepartmentModel, type DangerModelFile, type DepartmentModelFile } from "./triageModel";

setDangerModel(dangerFile as unknown as DangerModelFile);
setDepartmentModel(departmentFile as unknown as DepartmentModelFile);
