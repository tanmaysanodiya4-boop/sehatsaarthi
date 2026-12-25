/**
 * Turns a message into something Saarthi can do in the app: open a hospital, a treatment's cost,
 * a comparison or a page, or answer a common health question from the Health Book.
 *
 * Runs only after the emergency check. Every link is built from ids that exist in our own data,
 * so no AI model can invent a hospital or a page.
 */
import { detectCompanionLang } from "./companion";
import {
  CARE_PROBLEMS,
  findCities,
  findHospitals,
  findProblem,
  maskEntities,
  words,
  type CareProblem,
  type HospitalEntry,
  type HospitalIndex,
} from "./entities";
import { REAL_DOCTORS, REAL_DOCTOR_HOSPITALS } from "../realDoctors";
import { answerKidney } from "./kidneyAnswers";
import { answerFromHealthBook, answerNormalRange, answerReading, answerScheme, problemName, type HealthAnswer } from "./healthAnswers";
import { searchableSpecialty } from "../data";
import { guessIntent, type UserIntent } from "./intentClassifier";
import type { AssistantLang, AssistantTask, TaskContext } from "./types";

type Links = HealthAnswer["links"];

export interface TaskPlan {
  reply: string;
  lang: AssistantLang;
  task?: AssistantTask;
  links: Links;
  suggestions: string[];
  specialty?: string;
  treatmentId?: string;
  context: TaskContext;
  guess: { intent: UserIntent; confidence: number };
}

export interface TaskInput {
  text: string;
  lang: AssistantLang;
  index: HospitalIndex | null;
  prior?: TaskContext;
  hasSymptoms: boolean;
  midTriage: boolean;
  urgent: boolean;
  /** Specialty the symptom engine suggests, used when no problem is named. */
  symptomSpecialty?: string;
  /** Trusted partner hospitals. Mentioned as partners, and never when the case is urgent. */
  partners?: Array<{ facility_id: string; is_demo: boolean }>;
}

const COST_RE = /\b(cost|price|kharch\w*|rate|fees?|charges?|kitne\s+(?:ka|ki|me|mein|paise|rupay\w*|lag\w*)|kitna\s+(?:lag\w*|paisa|kharch\w*|hoga|bill)|kitni\s+fees?|paisa\s+lagega|estimate|how\s+much|bill)\b|खर्च|कीमत|कितने (?:का|की|में|पैसे)|कितना (?:लगेगा|पैसा|होगा)|फीस|रेट/i;
const COMPARE_RE = /\b(compare|comparison|tulna|vs|versus|better|behtar|which\s+(?:is|one)|konsa|kaunsa|kaun\s*sa|kon\s*sa|dono|sasta|farak)\b|तुलना|बेहतर|कौन ?सा|सस्ता/i;
const FIND_RE = /\b(near|nearby|nearest|paas|pass|nazdeek|nazdik|dikh(?:ao|a\s+do|ado|au|ana|ani|aiye|aye|aun|aana)|find|search|dh(?:u|oo)ndh?(?:o\w*|na|iye|ta|\s+do)|suggest\w*|recommend\w*|best|achh?a|achh?e|chahiye|chahie|kahan|kaha|where|doctor|daktar|specialist|hospital|aspatal|clinic)\b|डॉक्टर|अस्पताल|हॉस्पिटल|पास|कहां|कहाँ|दिखाओ|दिखाना|चाहिए/i;
const OPEN_RE = /\b(open|khol\w*|dikha\w*|show|jana|jaana|chalo|le\s*chalo|page|scan|upload|check|dekh\w*|karo|karna|karni)\b|खोल|दिखा|जाना|स्कैन|देख/i;
const HOW_RE = /\b(how|kaise|kese|kya\s+(?:hai|hota)|what\s+is|matlab|kyu|kyun|why|can\s+(?:you|i)|sakte|sakta)\b|कैसे|क्या है|क्यों/i;
const CHEAP_RE = /\b(sast[aie]|cheap\w*|kam\s+(?:paise|kharch\w*|daam)|affordable|low\s+cost)\b|सस्त|कम (?:खर्च|पैसे)/i;
const MONEY_RE = /\b(?:paise|paisa|money)\b.{0,16}\b(?:nahi|nahin|nhi|ni|nai|kam)\b|\b(?:garib|gareeb|can'?t\s+afford|no\s+money)\b|पैसे नहीं|पैसा नहीं|गरीब/i;
const SCHEME_RE = /\b(a?yush?man|aayushman|pm-?\s?jay|pmjay|golden\s+card|sarkari\s+yojana|yojana|yojna)\b|आयुष्मान|योजना/i;
/** "I want it done", said about a named treatment. */
const WANT_RE = /\b(kar(?:a|w|v)a?na|kar(?:a|w|v)a?ni|kar(?:a|w|v)a?n[ae]\s+hai|get\s+(?:it\s+)?done|needs?)\b|कराना|करवाना|करानी|करवानी/i;
const WHERE_RE = /\b(kahan|kaha|kidhar|where|konsa|kaunsa|kaun\s*sa|which|nearest|nazdeek|paas)\b|कहां|कहाँ|कौन ?सा|पास/i;
const TALK_RE = /\b(?:doctor|daktar|dr)\b.{0,14}\b(?:se\s+)?(?:abhi\s+|turant\s+|online\s+)?(?:baat|call)\b|\b(?:talk|speak)\s+(?:to|with)\s+(?:a\s+|the\s+)?doctor\b|डॉक्टर से.{0,10}(?:बात|कॉल)/i;
const FOLLOWUP_RE = /\b(follow\s*-?\s*up|re-?\s?appointment|dobara.{0,12}(?:doctor|appointment)|doctor.{0,14}(?:dobara|phir\s+se).{0,14}dikh\w*|show\s+(?:the\s+)?doctor\s+again)\b|फ़?ॉलो.?अप|डॉक्टर.{0,14}दोबारा.{0,14}दिखा/i;
const GOVT_RE = /\b(sarkari|govt|government)\b|सरकारी/i;

const PAGES: Array<{ re: RegExp; href: string; en: string; hi: string }> = [
  { re: /\bbill\b|बिल/i, href: "/scan?mode=bill", en: "Bill check", hi: "बिल जांच" },
  { re: /\b(lab\s+)?reports?\b|रिपोर्ट/i, href: "/scan?mode=report", en: "Report reader", hi: "रिपोर्ट रीडर" },
  { re: /\b(emergency|sos)\b|इमरजेंसी|आपात/i, href: "/emergency", en: "Emergency", hi: "इमरजेंसी" },
  { re: /\bpremium\b|प्रीमियम/i, href: "/premium", en: "Premium", hi: "प्रीमियम" },
  { re: /\b(my|mera|mere|meri)\s+(appointments?|bookings?)\b|\bappointments?\s+page\b|मेर[ेाी] अपॉइंटमेंट/i, href: "/appointments", en: "My appointments", hi: "मेरे अपॉइंटमेंट" },
  { re: /\b(health\s*book|health\s+library|kosh)\b|हेल्थ बुक/i, href: "/health", en: "Health Book", hi: "हेल्थ बुक" },
  { re: /\b(city\s+)?insights?\b|इनसाइट/i, href: "/insights", en: "City Insights", hi: "शहर की जानकारी" },
  { re: /\b(asli\s+kharcha?|real\s+cost)\b|असली खर्च/i, href: "/cost?view=real", en: "Asli Kharcha", hi: "असली खर्च" },
  { re: /\bcompare\b|तुलना/i, href: "/compare", en: "Compare", hi: "तुलना" },
  { re: /\b(cost|kharcha)\s*(page|calculator|estimat\w*)?\b|खर्च/i, href: "/cost", en: "Cost", hi: "खर्च" },
  { re: /\b(tools?|bmi)\b|टूल/i, href: "/tools", en: "Health tools", hi: "स्वास्थ्य टूल" },
  { re: /\bmap\b|नक्शा|मैप/i, href: "/find-care?tab=map", en: "Hospital map", hi: "अस्पताल मैप" },
  { re: /\b(trust|privacy)\b|प्राइवेसी/i, href: "/trust", en: "Trust and privacy", hi: "भरोसा और गोपनीयता" },
  { re: /\b(find\s*care|hospitals?|doctors?|aspatal)\b|अस्पताल|डॉक्टर/i, href: "/find-care", en: "Find care", hi: "अस्पताल खोजें" },
];

const enc = encodeURIComponent;

function query(path: string, params: Record<string, string | undefined>): string {
  const q = Object.entries(params).filter(([, v]) => v).map(([k, v]) => `${k}=${enc(v as string)}`).join("&");
  return q ? `${path}?${q}` : path;
}

function shortName(h: HospitalEntry): string {
  if (/all india institute/i.test(h.name)) return `AIIMS ${h.city}`;
  if (/hamidia/i.test(h.name)) return "Hamidia Hospital";
  // Names in the map data are sometimes all small or all capital letters.
  const n = h.name.replace(/\s+/g, " ").trim();
  return n === n.toLowerCase() || n === n.toUpperCase() ? n.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : n;
}

/** Hinglish and Hindi replies can start with a disease name in small letters. */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const withCity = (h: HospitalEntry) => (shortName(h).toLowerCase().includes(h.city.toLowerCase()) ? shortName(h) : `${shortName(h)}, ${h.city}`);

function hospitalTask(h: HospitalEntry, treatmentId?: string): AssistantTask {
  return {
    kind: "open_hospital", titleEn: `Open ${withCity(h)}`, titleHi: `${withCity(h)} खोलें`, autoOpen: true,
    href: query("/find-care", { hospital: h.id, treatment: treatmentId }),
  };
}

const costLink = (treatmentId: string, h?: HospitalEntry, city?: string, home?: string) =>
  query("/cost", { view: "real", treatment: treatmentId, hospital: h?.id, city: h ? undefined : city, home });

/** "Sehore se Bhopal", "from Sehore to Bhopal": the second city is where the treatment is. */
function journey(tokens: string[], cities: ReturnType<typeof findCities>): { home?: string; to?: string } {
  if (cities.length < 2) return {};
  const from = cities.find((c) => /^(se|से)$/.test(tokens[Math.max(...c.used) + 1] ?? "") || tokens[Math.min(...c.used) - 1] === "from");
  return from ? { home: from.name, to: cities.find((c) => c !== from)?.name } : {};
}

/** Real doctors named on the hospital's own website, for a department in Bhopal. */
function realDepartment(specialty: string | undefined, city: string | undefined) {
  if (!specialty || city !== "Bhopal") return undefined;
  const doctor = REAL_DOCTORS.find((d) => d.specialty === specialty);
  return doctor && REAL_DOCTOR_HOSPITALS.find((h) => h.key === doctor.hospital);
}

/** Simple sums, because people do test a chatbot with "2+2". */
function sum(text: string): string | null {
  const m = text.match(/^\D{0,20}?(-?\d{1,6}(?:\.\d+)?)\s*(\+|-|\*|x|×|\/|÷|plus|minus|into)\s*(\d{1,6}(?:\.\d+)?)(?![\d/])/i);
  if (!m || /\b(bp|pressure|sugar|din|day|saal|year)\b|बीपी|शुगर/i.test(text)) return null;
  const [a, b, op] = [Number(m[1]), Number(m[3]), m[2].toLowerCase()];
  const r = op === "+" || op === "plus" ? a + b : op === "-" || op === "minus" ? a - b : op === "/" || op === "÷" ? (b ? a / b : NaN) : a * b;
  return Number.isFinite(r) ? `${m[1]} ${m[2]} ${m[3]} = ${Math.round(r * 1000) / 1000}` : null;
}

export function planTask(input: TaskInput): TaskPlan | null {
  const { text, index, prior } = input;
  // A bare "Bhopal" says nothing about language, so the chat stays in the one it was in.
  const bare = words(text);
  const lang = bare.length <= 2 && findCities(bare).length > 0 && !/[\u0900-\u097F]/.test(text) ? input.lang : detectCompanionLang(text, input.lang);
  const say = (en: string, hinglish: string, hi: string) => ({ en, hinglish, hi })[lang];
  const guess = guessIntent(maskEntities(text, index));
  const sure = guess.confidence >= 0.5;

  const named = findProblem(text);
  const tokens = words(text);
  const places = findCities(tokens);
  const trip = journey(tokens, places);
  const cities = trip.to ? [trip.to, ...places.map((c) => c.name).filter((c) => c !== trip.to)] : places.map((c) => c.name);
  const city = cities[0] ?? prior?.city;
  const mentions = index ? findHospitals(text, index, { problemWords: named?.used, nearCity: prior?.city }) : [];
  const found = mentions.filter((m) => m.matches.length > 0);
  const priorProblem = prior?.problemKey ? CARE_PROBLEMS.find((p) => p.key === prior.problemKey) : undefined;
  const priorHospital = prior?.hospitalId ? index?.list.find((h) => h.id === prior.hospitalId) : undefined;
  const wantsCost = COST_RE.test(text) || (guess.intent === "cost" && guess.confidence >= 0.7);

  // "Bhopal mein kahan hoga?" right after talking about dialysis is still about dialysis.
  const asksWhere = !named && !input.hasSymptoms && tokens.length <= 7 && (cities.length > 0 || WHERE_RE.test(text));
  // A new problem in this message always beats the remembered one.
  const problem: CareProblem | undefined = named?.problem ?? (prior?.awaiting || wantsCost || asksWhere || found.length > 0 ? priorProblem : undefined);
  const treatmentId = named?.treatmentId ?? (problem ? prior?.treatmentId : undefined);
  // "ghutna badalne ka operation" + "ka kharcha" needs "ke operation" in Hindi grammar.
  const pName = problem ? problemName(problem, lang).replace(/\bka (operation|ilaaj|infection|tika)/, "ke $1").replace(/का (ऑपरेशन|इलाज)/, "के $1").replace(/^(piles .*|baal) jhadna$/, "$1 jhadne").replace(/झड़ना$/, "झड़ने") : "";

  const make = (p: Partial<TaskPlan> & { reply: string }, ctx: Partial<TaskContext> = {}): TaskPlan => ({
    lang, links: [], suggestions: [], guess,
    specialty: problem?.specialty, treatmentId,
    context: { problemKey: problem?.key ?? prior?.problemKey, treatmentId: treatmentId ?? prior?.treatmentId, city, hospitalId: prior?.hospitalId, ...ctx },
    ...p,
    reply: cap(p.reply),
  });
  const fromAnswer = (a: HealthAnswer | null) => (a ? make({ reply: a.reply, links: a.links }) : null);

  /* ---- Numbers the user typed ---- */
  const reading = answerReading(text, lang);
  if (reading) return fromAnswer(reading);
  const total = sum(text);
  if (total && !problem && found.length === 0) {
    return make({ reply: say(`${total}. Numbers I can do! Health questions are what I do best, so ask me anything there.`, `${total}. Hisaab bhi aata hai! Waise main sehat ke sawaalon mein sabse zyada kaam aata hoon, poochhiye.`, `${total}। हिसाब भी आता है! वैसे मैं सेहत के सवालों में सबसे ज़्यादा काम आता हूं, पूछिए।`) });
  }

  /* ---- Kidney trouble and dialysis ---- */
  const kidney = found.length === 0 ? answerKidney(text, lang, { priorKey: prior?.problemKey, city }) : null;
  if (kidney) {
    const about = CARE_PROBLEMS.find((p) => p.key === kidney.key);
    return make({ reply: kidney.reply, links: kidney.links, specialty: "Nephrology", treatmentId: about?.treatmentId }, { problemKey: kidney.key, treatmentId: about?.treatmentId, awaiting: undefined });
  }

  /* ---- Showing the doctor again, or talking to one now ---- */
  if (FOLLOWUP_RE.test(text) && !wantsCost && found.length === 0) {
    return make({
      reply: say(
        "Your doctor decides the day. In the app: open My appointments, tap “Ask for a follow-up” on a finished visit, and add your old and new report. The doctor sees what changed. With Premium, a follow-up within 21 days costs 39% of the first fee or less, at partner hospitals that offer it.",
        "Kis din dikhana hai, ye doctor batate hain. App mein: Mere appointments kholiye, purani visit par “Ask for a follow-up” dabaiye, aur purani aur nayi report daaliye. Doctor ko dikh jaata hai ki kya badla. Premium mein 21 din ke andar follow-up ki fees pehli fees ka 39% ya usse kam hoti hai, un partner hospital mein jo ye dete hain.",
        "किस दिन दिखाना है, यह डॉक्टर बताते हैं। ऐप में: मेरे अपॉइंटमेंट खोलिए, पुरानी विज़िट पर “फ़ॉलो-अप माँगें” दबाइए, और पुरानी और नई रिपोर्ट डालिए। डॉक्टर को दिख जाता है कि क्या बदला। Premium में 21 दिन के अंदर फ़ॉलो-अप की फ़ीस पहली फ़ीस का 39% या उससे कम होती है, उन पार्टनर अस्पतालों में जो यह देते हैं।"
      ),
      links: [{ href: "/appointments", labelEn: "My appointments", labelHi: "मेरे अपॉइंटमेंट" }, { href: "/premium", labelEn: "See Premium", labelHi: "Premium देखें" }],
    });
  }
  if (TALK_RE.test(text) && !named && !input.hasSymptoms && !input.midTriage && found.length === 0 && tokens.length <= 9) {
    return make({
      reply: say(
        "Opening the online doctor page. With Premium a partner doctor calls you, up to 20 minutes. In this prototype the call is a demo. If it is an emergency, call 108 now.",
        "Online doctor wala page khol raha hoon. Premium mein partner hospital ke doctor aapko call karte hain, 20 minute tak. Abhi ye call demo hai. Emergency ho to seedha 108 par call kijiye.",
        "ऑनलाइन डॉक्टर वाला पेज खोल रहा हूं। Premium में पार्टनर अस्पताल के डॉक्टर आपको कॉल करते हैं, 20 मिनट तक। अभी यह कॉल डेमो है। इमरजेंसी हो तो सीधे 108 पर कॉल कीजिए।"
      ),
      task: { kind: "open_page", titleEn: "Talk to a doctor online", titleHi: "डॉक्टर से ऑनलाइन बात", autoOpen: true, href: "/premium#doctor" },
      links: [{ href: "/emergency", labelEn: "Emergency help", labelHi: "आपातकालीन मदद" }],
    });
  }

  /* ---- Two or more hospitals: compare them ---- */
  if (found.length >= 2 && (COMPARE_RE.test(text) || guess.intent === "compare" || /\b(aur|and|ya|or)\b|और|या/i.test(text))) {
    const picked = found.map((m) => m.matches[0]).filter((h, i, all) => all.findIndex((x) => x.id === h.id) === i).slice(0, 4);
    if (picked.length >= 2) {
      const list = picked.map(withCity).join(say(" and ", " aur ", " और "));
      return make({
        reply: say(
          `Opening ${list} side by side${problem ? ` for ${pName}` : ""}. You can compare cost, distance and quality there.`,
          `${list} ko saath-saath khol raha hoon${problem ? `, ${pName} ke liye` : ""}. Wahan kharcha, doori aur quality compare kar sakte hain.`,
          `${list} को साथ-साथ खोल रहा हूं${problem ? `, ${pName} के लिए` : ""}। वहां खर्च, दूरी और गुणवत्ता की तुलना कर सकते हैं।`
        ),
        task: { kind: "compare", titleEn: "Open comparison", titleHi: "तुलना खोलें", autoOpen: true, href: query("/compare", { treatment: treatmentId }) + `${treatmentId ? "&" : "?"}ids=${picked.map((h) => enc(h.id)).join(",")}` },
      }, { hospitalId: undefined, awaiting: undefined });
    }
  }

  const monthly = treatmentId === "trt-10" ? say(" The page also adds up the whole month, because dialysis repeats every week.", " Wahan poore mahine ka hisaab bhi hai, kyunki dialysis har hafte hota hai.", " वहां पूरे महीने का हिसाब भी है, क्योंकि डायलिसिस हर हफ्ते होता है।") : "";

  /* ---- One hospital ---- */
  const isPriorPronoun = !found.length && priorHospital && wantsCost && Boolean(problem);
  // Answer to "which one?": a city ("Bhopal wala") or a position ("pehla", "second").
  const offered = prior?.awaiting === "hospital" ? (prior.options ?? []).map((id) => index?.list.find((h) => h.id === id)).filter((h): h is NonNullable<typeof h> => Boolean(h)) : [];
  const place = [/\b(pehl[aei]|first|1st|1)\b|पहल/i, /\b(doosr[aei]|dusr[aei]|second|2nd|2)\b|दूसर/i, /\b(teesr[aei]|tisr[aei]|third|3rd|3)\b|तीसर/i, /\b(chauth[aei]|fourth|4th|4)\b|चौथ/i].findIndex((re) => re.test(text));
  const chosen = offered.length > 0 && !found.length && tokens.length <= 5
    ? offered.find((h) => cities.some((c) => h.city.includes(c))) ?? (place >= 0 ? offered[place] : undefined)
    : undefined;
  const options = chosen ? [chosen] : found[0]?.matches ?? (isPriorPronoun ? [priorHospital as HospitalEntry] : []);
  if (options.length > 0) {
    const [first] = options;
    if (options.length > 1 && !cities.length && new Set(options.map((h) => h.city)).size > 1 && !(prior?.city && first.city.includes(prior.city))) {
      return make({
        reply: say(
          `I found more than one hospital with that name. Which one do you mean?`,
          `Is naam ke ek se zyada hospital mile. Aap kis wale ki baat kar rahe hain?`,
          `इस नाम के एक से ज़्यादा अस्पताल मिले। आप किस वाले की बात कर रहे हैं?`
        ),
        suggestions: options.slice(0, 4).map(withCity),
      }, { awaiting: "hospital", wantsCost, options: options.slice(0, 4).map((o) => o.id) });
    }
    const h = first;
    const name = withCity(h);
    const ctx: Partial<TaskContext> = { hospitalId: h.id, city: h.city, awaiting: undefined, options: undefined, wantsCost: undefined };
    const urgentNote = input.urgent ? say("This sounds like it needs a doctor soon, so please do not wait. ", "Ye takleef jaldi dikhane wali lagti hai, der mat kijiye. ", "यह तकलीफ जल्दी दिखाने वाली लगती है, देर मत कीजिए। ") : "";
    // Every general physician treats sugar and thyroid, so General Medicine counts for those.
    const known = !problem || h.specialties.length === 0 || (problem.specialty === "Endocrinology" && h.specialties.includes("General Medicine")) || h.specialties.some((s) => s.toLowerCase().includes(problem.specialty.split(" ")[0].toLowerCase()));
    const check = known ? "" : say(
      ` I could not confirm a ${problem?.specialty} department there, so please ask before you go.`,
      ` Wahan ${problem?.specialty} department ki pakki jaankari mere paas nahi hai, isliye jaane se pehle poochh lijiye.`,
      ` वहां ${problem?.specialty} विभाग की पक्की जानकारी मेरे पास नहीं है, इसलिए जाने से पहले पूछ लीजिए।`
    );
    const others: Links = problem ? [{ href: query("/find-care", { tab: "hospitals", specialty: problem.specialty, treatment: treatmentId, city: h.city }), labelEn: "Other hospitals for this", labelHi: "इसके लिए दूसरे अस्पताल" }] : [];

    if (problem && treatmentId && (wantsCost || prior?.wantsCost)) {
      return make({
        reply: urgentNote + say(
          `Opening what ${pName} may cost at ${name}, and what you may pay after Ayushman or insurance. It is an estimate, so confirm with the hospital.`,
          `${name} mein ${pName} ka anumaanit kharcha khol raha hoon, aur Ayushman ya insurance ke baad aapko kitna dena pad sakta hai. Ye anumaan hai, hospital se pakka kar lijiye.`,
          `${name} में ${pName} का अनुमानित खर्च खोल रहा हूं, और आयुष्मान या बीमा के बाद आपको कितना देना पड़ सकता है। यह अनुमान है, अस्पताल से पक्का कर लीजिए।`
        ) + monthly + check,
        task: { kind: "hospital_cost", titleEn: `See cost at ${name}`, titleHi: `${name} का खर्च देखें`, autoOpen: true, href: costLink(treatmentId, h) },
        links: [{ href: query("/find-care", { hospital: h.id, treatment: treatmentId }), labelEn: "Hospital details", labelHi: "अस्पताल की जानकारी" }, ...others],
      }, ctx);
    }
    return make({
      reply: urgentNote + (problem
        ? say(
            `Opening ${name} for ${pName}. You will see its departments, services${h.hasPhone ? ", phone number" : ""} and directions.`,
            `${pName} ke liye ${name} khol raha hoon. Wahan departments, suvidhayein${h.hasPhone ? ", phone number" : ""} aur raasta mil jayega.`,
            `${pName} के लिए ${name} खोल रहा हूं। वहां विभाग, सुविधाएं${h.hasPhone ? ", फोन नंबर" : ""} और रास्ता मिल जाएगा।`)
        : say(
            `Opening ${name}. Tell me the illness or treatment too, and I can show its cost there.`,
            `${name} khol raha hoon. Bimari ya ilaaj bhi bata denge to wahan ka kharcha bhi dikha dunga.`,
            `${name} खोल रहा हूं। बीमारी या इलाज भी बता देंगे तो वहां का खर्च भी दिखा दूंगा।`)) + check,
      task: { ...hospitalTask(h, treatmentId), autoOpen: true },
      links: [...(treatmentId ? [{ href: costLink(treatmentId, h), labelEn: "Cost at this hospital", labelHi: "इस अस्पताल में खर्च" }] : []), ...others],
    }, ctx);
  }

  /* ---- A hospital we do not have ---- */
  const missing = mentions.find((m) => m.matches.length === 0);
  if (missing && (index?.list.length ?? 0) > 1000 && !input.midTriage && ["hospital_care", "cost", "compare", "booking"].includes(guess.intent)) {
    return make({
      reply: say(
        `I could not find a hospital called "${missing.typed}" in my list, which covers Madhya Pradesh. Check the spelling or add the city.`,
        `"${missing.typed}" naam ka hospital meri list mein nahi mila. Meri list Madhya Pradesh ki hai. Spelling dekh lijiye ya shehar ka naam bhi likhiye.`,
        `"${missing.typed}" नाम का अस्पताल मेरी सूची में नहीं मिला। मेरी सूची मध्य प्रदेश की है। स्पेलिंग देख लीजिए या शहर का नाम भी लिखिए।`
      ) + (problem ? say(` Meanwhile, here are hospitals for ${pName}.`, ` Tab tak ${pName} ke liye doosre hospital dekh sakte hain.`, ` तब तक ${pName} के लिए दूसरे अस्पताल देख सकते हैं।`) : ""),
      links: [{ href: query("/find-care", { tab: "hospitals", specialty: problem?.specialty, treatment: treatmentId, city }), labelEn: "See hospitals", labelHi: "अस्पताल देखें" }],
    }, { awaiting: "hospital", wantsCost });
  }

  if (index && index.list.length > 1000 && /\b(kitne|how\s+many)\b.{0,20}\b(hospitals?|aspatal)\b|कितने.{0,12}(?:अस्पताल|हॉस्पिटल)/i.test(text)) {
    const n = (cities[0] ? index.list.filter((h) => h.city === cities[0]).length : index.list.length).toLocaleString("en-IN");
    const at = cities[0] ?? say("Madhya Pradesh", "Madhya Pradesh", "मध्य प्रदेश");
    return make({
      reply: say(`I have ${n} hospitals and clinics in ${at}. Tell me the illness and I will show the right ones.`, `Mere paas ${at} ke ${n} hospital aur clinic hain. Bimari bataiye, sahi wale dikha dunga.`, `मेरे पास ${at} के ${n} अस्पताल और क्लिनिक हैं। बीमारी बताइए, सही वाले दिखा दूंगा।`),
      links: [{ href: query("/find-care", { tab: "hospitals", city: cities[0] }), labelEn: "See hospitals", labelHi: "अस्पताल देखें" }],
    });
  }

  /* ---- Schemes and money ---- */
  if (!input.hasSymptoms && (SCHEME_RE.test(text) || MONEY_RE.test(text) || (guess.intent === "scheme" && guess.confidence >= 0.8))) {
    return fromAnswer(answerScheme(text, lang));
  }

  const range = answerNormalRange(problem, text, lang);
  if (range) return fromAnswer(range);

  /* ---- Open a page ---- */
  const short = tokens.length <= 9;
  if (short && !named && !input.hasSymptoms && !HOW_RE.test(text) && OPEN_RE.test(text) && (guess.intent === "open_page" || /\b(open|khol\w*|page|scan)\b|खोल|स्कैन/i.test(text))) {
    const page = PAGES.find((p) => p.re.test(text));
    if (page) {
      return make({
        reply: say(`Opening ${page.en}.`, `${page.en} khol raha hoon.`, `${page.hi} खोल रहा हूं।`),
        task: { kind: "open_page", titleEn: `Open ${page.en}`, titleHi: `${page.hi} खोलें`, autoOpen: true, href: page.href },
      });
    }
  }

  if (input.midTriage && !named && !wantsCost) return null;

  /* ---- Cost of a treatment ---- */
  if (problem && treatmentId && wantsCost && !MONEY_RE.test(text)) {
    return make({
      reply: say(
        `Opening the cost of ${pName}${city ? ` in ${city}` : ""}: the hospital price, travel, and what you may pay after Ayushman or insurance. It is an estimate, not a quote.`,
        `${pName} ka kharcha khol raha hoon${city ? ` (${city})` : ""}: hospital ka bill, aana-jaana, aur Ayushman ya insurance ke baad aapko kitna dena pad sakta hai. Ye anumaan hai, pakka rate nahi.`,
        `${pName} का खर्च खोल रहा हूं${city ? ` (${city})` : ""}: अस्पताल का बिल, आना-जाना, और आयुष्मान या बीमा के बाद आपको कितना देना पड़ सकता है। यह अनुमान है, पक्का रेट नहीं।`
      ) + monthly,
      task: { kind: "cost", titleEn: `See cost of ${problem.en}`, titleHi: `${problem.hi} का खर्च देखें`, autoOpen: true, href: costLink(treatmentId, undefined, city, trip.home) },
      links: [{ href: query("/find-care", { tab: "hospitals", specialty: problem.specialty, treatment: treatmentId, city, sort: "cheapest" }), labelEn: "Hospitals, cheapest first", labelHi: "सस्ते अस्पताल पहले" }],
    }, { awaiting: undefined });
  }

  /* ---- Find a hospital or doctor ---- */
  const asksInfo = guess.intent === "health_info" && sure;
  const wantsIt = Boolean(named && cities.length > 0 && WANT_RE.test(text));
  const wantsFind = wantsIt || (asksWhere && Boolean(problem)) || !asksInfo && FIND_RE.test(text) && (["find_care", "hospital_care", "compare", "booking", "open_page"].includes(guess.intent) || /\b(kaha|kahan|where|konsa|kaunsa)\b|कहां|कहाँ|कौन ?सा/i.test(text));
  const specialty = problem?.specialty ?? (input.hasSymptoms ? input.symptomSpecialty : undefined);
  const search = specialty && index && index.list.length > 0 ? searchableSpecialty(specialty, index.list) : specialty;
  if (wantsFind && guess.intent !== "booking" && (specialty || cities.length > 0 || GOVT_RE.test(text) || (sure && guess.intent !== "open_page" && /\b(hospital|aspatal|doctor|clinic)/i.test(text)))) {
    const sort = CHEAP_RE.test(text) ? "cheapest" : /\b(best|top|achh?[aei]|good)\b|अच्छ/i.test(text) ? "rating" : undefined;
    const urgentNote = input.urgent ? say("Please see a doctor today. ", "Aaj hi doctor ko dikhaiye. ", "आज ही डॉक्टर को दिखाइए। ") : "";
    const what = problem ? say(`for ${pName}`, `${pName} ke liye`, `${pName} के लिए`) : specialty ? say(`for ${specialty}`, `${specialty} ke liye`, `${specialty} के लिए`) : "";
    const where = (cities[0] ? say(` in ${city}`, `${city} ke `, `${city} के `) : "") + (GOVT_RE.test(text) ? say(" (government)", "sarkari ", "सरकारी ") : "");
    // One trusted partner in the same city with the same department, always called a partner.
    const partner = !input.urgent && city && !GOVT_RE.test(text)
      ? input.partners?.map((p) => ({ demo: p.is_demo, h: index?.list.find((h) => h.id === p.facility_id) }))
          .find((p) => p.h && p.h.city === city && (!search || p.h.specialties.includes(search)))
      : undefined;
    // A government hospital in the same city whose own website names doctors of this department.
    const real = city === cities[0] || asksWhere ? realDepartment(search, city) : undefined;
    const doctors = Boolean(real) && !sort && !GOVT_RE.test(text) && /\b(doctor|daktar|specialist)s?\b|डॉक्टर/i.test(text) && !/\b(hospital|aspatal)s?\b|अस्पताल|हॉस्पिटल/i.test(text);
    const demo = partner?.demo ? say(" (demo)", " (demo)", " (डेमो)") : "";
    const order = sort === "cheapest" ? say(", cheapest first", ", saste pehle", ", सस्ते पहले") : sort === "rating" ? say(", best quality score first", ", achhe quality score wale pehle", ", अच्छे क्वालिटी स्कोर वाले पहले") : "";
    return make({
      reply: urgentNote + say(
        `Opening ${doctors ? "doctors" : "hospitals"} ${what}${where}${order}.`,
        `${what} ${where}${doctors ? "doctor" : "hospital"} khol raha hoon${order}.`,
        `${what} ${where}${doctors ? "डॉक्टर" : "अस्पताल"} खोल रहा हूं${order}।`).replace(/\s+/g, " ").replace(/ ([.,।])/g, "$1").trim() +
        (search !== specialty ? say(
          ` My data does not list ${specialty} departments yet, so I am showing ${search}. That doctor can check you first and refer you.`,
          ` Mere data mein abhi ${specialty} department darj nahi hai, isliye ${search} wale dikha raha hoon. Wo doctor pehle dekh kar aage bhej denge.`,
          ` मेरे डेटा में अभी ${specialty} विभाग दर्ज नहीं है, इसलिए ${search} वाले दिखा रहा हूं। वे डॉक्टर पहले देखकर आगे भेज देंगे।`) : "") +
        (real ? say(
          ` Government option: ${real.name}. Its own website lists ${search} doctors.`,
          ` Sarkari mein ${real.name} hai: uski website par ${search} ke doctor darj hain.`,
          ` सरकारी में ${real.nameHi} है: उसकी वेबसाइट पर ${search} के डॉक्टर दर्ज हैं।`) : "") +
        (partner?.h ? say(
          ` ${withCity(partner.h)} is our partner hospital${demo}, so you can ask for a visit there in the app.`,
          ` ${withCity(partner.h)} hamara partner hospital hai${demo}, wahan app se hi appointment maang sakte hain.`,
          ` ${withCity(partner.h)} हमारा पार्टनर अस्पताल है${demo}, वहां ऐप से ही अपॉइंटमेंट मांग सकते हैं।`) : ""),
      task: {
        kind: "find_care", titleEn: doctors ? "See doctors" : "See hospitals", titleHi: doctors ? "डॉक्टर देखें" : "अस्पताल देखें", autoOpen: true,
        href: query("/find-care", { tab: doctors ? "doctors" : "hospitals", specialty: search, treatment: treatmentId, city: cities[0] ?? (asksWhere ? city : undefined), sort, type: GOVT_RE.test(text) ? "government" : undefined }),
      },
      links: [
        ...(real ? [{ href: query("/find-care", { hospital: real.facilityId, treatment: treatmentId }), labelEn: real.name.split(" (")[0], labelHi: real.nameHi.split(" (")[0] }] : []),
        ...(partner?.h ? [{ href: query("/find-care", { hospital: partner.h.id, treatment: treatmentId }), labelEn: `Partner: ${shortName(partner.h)}`, labelHi: `पार्टनर: ${shortName(partner.h)}` }] : []),
        ...(treatmentId ? [{ href: costLink(treatmentId, undefined, cities[0] ?? (asksWhere ? city : undefined)), labelEn: "See the cost", labelHi: "खर्च देखें" }] : []),
      ],
      specialty,
    }, { awaiting: undefined });
  }

  /* ---- Health questions ---- */
  if (named && !input.midTriage && (asksInfo || (!input.hasSymptoms && ["health_info", "symptom", "chat", "find_care", "hospital_care"].includes(guess.intent)))) {
    const answer = answerFromHealthBook(named.problem, text, lang);
    const care = { href: query("/find-care", { tab: "hospitals", specialty: named.problem.specialty, treatment: named.treatmentId }), labelEn: "Find a doctor for this", labelHi: "इसके डॉक्टर खोजें" };
    if (answer) {
      const personal = guess.intent !== "health_info" && !/neend|sleep|नींद/i.test(text) && !/\b(kya|do\s+i)\b|क्या/i.test(text);
      const intro = personal ? say("Sorry you are dealing with this. ", "Pareshani samajh sakta hoon. ", "परेशानी समझ सकता हूं। ") : "";
      return make({ reply: intro + answer.reply, links: [...answer.links, care] });
    }
    return make({
      reply: say(
        `For ${pName}, a ${named.problem.specialty} doctor is the right person to see. Go sooner if it is getting worse, spreading, or comes with fever, bleeding or weight loss. Shall I show doctors?`,
        `${pName} ke liye ${named.problem.specialty} ke doctor sahi rahenge. Takleef badh rahi ho, ya saath mein bukhar, khoon aana ya wajan kam hona ho to jaldi dikhaiye. Neeche se doctor dekh sakte hain.`,
        `${pName} के लिए ${named.problem.specialty} के डॉक्टर सही रहेंगे। तकलीफ बढ़ रही हो, या साथ में बुखार, खून आना या वजन कम होना हो तो जल्दी दिखाइए। नीचे से डॉक्टर देख सकते हैं।`),
      links: [care, { href: costLink(named.treatmentId), labelEn: "See the cost", labelHi: "खर्च देखें" }],
    });
  }
  return null;
}
