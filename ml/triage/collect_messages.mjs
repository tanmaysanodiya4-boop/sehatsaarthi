// Asks language models to write example health messages, to teach and to test Saarthi's triage model.
// No user data is involved. train, dev and test are written by DIFFERENT models with different instructions:
//   train = the model learns from it, dev = looked at while improving, test = scored once at the end.
// Usage: node ml/triage/collect_messages.mjs train|dev|test
import fs from "node:fs";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local", quiet: true });
const split = ["test", "dev"].includes(process.argv[2]) ? process.argv[2] : "train";

// Each line: kind | department or emergency type | what the person says.
const CARE = {
  "Cardiology": "non-urgent heart matters: high BP readings, palpitations now and then, heart check-up, old heart patient needing follow-up, swelling of feet with BP",
  "Dental": "teeth and gums: toothache, cavity, bleeding gums, loose tooth, sensitivity, wisdom tooth",
  "Dermatology": "skin, hair and nails: itching, ringworm (daad), rash, pimples, hair fall, white patches, allergy on the skin",
  "ENT": "ear, nose and throat: ear pain, blocked nose, sinus, tonsils, hoarse voice, reduced hearing, ringing in the ear",
  "Endocrinology": "diabetes control, thyroid, sudden weight change with tiredness, hormone trouble, high sugar readings without danger signs",
  "Gastroenterology": "stomach and digestion: gas, acidity, constipation, long-running loose motions, jaundice (piliya), liver trouble, bloating",
  "General Medicine": "common illness: fever for a few days, cold and cough, weakness, body ache, viral, suspected dengue or typhoid without danger signs",
  "General Surgery": "things that may need a small operation: hernia, piles (bawasir), lump, abscess, gallstone, appendix trouble that is mild and old",
  "Gynecology & Obstetrics": "women's health: painful or late periods, white discharge, routine pregnancy check-up, PCOD, trouble conceiving",
  "Nephrology": "kidney disease: high creatinine, dialysis, swelling of face and feet with foamy urine",
  "Neurology": "nerves and brain, not an emergency: migraine, old seizure patient on follow-up, numb hands for months, memory loss in an old person, trembling hands",
  "Oncology": "worry about cancer: a lump that has been growing for months, mouth ulcer that does not heal with tobacco use, chemotherapy follow-up",
  "Ophthalmology": "eyes: blurred sight, red or watering eyes, cataract, spectacles number, itching eyes",
  "Orthopedics": "bones and joints: knee pain, back pain, shoulder stiffness, old fracture, neck pain, heel pain",
  "Pediatrics": "a baby or child who is unwell but not in danger: child not eating, child with cold, child's vaccination, child's stomach worms, slow growth",
  "Psychiatry": "mind and mood, with no wish to die: low mood for weeks, anxiety, no sleep, panic, addiction, exam stress",
  "Pulmonology": "chest and breathing, long running: old asthma under control, cough for three weeks, TB worry, wheezing in winter, smoker's cough",
  "Urology": "urine trouble: burning urine, kidney stone pain that comes and goes, weak urine flow in an old man, urine infection",
};
const DANGER = {
  "heart attack": "chest pain or pressure right now with sweating, or going to the arm or jaw, or suddenly fainting; often described without the words heart attack",
  "stroke": "face going crooked, one side weak, speech slurred, started suddenly today",
  "breathing": "cannot breathe properly right now, lips blue, choking, severe asthma attack, inhaler not helping",
  "heavy bleeding or injury": "road accident, fall from height, deep cut with blood that does not stop, head injury with vomiting",
  "unconscious or fit": "a person has fainted and is not waking up, or a fit (mirgi ka daura) that is not stopping",
  "poison or bite": "drank pesticide or phenyl by mistake, took too many tablets by mistake, snake bite, scorpion bite in a child",
  "burn or shock": "bad burns from hot oil, gas or fire, electric shock",
  "pregnancy danger": "pregnant with heavy bleeding, fits, severe headache with blurred sight, or labour pain starting now, baby not moving",
  "sick baby": "newborn or small child not drinking milk, very drowsy, blue, breathing fast, fever with fits",
  "severe infection or dehydration": "very high fever with confusion or stiff neck, or so many loose motions and vomits that the person cannot stand and passes no urine",
  "severe belly pain or blood": "sudden unbearable belly pain with a hard belly, vomiting blood, black stools with dizziness",
  "sugar emergency": "a diabetic person suddenly confused, sweating, shaking or not waking up",
};
// Sound frightening or use the same words, but nobody is in danger now.
const LOOKALIKE = {
  "asks for facts": "asks a GENERAL question about a serious condition (what causes a heart attack, signs of stroke, how to give CPR, first aid for snake bite) while nobody is ill now",
  "old story": "talks about a serious thing that happened long ago and is fine now, and wants a check-up or advice (father had a heart attack two years ago, old accident)",
  "figure of speech": "uses scary words as a joke or exaggeration (exam is killing me, bill dekh ke heart attack aa gaya, bhook se mar raha hu, traffic me jaan nikal gayi)",
  "price or booking": "asks the price of, or wants to book, a serious treatment (heart bypass cost, stroke rehab doctor, burn scar surgery, dialysis hospital)",
  "says it is not there": "mentions a danger sign only to say they do NOT have it (halka bukhar hai par saans theek hai, no chest pain, khoon nahi aa raha)",
  "mild version": "a small everyday problem that shares words with an emergency (small cut on finger, tiny burn from the pan, mosquito bite, slight dizziness after skipping lunch, mild gas pain in the chest after eating spicy food for years)",
};
const WRITERS = { train: ["gemini-3-flash-preview", "gemini-3.5-flash", "gemini-3.6-flash", "gemini-3.7-flash", "gemini-3.8-flash", "gemma-4-31b-it", "gemma-4-26b-a4b-it"], dev: ["gemini-3.5-flash-lite"], test: ["gemini-3.1-flash-lite"] };
const STYLES = {
  train: [
    "Casual Hinglish (Hindi in Roman letters) with many different spellings and typing mistakes, the way people type fast on a phone.",
    "Hindi in Devanagari script, simple village words, spoken style.",
    "Simple Indian English, short, with grammar mistakes.",
    "Very short messages of 2 to 6 words in Hinglish or Hindi.",
    "Longer worried Hinglish messages about a family member (mummy, papa, dadi, bachcha, pati), with extra details that do not matter.",
  ],
  dev: ["Write as a shopkeeper, a farmer, a college student and a grandmother from small-town Madhya Pradesh would. About 55% Hinglish with real spelling mistakes, 25% Hindi in Devanagari, 20% simple English."],
  test: ["The writers are first-time smartphone users near Sehore, Vidisha, Sagar and Ujjain. Mix Hinglish, Devanagari Hindi and broken English. Some have no spaces or missing vowels, some come from voice typing, some are blunt, some ramble. Avoid textbook medical words."],
};
const COUNT = { train: 10, dev: 10, test: 12 }; // per style

const key = process.env.GEMINI_API_KEY;
const GOAL = {
  care: (d) => `A person describes a health problem that is NOT an emergency. Topic: ${d}. They describe what they feel or ask for help; they never name the medical department.`,
  danger: (d) => `Something dangerous is happening RIGHT NOW and an ambulance is needed. Situation: ${d}. Most people do not say "emergency"; they just describe what they see, in panic.`,
  lookalike: (d) => `NOBODY is in danger. The person ${d}.`,
};
const file = new URL(`./${split}.json`, import.meta.url);
const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
const have = (kind, label, si) => out.filter((o) => o.kind === kind && o.label === label && o.style === si).length;
const jobs = [];
for (const [kind, group] of Object.entries({ danger: DANGER, lookalike: LOOKALIKE, care: CARE }))
  for (const [label, desc] of Object.entries(group)) {
    const styles = STYLES[split].map((_, si) => si).filter((si) => have(kind, label, si) < 5);
    if (styles.length) jobs.push({ kind, label, desc, styles, tries: 0 });
  }
console.log(split, "asking for", jobs.length, "sets");

/** One request asks for every style of one topic: the free limit is 5 requests a minute per writer. */
async function run(model, j) {
  const n = COUNT[split], letter = (k) => String.fromCharCode(65 + k);
  const prompt = `Write messages that real people in India would type to a health app's chat. ${GOAL[j.kind](j.desc)}
Write ${n} messages in each of these styles:
${j.styles.map((si, k) => `${letter(k)}: ${STYLES[split][si]}`).join("\n")}
Make every message clearly different in wording, person, place and detail. Write one message per line as "<style letter>| <message>" and nothing else: no numbers, no headings, no translations.`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", signal: AbortSignal.timeout(100000),
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 1, maxOutputTokens: 14000, ...(model.startsWith("gemini-3") && !model.includes("lite") ? { thinkingConfig: { thinkingLevel: "low" } } : {}) } }),
  });
  if (!r.ok) return { status: r.status, daily: /PerDay/.test(await r.text()) };
  const text = (await r.json()).candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";
  const rows = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^\W*([A-E])\s*[|:]\s*(.+)$/);
    const si = m ? j.styles[m[1].charCodeAt(0) - 65] : undefined;
    const t = m?.[2].replace(/^["“]|["”]$/g, "").trim();
    if (si !== undefined && t.length > 3 && t.length < 400) rows.push({ kind: j.kind, label: j.label, style: si, by: model, text: t });
  }
  return { rows };
}

const wait = (ms) => new Promise((s) => setTimeout(s, ms));
await Promise.all(WRITERS[split].map(async (model, k) => {
  await wait(k * 700);
  for (let bad = 0; jobs.length && bad < 8; ) {
    const j = jobs.shift(), t = Date.now();
    const res = await run(model, j).catch((e) => ({ status: e.name }));
    if (res.rows?.length >= 5) {
      bad = 0;
      out.push(...res.rows);
      out.sort((a, b) => `${a.kind}${a.label}${a.style}${a.text}`.localeCompare(`${b.kind}${b.label}${b.style}${b.text}`));
      fs.writeFileSync(file, JSON.stringify(out).replace(/\},\{/g, "},\n{"));
      console.log(`${model} ${j.kind}/${j.label} +${res.rows.length} (${Math.round((Date.now() - t) / 1000)}s)`);
    } else {
      bad++; jobs.unshift(j);
      if (res.daily) { console.log(model, "daily limit reached"); return; }
      if (bad === 1 || bad === 8) console.log(model, "busy:", res.status ?? "empty answer");
      await wait(9000 + bad * 2000);
    }
    await wait(Math.max(0, 12500 - (Date.now() - t)));
  }
}));
const c = {}; out.forEach((o) => (c[o.kind] = (c[o.kind] ?? 0) + 1)); console.log(split, out.length, JSON.stringify(c), jobs.length ? `${jobs.length} sets still missing, run again` : "");
