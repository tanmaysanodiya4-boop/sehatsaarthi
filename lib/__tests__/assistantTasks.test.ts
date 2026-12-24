/** Saarthi must do the task: right hospital, right treatment, right page, and never invent one. */
import assert from "node:assert/strict";
import { buildHospitalIndex, type HospitalEntry } from "../assistant/entities";
import { intentModelSamples, intentProbabilities } from "../assistant/intentClassifier";
import { sanitizeTaskContext } from "../assistant/taskContext";
import { planTask } from "../assistant/taskPlanner";
import type { TaskContext } from "../assistant/types";

const h = (id: string, name: string, city: string, careLevel: number, specialties: string[]): HospitalEntry => ({ id, name, city, careLevel, specialties, hasPhone: false });
const real = [
  h("aiims", "All India Institute of Medical Sciences (AIIMS), Bhopal", "Bhopal", 5, ["General Medicine", "Cardiology", "Orthopedics", "Ophthalmology"]),
  h("hamidia", "Gandhi Medical College and Hamidia Hospital", "Bhopal", 5, ["General Medicine", "Orthopedics"]),
  h("choithram", "Choithram Hospital and Research Centre", "Indore", 4, ["General Medicine", "Nephrology"]),
  h("bansal-b", "Bansal Hospital", "Bhopal", 4, ["Cardiology", "General Medicine"]),
  h("bansal-i", "Bansal Hospital", "Indore", 2, ["General Medicine"]),
];
// Filler so "not in my list" is allowed, as with the full list.
const index = buildHospitalIndex([...real, ...Array.from({ length: 1100 }, (_, i) => h(`f${i}`, `Qwz${i} Clinic`, "Guna", 1, ["General Medicine"]))]);

function ask(text: string, prior?: TaskContext, extra: Partial<Parameters<typeof planTask>[0]> = {}) {
  return planTask({ text, lang: "hinglish", index, prior, hasSymptoms: false, midTriage: false, urgent: false, ...extra });
}

let n = 0;
const href = (text: string, want: RegExp, prior?: TaskContext) => {
  const got = ask(text, prior)?.task?.href ?? "(none)";
  assert.match(got, want, `${text} -> ${got}`);
  n++;
};

// The user's own example, with spelling mistakes
href("mujhay dibaties hai meko hamidia hospital pe iska ilaaj krana hai", /hospital=hamidia&treatment=trt-122/);
href("mujhe diabetes hai aur AIIMS Bhopal me ilaaj karana hai", /hospital=aiims&treatment=trt-122/);
href("मुझे एम्स भोपाल में मोतियाबिंद का ऑपरेशन कराना है", /hospital=aiims&treatment=trt-08/);
href("I want knee replacement at Choithram hospital", /hospital=choithram&treatment=trt-07/);
href("choithram hospital kholo", /find-care\?hospital=choithram/);
href("bansal hospital bhopal me angioplasty ka kharcha", /^\/cost\?view=real&treatment=trt-09&hospital=bansal-b/);
href("compare AIIMS Bhopal and Hamidia hospital", /^\/compare\?ids=aiims,hamidia/);
href("piles ka operation kitne ka hota hai", /^\/cost\?view=real&treatment=trt-29/);
href("indore me kidney stone ka hospital dikhao", /find-care.*Urology.*city=Indore|find-care.*specialty=.*city=Indore/);
href("scan my bill", /scan\?mode=bill/);
href("emergency page kholo", /^\/emergency$/);

// A trusted partner is named only as a partner, only for the right city and department, and never when urgent
const partners = [{ facility_id: "choithram", is_demo: true }];
const offer = (text: string, extra = {}) => ask(text, undefined, { partners, ...extra });
const asked = "indore me dialysis ke liye hospital dikhao";
assert.match(offer(asked)?.reply ?? "", /Choithram.*partner hospital hai \(demo\)/);
assert.match(offer(asked)?.links[0]?.href ?? "", /hospital=choithram/);
assert.doesNotMatch(offer(asked, { urgent: true })?.reply ?? "", /partner/i, "urgent: no partner is pushed");
assert.doesNotMatch(offer("bhopal me dialysis ke liye hospital dikhao")?.reply ?? "", /partner/i, "other city");
assert.doesNotMatch(offer("indore me knee replacement ke liye hospital dikhao")?.reply ?? "", /partner/i, "no such department there");
assert.doesNotMatch(offer("indore me sarkari hospital dikhao dialysis ke liye")?.reply ?? "", /partner/i, "asked for government");
assert.doesNotMatch(ask(asked)?.reply ?? "", /partner/i, "no partners known");

// Same name in two cities: ask, then finish the task with what was already said
const which = ask("mujhe dialysis bansal hospital me karwana hai");
assert.equal(which?.task, undefined);
assert.deepEqual(which?.suggestions, ["Bansal Hospital, Bhopal", "Bansal Hospital, Indore"]);
href("Bansal Hospital, Indore", /hospital=bansal-i&treatment=trt-10/, which?.context);

href("Indore wala", /hospital=bansal-i&treatment=trt-10/, which?.context);
href("pehla wala", /hospital=bansal-b&treatment=trt-10/, which?.context);

// Follow-up: "how much there?"
const opened = ask("mujhe diabetes hai, AIIMS Bhopal me ilaaj karana hai");
href("kharcha kitna hoga", /^\/cost\?view=real&treatment=trt-122&hospital=aiims/, opened?.context);

// Unknown hospital: say so, open nothing
const missing = ask("mujhe xyz hospital me diabetes ka ilaaj karana hai");
assert.equal(missing?.task, undefined);
assert.match(missing?.reply ?? "", /nahi mila/);

// Health answers
assert.match(ask("sugar 250 hai kya karu")?.reply ?? "", /108/);
assert.match(ask("bp 190/125 hai")?.reply ?? "", /108/);
assert.match(ask("sugar 55 hai")?.reply ?? "", /meetha/);
assert.match(ask("bp kitna hona chahiye normal")?.reply ?? "", /120\/80/);
assert.match(ask("ayushman card kaise banega")?.reply ?? "", /14555/);
assert.doesNotMatch(ask("dengue me kya karna chahiye")?.reply ?? "", /cooler/);
assert.match(ask("diabetes me kya khana chahiye")?.reply ?? "", /thaali/);

// Words that only look like a match
assert.notEqual(ask("appointment cancel karna hai")?.context.problemKey, "cancer");
assert.equal(ask("hello"), null);
assert.equal(ask("mere papa ko 3 din se bukhar hai", undefined, { hasSymptoms: true }), null);

// The browser cannot smuggle text into the state
assert.deepEqual(sanitizeTaskContext({ hospitalId: "<script>", city: "x".repeat(99), wantsCost: "yes" }), {
  problemKey: undefined, treatmentId: undefined, hospitalId: undefined, city: undefined, awaiting: undefined, options: undefined, wantsCost: undefined,
});

// The TypeScript model gives the same answer as the trained Python model
for (const s of intentModelSamples) {
  intentProbabilities(s.text).forEach((p, i) => assert.ok(Math.abs(p - s.probs[i]) < 0.01));
}
console.log(`assistantTasks: ${n} tasks and all answers OK`);
