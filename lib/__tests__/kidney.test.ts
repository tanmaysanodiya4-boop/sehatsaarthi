/** Kidney and dialysis answers, and the monthly dialysis sum. Run: npx tsx lib/__tests__/kidney.test.ts */
import assert from "node:assert/strict";
import { buildHospitalIndex, type HospitalEntry } from "../assistant/entities";
import { answerKidney } from "../assistant/kidneyAnswers";
import { planTask } from "../assistant/taskPlanner";
import type { TaskContext } from "../assistant/types";
import { detectUrgentHelp } from "../assistant/urgentHelp";
import { dialysisMonth } from "../dialysis";

const h = (id: string, name: string, city: string): HospitalEntry => ({ id, name, city, careLevel: 4, specialties: ["Nephrology", "General Medicine"], hasPhone: false });
const index = buildHospitalIndex([h("osm-way-364479903", "Gandhi Medical College and Hamidia Hospital", "Bhopal"), h("s1", "Sehore Hospital", "Sehore"), h("i1", "Choithram Hospital", "Indore")]);
const ask = (text: string, prior?: TaskContext) => planTask({ text, lang: "hinglish", index, prior, hasSymptoms: false, midTriage: false, urgent: false });

// Creatinine numbers: the right one is read, and how soon to go depends on it.
const says = (text: string, re: RegExp, lang: "en" | "hinglish" | "hi" = "hinglish") => assert.match(answerKidney(text, lang)?.reply ?? "(none)", re, text);
says("creatinine 6.2 aaya hai", /6\.2.*bahut zyada.*aaj ya kal/);
says("report me creatinine 2.1 aaya 3 din pehle", /2\.1.*isi hafte/);
says("3 din pehle creatinine 2.1 aaya", /2\.1.*isi hafte/);
says("creatinine 3.4 aaya hai", /bahut zyada.*aaj ya kal/);
says("creatinine 1.1 hai theek hai?", /1\.1.*ke andar/);
says("पापा का क्रिएटिनिन 5.4 है", /5\.4.*बहुत ज़्यादा/, "hi");
says("papa ka creatinine badh gaya hai", /number bataiye/);
assert.equal(answerKidney("mujhe ek naya account create karna hai 5", "hinglish"), null);

// Swelling: only with a kidney clue, never for an injury.
says("Papa ke pair mein sujan hai aur peshab kam aa raha hai", /Aaj hi doctor/);
says("papa ke pairon me sujan hai, sugar ke mareez hain", /Ek-do din/);
says("feet are swollen and foamy urine", /see a doctor today/, "en");
for (const t of ["pair me chot lagi aur sujan hai", "gale me sujan hai", "bukhar hai", "peshab me jalan", "papa dialysis par hain aur bukhar hai", "pair mein dard hai"]) assert.equal(answerKidney(t, "hinglish"), null, t);

// Dialysis questions get dialysis answers.
says("dialysis kya hota hai", /machine kidney ka kaam/);
says("what is dialysis", /machine doing the kidneys' work/, "en");
says("Ayushman card se dialysis free hota hai kya?", /Zila aspatal/);
says("dialysis hafte me kitni baar hota hai", /lagbhag 3 baar/);
says("Papa ki kidney kharab hai, doctor ne dialysis bola hai. Kya karein?", /zila aspatal[\s\S]*Koi dialysis mat chhodiye/);

// The chat remembers the illness, and the city someone travels to is where the treatment is.
const first = ask("Papa ki kidney kharab hai, doctor ne dialysis bola hai. Kya karein?")!;
assert.equal(first.context.problemKey, "dialysis");
const second = ask("Bhopal mein kahan hoga?", first.context)!;
assert.match(second.task!.href, /specialty=Nephrology&treatment=trt-10&city=Bhopal/);
assert.match(second.reply, /Hamidia/);
assert.match(ask("Kitna kharcha aayega?", second.context)!.task!.href, /^\/cost\?view=real&treatment=trt-10&city=Bhopal/);
assert.match(ask("Hamidia me kitna lagega?", second.context)!.task!.href, /treatment=trt-10&hospital=osm-way-364479903/);
assert.match(ask("sehore se bhopal dialysis ke liye jaane ka total kharcha batao")!.task!.href, /city=Bhopal&home=Sehore/);
assert.match(ask("cost of dialysis from Sehore to Bhopal")!.task!.href, /city=Bhopal&home=Sehore/);
assert.match(ask("मेरे पापा की किडनी खराब है, डायलिसिस कराना है भोपाल में")!.task!.href, /treatment=trt-10&city=Bhopal/);
assert.match(ask("kidney ke doctor bhopal mein")!.task!.href, /tab=doctors&specialty=Nephrology/);
assert.equal(ask("Bhopal", second.context)!.lang, "hinglish");
assert.match(ask("abhi doctor se baat karni hai")!.task!.href, /^\/premium#doctor$/);
assert.match(ask("follow up kaise karu")!.links[0].href, /^\/appointments$/);

// No urine cannot wait, except for people already on dialysis.
assert.equal(detectUrgentHelp("subah se peshab bilkul nahi aa raha")?.kind, "no_urine");
assert.equal(detectUrgentHelp("पेशाब बंद हो गया है")?.kind, "no_urine");
for (const t of ["dialysis par hain, peshab nahi aata", "peshab me jalan", "peshab kam aa raha hai", "raat ko baar baar peshab aata hai"]) assert.notEqual(detectUrgentHelp(t)?.kind, "no_urine", t);

// One month of dialysis: every row adds up.
const m = dialysisMonth({ distanceKm: 31.9, indirectCosts: { trips: 3, travel: 766, lodgingAndFood: 300, total: 1066 }, realOutOfPocket: { low: 1939, expected: 2093, high: 2247, p90: 2400 } }, 3);
assert.deepEqual([m.sessions, m.hospital, m.travel, m.food], [12, 1027, 510, 300]);
assert.equal(m.monthTotal, m.monthHospital + m.monthTravel + m.monthFood);
assert.equal(m.monthTotal, 22044);
console.log("Kidney and dialysis tests passed.");
