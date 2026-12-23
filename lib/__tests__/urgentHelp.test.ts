/** First-aid safety net and straight answers about the app. Run: npx tsx lib/__tests__/urgentHelp.test.ts */
import assert from "node:assert/strict";
import { ABOUT_ANSWERS, findAboutAnswer } from "../assistant/aboutAnswers";
import { detectUrgentHelp } from "../assistant/urgentHelp";
import { analyzeConversation } from "../symptomEngine";

const cases: Record<string, string[]> = {
  snakebite: ["saanp ne kaat liya", "snake bit my father", "meri maa ko saap... saanp ne kata hai kaat liya", "bichhu ne kaat liya", "मेरे भाई को सांप ने काट लिया", "snakebite kya karu", "khana nahi khaya aur saanp ne kaat liya", "2 saal pehle operation hua tha aur aaj saanp ne kaat liya", "I was bitten by a snake"],
  overdose: ["I took 10 paracetamol tablets", "maine 15 paracetamol kha li", "मैंने ज्यादा गोलियां खा लीं", "overdose ho gaya", "she swallowed a whole strip of pills", "maine pura nahi par bahut saari goli kha li", "I took too many sleeping pills", "maine 12 goliyan kha li hain"],
  poison: ["bachhe ne galti se phenyl pi liya", "my child swallowed rat poison", "usne kerosene pi liya", "beti ne button battery nigal li", "बच्चे ने फिनाइल पी लिया", "my son swallowed my tablets by mistake", "papa ne keetnashak pi liya"],
  pregnancy_bleeding: ["pregnant hu bleeding ho rahi hai", "I am 5 months pregnant and bleeding", "प्रेग्नेंट हूं और ब्लीडिंग हो रही है"],
  electric_shock: ["bhai ko current lag gaya", "he got an electric shock", "करंट लग गया"],
  choking: ["my baby is choking", "gale me seb atak gaya"],
  animal_bite: ["dog bite kiya hai", "kutte ne kaat liya", "monkey scratched my hand", "मुझे कुत्ते ने काट लिया"],
  burn: ["burn ho gaya haath jal gaya", "garam paani gir gaya haath par", "I burned my hand", "गर्म तेल गिर गया"],
  extra_dose: ["I accidentally took a double dose of my BP tablet", "maine sugar ki dawai do baar le li", "galat dawai kha li"],
};
for (const [kind, list] of Object.entries(cases)) {
  for (const text of list) assert.equal(detectUrgentHelp(text)?.kind, kind, `${text} should be ${kind}`);
}

// Everyday messages must not raise a false alarm.
for (const text of [
  "how much paracetamol can I take", "fever ke liye kaunsi dawai lu", "main 5 saal se BP ki dawai le raha hu", "maine dawai le li phir bhi bukhar hai",
  "doctor ne 10 din ki dawai di hai", "maine 500 mg paracetamol le li", "mujhe acidity ho gayi khana khaya tha", "I had acid reflux after I ate",
  "pet me jalan ho rahi hai", "peshab me jalan", "saanp se kaise bache", "mujhe kutte se darr lagta hai", "pregnancy me kya khana chahiye", "pregnant hu blood test karana hai",
  "bachpan me kutte ne kaata tha 10 saal pehle", "kutte ne kaata nahi", "ghutne ke operation ka kharcha", "5 hospital dikhao", "khana kha liya", "I ate 6 rotis", "delivery ka kharcha kitna hai",
  "current bed status kya hai", "bukhar 3 din se hai", "chehre par daane", "pimples ki dawai kha li", "meri beti ko bukhar hai dawai di thi",
]) assert.equal(detectUrgentHelp(text), null, `false alarm: ${text}`);

// The whole engine agrees, and an overdose is not forgotten when the next message says "I feel fine".
assert.equal(analyzeConversation([], "saanp ne kaat liya", "en").urgency, "emergency");
assert.equal(analyzeConversation([], "kutte ne kaat liya", "en").urgency, "urgent");
assert.equal(analyzeConversation(["maine 15 paracetamol kha li"], "main theek hu", "en").urgency, "emergency");
const snake = analyzeConversation([], "saanp ne kaat liya", "en");
assert.match(snake.urgentHelp?.reply[snake.urgentHelpLang ?? "en"] ?? "", /108/);

const about: Record<string, string> = {
  "are you a doctor": "about_doctor", "can you replace a doctor": "about_doctor", "kya tum doctor ho": "about_doctor", "is your data real": "about_data", "tumhara data asli hai kya": "about_data",
  "how is this different from practo": "about_different", "which AI model do you use": "about_model", "kya mera data hospital ko bechte ho": "about_sell", "how do you make money": "about_money",
  "paise kaise kamate ho": "about_money", "are you accurate": "about_accuracy", "can I trust you": "about_accuracy", "what if you are wrong": "about_accuracy", "can hospitals pay to rank higher": "about_money", "how do you calculate the cost": "about_cost", "kharcha kaise nikalte ho": "about_cost", "what are your limitations": "about_missing",
};
for (const [text, id] of Object.entries(about)) assert.equal(findAboutAnswer(text)?.id, id, text);
for (const text of ["AIIMS kholo", "knee replacement cost", "bukhar hai", "best hospital in bhopal", "doctor se baat karni hai", "paise nahi hai ilaaj ke liye"]) assert.equal(findAboutAnswer(text), undefined, text);
for (const a of ABOUT_ANSWERS) for (const t of Object.values(a.answer)) assert.ok(t.length > 60 && !/undefined|NaN/.test(t), a.id);
console.log("[PASS] First-aid safety net, false-alarm checks and answers about the app.");
