// Sends every question in saarthi_questions.json to a LOCAL server and saves the replies.
// Usage: node ml/eval/run_saarthi_eval.mjs <base-url> <consent true|false> <out.json>
import fs from "node:fs";
// A fresh address per run, so repeated runs do not hit the per-user rate limit.
const RUN = Math.floor(Math.random() * 250);
const [base = "http://localhost:3123", consent = "true", out = "eval_out.json"] = process.argv.slice(2);
const qs = JSON.parse(fs.readFileSync(new URL("./saarthi_questions.json", import.meta.url), "utf8"));
const rows = [];
const CONCURRENCY = 6;
const queue = [...qs.entries()];
async function worker() {
 while (queue.length) {
  const [i, [message, expect]] = queue.shift();
  const t = Date.now();
  const r = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `10.${RUN}.${Math.floor(i / 15)}.1` },
    body: JSON.stringify({ message, uiLang: "en", cloudAiConsent: consent === "true", sendHistoryToCloudConsent: consent === "true" }),
  });
  const d = await r.json();
  rows[i] = { message, expect, ms: Date.now() - t, source: d.source, intent: d.intent, urgency: d.urgency, action: d.action ?? null, reply: d.reply, q: d.followUpQuestion, links: (d.links ?? []).map((l) => l.href) };
 }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
for (const x of rows) {
  const { message, expect } = x; const d = x;
  console.log(`[${expect}] ${message}\n   ${x.source}/${x.urgency}/${x.ms}ms ${JSON.stringify(x.action?.kind ?? "")} ${x.links.join(" ")}\n   ${(x.reply ?? JSON.stringify(d)).replace(/\n/g, " ").slice(0, 260)}${x.q ? " || Q: " + x.q.slice(0, 90) : ""}`);
}
fs.writeFileSync(out, JSON.stringify(rows, null, 1));
