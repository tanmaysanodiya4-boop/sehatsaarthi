// Asks Gemini to write example user messages for each intent (no user data is involved).
// Training and test sentences come from DIFFERENT models and prompts so the test stays fair.
//   train = training, dev = looked at while improving the model, test = scored once at the end
// Usage: node ml/intent/collect_sentences.mjs train|dev|test
import fs from "node:fs";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
const split = ["test", "dev"].includes(process.argv[2]) ? process.argv[2] : "train";
const models = split === "test" ? ["gemini-3.1-flash-lite"] : split === "dev" ? ["gemini-3.5-flash-lite"] : ["gemini-3-flash-preview", "gemini-flash-lite-latest"];
const INTENTS = {
  hospital_care: "names ONE specific hospital (real hospital names of Madhya Pradesh, e.g. AIIMS Bhopal, Hamidia, Bansal, Choithram, Bombay Hospital, Chirayu, CHL, Medanta Indore) and wants to open it, see it, or get treated there for some disease",
  cost: "asks how much a named treatment, test or operation costs (may or may not name a city)",
  find_care: "wants the app to find or suggest a hospital or doctor for a disease or a specialty, or near them, WITHOUT naming a specific hospital",
  compare: "wants to compare two or more hospitals or know which of them is better or cheaper",
  open_page: "asks the app to open one of its own pages: bill scan, lab report scan, emergency page, premium plan, my appointments, health book, city insights, compare page, cost page",
  booking: "wants to book, change or cancel a doctor appointment",
  health_info: "asks a general knowledge question about a disease or health (what is it, causes, diet, prevention, symptoms of X, normal BP value), not describing their own pain",
  symptom: "describes what they or a family member is feeling right now (pain, fever, cough, itching, tiredness...) and has NOT named a hospital or asked a price",
  scheme: "asks about the Ayushman card, PM-JAY, insurance, or says they have no money for treatment",
  chat: "small talk or unrelated things: greetings, jokes, thanks, who are you, maths, cricket, weather, politics, insults, random letters",
};
const key = process.env.GEMINI_API_KEY;
async function ask(model, prompt) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: AbortSignal.timeout(45000),
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 1, maxOutputTokens: 6000, responseMimeType: "application/json", responseSchema: { type: "ARRAY", items: { type: "STRING" } } } }),
      });
      if (r.ok) return JSON.parse((await r.json()).candidates[0].content.parts.map((p) => p.text ?? "").join(""));
    } catch { /* retry */ }
    await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
  }
  return [];
}
const STYLE = split === "test"
  ? ["You are collecting messages from first-time smartphone users in Sehore, Vidisha, Sagar and Ujjain. Mix Hinglish, Hindi script and broken English; some polite, some blunt, some with no spaces or missing vowels, some spoken into voice typing."]
  : split === "dev"
  ? ["Write them the way a shopkeeper, a farmer, a student and a grandmother in small-town Madhya Pradesh would type in a hurry. About 60% Hinglish (Roman Hindi) with real spelling mistakes, 20% Hindi in Devanagari, 20% simple Indian English."]
  : ["Casual Hinglish (Roman Hindi) with many different spellings and typos.", "Half Hindi in Devanagari, half simple Indian English.", "Very short messages of 2 to 5 words, mostly Hinglish.", "Longer, rambling Hinglish messages with family details and spelling mistakes.", "Hinglish and Hindi. Every message mentions a Madhya Pradesh city (Bhopal, Indore, Sagar, Ujjain, Jabalpur, Gwalior...) and, only where the task needs hospitals, hospitals of that city."];
const n = split === "train" ? 40 : 25;
const file = new URL(`./${split}.json`, import.meta.url);
// Keeps what is already collected and only asks again for intents that came back short.
const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
const jobs = [];
for (const [intent, desc] of Object.entries(INTENTS)) {
  const missing = Math.ceil((n * STYLE.length - out.filter((o) => o.intent === intent).length) / n);
  STYLE.slice(0, Math.max(0, missing)).forEach((style, si) => jobs.push({ intent, desc, style, model: models[(si + 1) % models.length] }));
}
await Promise.all(Array.from({ length: 4 }, async () => {
  while (jobs.length) {
    const j = jobs.shift();
    const list = await ask(j.model, `Write ${n} different messages that real people would type to a health app's chat assistant in India. In every message the user ${j.desc}. ${j.style} Vary the diseases, wording and length. No numbering.`);
    for (const text of list) if (typeof text === "string" && text.trim()) out.push({ intent: j.intent, text: text.trim() });
  }
}));
out.sort((a, b) => a.intent.localeCompare(b.intent) || a.text.localeCompare(b.text));
fs.writeFileSync(file, JSON.stringify(out, null, 0).replace(/\},\{/g, "},\n{"));
const c = {}; out.forEach((o) => (c[o.intent] = (c[o.intent] ?? 0) + 1)); console.log(split, out.length, JSON.stringify(c));
