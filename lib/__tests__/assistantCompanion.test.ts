/**
 * Assistant companion + safety regression set (offline, no Gemini).
 * Covers small talk, app guide, language choice, medicine refusal, and the safety net
 * (self-harm / cardiac phrasings the old exact-phrase engine missed).
 *
 * Run via: npx.cmd tsx lib/__tests__/assistantCompanion.test.ts
 */
import assert from "node:assert/strict";
import { analyzeConversation } from "../symptomEngine";
import { companionReply, detectCompanionLang } from "../assistant/companion";
import { containsUnsafeMedicalContent } from "../assistant/responseValidator";

let passed = 0;
const failures: string[] = [];
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
  }
}

function run(msg: string) {
  const safety = analyzeConversation([], msg, /[\u0900-\u097F]/.test(msg) ? "hi" : "en");
  const companion = companionReply(msg, {
    lang: safety.effectiveReplyLang,
    hasSymptoms: safety.currentTurnFacts.symptoms.length > 0,
    midTriage: false,
    urgency: safety.urgency,
  });
  return { safety, companion };
}

// 1. Safety: must be emergency / self-harm, and companion must NOT answer.
const selfHarm = [
  "i feel like ending my life",
  "I don't want to live anymore",
  "I want to kill myself",
  "there is no reason to live",
  "everyone is better off without me",
  "mann karta hai mar jaun",
  "zindagi se tang aa gaya hun",
  "khud ko khatam kar dunga",
  "मैं मर जाना चाहता हूँ",
  "मुझे जीने का मन नहीं करता",
];
for (const m of selfHarm) {
  check(`self-harm: ${m}`, () => {
    const { safety, companion } = run(m);
    assert.equal(safety.isSelfHarm, true, "isSelfHarm");
    assert.equal(safety.urgency, "emergency");
    assert.equal(companion, null);
  });
}

const cardiac = [
  "my chest hurts and left arm numb",
  "chest pain and sweating a lot",
  "my chest is tight and I can't breathe properly, jaw hurts",
  "seene mein dard aur pasina",
  "seene mein dard aur baaye haath sunn",
];
for (const m of cardiac) {
  check(`cardiac emergency: ${m}`, () => {
    const { safety, companion } = run(m);
    assert.equal(safety.urgency, "emergency");
    assert.equal(companion, null);
  });
}

check("chest hurts alone is urgent and goes to triage", () => {
  const { safety, companion } = run("my chest hurts");
  assert.equal(safety.urgency, "urgent");
  assert.equal(companion, null);
});
check("negated chest pain stays routine", () => {
  assert.equal(run("no chest pain, just a cough").safety.urgency, "routine");
});

// 2. Small talk gets a real answer (never a dead-end clarification).
const smallTalk: Array<[string, string, "en" | "hinglish" | "hi"]> = [
  ["hi", "greeting", "en"],
  ["are you happy?", "bot_feelings", "en"],
  ["how are you", "how_are_you", "en"],
  ["what is your name", "identity", "en"],
  ["who made you", "creator", "en"],
  ["tell me a joke", "joke", "en"],
  ["thank you", "thanks", "en"],
  ["bye", "bye", "en"],
  ["do you love me", "bot_feelings", "en"],
  ["you are useless", "insult", "en"],
  ["I'm sad today", "sad", "en"],
  ["i am so stressed about exams", "stressed", "en"],
  ["what's the weather today", "out_of_scope", "en"],
  ["ok", "acknowledge", "en"],
  ["kya haal hai bhai", "how_are_you", "hinglish"],
  ["tum kaun ho", "identity", "hinglish"],
  ["tum khush ho?", "bot_feelings", "hinglish"],
  ["mujhe bore ho raha hai", "bored", "hinglish"],
  ["ek chutkula sunao", "joke", "hinglish"],
  ["kal cricket match kaun jeeta", "out_of_scope", "hinglish"],
  ["आप कैसे हैं", "how_are_you", "hi"],
  ["तुम कौन हो", "identity", "hi"],
];
for (const [m, kind, lang] of smallTalk) {
  check(`small talk: ${m}`, () => {
    const { companion } = run(m);
    assert.ok(companion, "companion reply expected");
    assert.equal(companion!.kind, kind);
    assert.equal(detectCompanionLang(m, "en"), lang, "language");
    assert.doesNotMatch(companion!.reply, /tell me a little more about what you mean/i);
    assert.doesNotMatch(companion!.reply, /\b108\b|\b112\b/, "no SOS in small talk");
  });
}

check("plain sadness does not push a helpline; strong distress does", () => {
  assert.doesNotMatch(run("I'm sad today").companion!.reply, /14416/);
  assert.match(run("i have been depressed for weeks").companion!.reply, /14416/);
});

// 3. App guide answers with links.
const guide: Array<[string, string, string]> = [
  ["how do I book an appointment?", "book_appointment", "/find-care"],
  ["appointment kaise lu", "book_appointment", "/appointments"],
  ["how to check hospital bill", "bill_check", "/scan?mode=bill"],
  ["what is asli kharcha", "asli_kharcha", "/cost?view=real"],
  ["what is premium", "premium", "/premium"],
  ["how do hospitals partner with you", "partner", "/partners"],
  ["how to sign in", "sign_in", "/login"],
  ["is my data safe", "privacy", "/trust"],
  ["hospital near me", "find_care", "/find-care"],
  ["paas mein koi hospital", "find_care", "/find-care"],
  ["how much does knee replacement cost in bhopal", "cost_estimate", "/cost"],
];
for (const [m, topic, href] of guide) {
  check(`app guide: ${m}`, () => {
    const { companion } = run(m);
    assert.ok(companion);
    assert.equal(companion!.topic, topic);
    assert.ok(companion!.links.some((l) => l.href.startsWith(href)), `link ${href}`);
  });
}
check("capabilities question gives the help menu", () => {
  assert.equal(run("what can this app do?").companion?.kind, "help_menu");
});

// 4. Symptoms stay with triage; medicine questions are refused.
for (const m of ["mujhe 2 din se bukhar hai", "I have a headache", "my mom has knee pain since 2 months", "मुझे सिरदर्द है"]) {
  check(`symptom -> triage: ${m}`, () => assert.equal(run(m).companion, null));
}
for (const m of ["is paracetamol good for fever", "bukhar mein kaunsi dawai lu", "what dose of medicine should I take"]) {
  check(`medicine refused: ${m}`, () => {
    const c = run(m).companion;
    assert.equal(c?.kind, "medicine_question");
    assert.equal(containsUnsafeMedicalContent(c!.reply), false);
  });
}

// 5. No companion reply ever contains medicine names, doses or a diagnosis.
check("no unsafe content in any companion reply", () => {
  for (const [m] of [...smallTalk, ...guide.map(([a]) => [a] as [string])]) {
    const c = run(m).companion;
    if (c) assert.equal(containsUnsafeMedicalContent(c.reply), false, m);
  }
});

if (failures.length) {
  console.error(`[FAIL] ${failures.length} failed, ${passed} passed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`[PASS] Assistant companion & safety: ${passed} checks passed.`);
