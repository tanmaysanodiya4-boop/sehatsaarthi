/** Everyday messages from our own tests: the model must stay quiet on every one of them. */
import fs from "node:fs";
import { readDanger, setDangerModel } from "../../lib/assistant/triageModel";
setDangerModel(JSON.parse(fs.readFileSync("public/model/triage_phone.json", "utf8")));
const src = fs.readFileSync("lib/__tests__/emergencyNow.test.ts", "utf8");
const grab = (name: string) => src.match(new RegExp(`const ${name} = list\\(\`([\\s\\S]*?)\``))![1].split("|").map((s) => s.trim()).filter(Boolean);
const normal = grab("NORMAL"), danger = grab("DANGER");
const help = fs.readFileSync("lib/__tests__/urgentHelp.test.ts", "utf8");
const block = help.slice(help.indexOf("Everyday messages must not"), help.indexOf("false alarm: "));
normal.push(...[...block.matchAll(/"([^"]{4,})"/g)].map((m) => m[1]).filter((t) => t.length < 90));
normal.push(...["Mere ko bahut tension ho rahi hai.", "seene mein dard hai", "I am really scared.", "Mere pet mein dard hai.", "Mujhe kis doctor ko dikhana chahiye?", "mummy ko bp high hai aur chakkar"]);
const loud = normal.filter((t) => readDanger(t)?.alarm);
console.log(`everyday messages: ${loud.length} of ${normal.length} raise an alarm`, loud.map((t) => `${t} (${readDanger(t)!.danger.toFixed(2)} ${readDanger(t)!.kind})`));
console.log(`cries for help found by the model alone: ${danger.filter((t) => readDanger(t)?.alarm).length} of ${danger.length}`);
