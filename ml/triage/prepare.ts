/** Cleans every sentence exactly the way the app does (one spelling, Hindi to Roman letters), ready for training. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { triageText } from "../../lib/assistant/triageModel";

type Row = { kind: string; label: string; style?: number; by?: string; text: string };
const read = (f: string) => JSON.parse(fs.readFileSync(f, "utf8")) as Row[];
const py = process.env.PYTHON ?? "python";
const hand = JSON.parse(
  execFileSync(py, ["-c", "import json,sys;sys.path.insert(0,'ml/triage');from phrases import expand;sys.stdout.buffer.write(json.dumps(expand()).encode())"], { encoding: "utf8", maxBuffer: 1 << 26 })
) as Row[];
// Ordinary chat messages (prices, bookings, small talk) teach the model what is NOT a health scare.
const chat = (split: string) =>
  (JSON.parse(fs.readFileSync(`ml/intent/${split}.json`, "utf8")) as Array<{ intent: string; text: string }>)
    .filter((r) => r.intent !== "symptom")
    .map((r) => ({ kind: "other", label: r.intent, by: "intent-set", text: r.text }));

const sets: Record<string, Row[]> = {
  train: [...read("ml/triage/train.json"), ...hand, ...chat("train")],
  dev: [...read("ml/triage/dev.json"), ...chat("dev")],
  test: [...read("ml/triage/test.json"), ...chat("test")],
};
const out: Record<string, unknown> = {};
for (const [k, rows] of Object.entries(sets)) out[k] = rows.map((r) => ({ kind: r.kind, label: r.label, by: r.by, t: triageText(r.text) }));
const target = process.argv[2] ?? "ml/triage/prepared.json";
fs.writeFileSync(target, JSON.stringify(out));
console.log(Object.entries(out).map(([k, v]) => `${k} ${(v as unknown[]).length}`).join(", "));
