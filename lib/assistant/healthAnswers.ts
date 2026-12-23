/**
 * Ready answers for common health questions, from the Health Book (data/conditions.json) and a few
 * fixed facts. General information only: no diagnosis, no medicine names or doses.
 */
import hinglishRaw from "../../data/conditions.hinglish.json";
import { getConditionBySlug } from "../data";
import type { CareProblem } from "./entities";
import type { AssistantLang } from "./types";

type HinglishText = { summary: string; symptoms: string[]; causes: string[]; prevention: string[]; whenToSeeDoctor: string[] };
const HINGLISH = hinglishRaw as Record<string, HinglishText>;

/** Illnesses where "what should I do?" means "when do I need a doctor?", not long-term habits. */
const ACUTE = new Set(["dengue", "malaria", "typhoid", "jaundice-hepatitis", "diarrhoea-dehydration", "appendicitis", "kidney-stones", "urinary-tract-infection", "fracture-injury", "stroke", "epilepsy", "pediatric-fever-infections", "gallstones-hernia", "cold-flu-cough", "tuberculosis", "ear-throat-sinus"]);
const DO_RE = /\b(kya\s+kar\w*|what\s+(?:to|should)\s+(?:i\s+)?do)\b|क्या कर/i;

type Text = Record<AssistantLang, string>;
export interface HealthAnswer {
  reply: string;
  links: Array<{ href: string; labelEn: string; labelHi: string }>;
  urgent?: boolean;
}

const ASPECTS: Array<{ field: "prevention" | "symptoms" | "causes" | "whenToSeeDoctor" | "treatmentApproaches"; cue: RegExp; title: Text }> = [
  {
    field: "whenToSeeDoctor",
    cue: /\b(when|kab)\b.{0,25}\b(doctor|daktar|hospital)|डॉक्टर.{0,12}कब|कब.{0,20}डॉक्टर/i,
    title: { en: "See a doctor for {p} if:", hinglish: "{p} mein doctor ko kab dikhana chahiye:", hi: "{p} में डॉक्टर को कब दिखाएं:" },
  },
  {
    field: "symptoms",
    cue: /\b(symptoms?|signs?|lakshan|lakhshan|lakchan|pehchan\w*)\b|लक्षण|पहचान/i,
    title: { en: "Common signs of {p}:", hinglish: "{p} ke aam lakshan:", hi: "{p} के आम लक्षण:" },
  },
  {
    field: "causes",
    cue: /\b(why|causes?|reasons?|kyu|kyun|kyon|karan|wajah|kaise hot[ai]|kaise fail\w*|spread)\b|क्यों|कारण|वजह|कैसे होता|कैसे फैल/i,
    title: { en: "Common reasons for {p}:", hinglish: "{p} ke aam karan:", hi: "{p} के आम कारण:" },
  },
  {
    field: "prevention",
    cue: /\b(eat|food|diet|khana|khaana|khane|khaye|khaen|khau|piye|peena|parhez|parhej|avoid|prevent\w*|bach\w*|control|kam kaise|exercise|gharelu|home|kare|karein|kya kar\w*|care|dekhbhal)\b|खाना|खाएं|खाये|परहेज|बचाव|बचें|कंट्रोल|क्या करें|क्या करना|घरेलू/i,
    title: { en: "Things that help with {p}:", hinglish: "{p} mein ye baatein madad karti hain:", hi: "{p} में ये बातें मदद करती हैं:" },
  },
  {
    field: "treatmentApproaches",
    cue: /\b(treat\w*|ilaaj|ilaj|cure|theek|thik|tests?|jaanch|janch)\b|इलाज|ठीक|जांच/i,
    title: { en: "How {p} is usually checked and treated:", hinglish: "{p} ki jaanch aur ilaaj aam taur par aise hota hai:", hi: "{p} की जांच और इलाज आम तौर पर ऐसे होता है:" },
  },
];

const ASK_DOCTOR: Text = {
  en: "This is general information. A doctor can tell you what fits you.",
  hinglish: "Ye aam jaankari hai. Aapke liye kya sahi hai, ye doctor batayenge.",
  hi: "यह सामान्य जानकारी है। आपके लिए क्या सही है, यह डॉक्टर बताएंगे।",
};

export function problemName(p: CareProblem, lang: AssistantLang): string {
  return lang === "hi" ? p.hi : lang === "hinglish" ? p.hinglish : p.en;
}

/** Answers "what is X / symptoms / diet / causes ..." from the Health Book. */
export function answerFromHealthBook(problem: CareProblem, text: string, lang: AssistantLang): HealthAnswer | null {
  const base = healthBookAnswer(problem, text, lang);
  if (!base) return null;
  // "Do I have cancer?" must first hear that a chat cannot tell.
  if (DO_I_HAVE.test(text)) {
    const name = problemName(problem, lang).replace(/\s+(care|problems?|treatment)$/i, "");
    return { ...base, reply: `${{
      en: `I can't tell whether you have ${name}, and no app can. Only a doctor and the right tests can. If something is worrying you, tell me what you are noticing and since when.`,
      hinglish: `Aapko ${name} hai ya nahi, ye main nahi bata sakta, koi app nahi bata sakti. Ye sirf doctor aur sahi jaanch se pata chalta hai. Kya mehsoos ho raha hai aur kab se, mujhe bataiye.`,
      hi: `आपको ${name} है या नहीं, यह मैं नहीं बता सकता, कोई ऐप नहीं बता सकता। यह सिर्फ डॉक्टर और सही जांच से पता चलता है। क्या महसूस हो रहा है और कब से, मुझे बताइए।`,
    }[lang]}\n\n${base.reply}` };
  }
  if (problem.slug === "sleep-disorders" && SLEEPLESS.test(text)) return { ...base, reply: SLEEP_HELP[lang] };
  return base;
}

const DO_I_HAVE = /\b(do\s+i\s+have|have\s+i\s+got|could\s+i\s+have)\b|\b(kya\s+mujhe\b.*\bhai|(mujhe|mujhko|meko)\b.*\b(hai\s+kya|to\s+nahi|ho\s+gaya\s+kya))\s*[?.!]*$|मुझे.*(है क्या|तो नहीं)\s*[?।]*$|क्या मुझे.*है/i;
const SLEEPLESS = /\b((can'?t|cannot|unable\s+to|not\s+able\s+to)\s+(fall\s+a?)?sleep|not\s+sleeping|no\s+sleep|neend\s+.{0,12}(nahi|nahin|nhi|ni)|insomnia)\b|नींद.{0,10}नहीं/i;
const SLEEP_HELP: Text = {
  en: "That is tiring, I'm sorry. A few things that often help tonight:\n• Keep the phone away for an hour before bed.\n• No tea or coffee after 4 pm.\n• If you lie awake for 20 minutes, get up, sit in dim light, and come back when sleepy.\n• Wake at the same time every day.\n\nSee a doctor if it goes on for 2 weeks, or if you snore loudly or feel very low. Is something on your mind, or is it pain or breathing that keeps you awake?",
  hinglish: "Neend na aana sach mein thaka deta hai. Aaj raat ye karke dekhiye:\n• Sone se ek ghanta pehle phone door rakhiye.\n• Shaam 4 baje ke baad chai-coffee nahi.\n• 20 minute mein neend na aaye to uth jaiye, halki roshni mein baithiye, neend aane par wapas jaiye.\n• Roz ek hi samay par uthiye.\n\n2 hafte se zyada ho, zor ke kharrate aate hon, ya mann bahut udaas ho to doctor ko dikhaiye. Koi baat pareshan kar rahi hai, ya dard ya saans ki wajah se neend nahi aati?",
  hi: "नींद न आना सच में थका देता है। आज रात यह करके देखिए:\n• सोने से एक घंटा पहले फ़ोन दूर रखिए।\n• शाम 4 बजे के बाद चाय-कॉफी नहीं।\n• 20 मिनट में नींद न आए तो उठ जाइए, हल्की रोशनी में बैठिए, नींद आने पर वापस जाइए।\n• रोज़ एक ही समय पर उठिए।\n\n2 हफ्ते से ज़्यादा हो, ज़ोर के खर्राटे आते हों, या मन बहुत उदास हो तो डॉक्टर को दिखाइए। कोई बात परेशान कर रही है, या दर्द या सांस की वजह से नींद नहीं आती?",
};

function healthBookAnswer(problem: CareProblem, text: string, lang: AssistantLang): HealthAnswer | null {
  const cond = problem.slug ? getConditionBySlug(problem.slug) : undefined;
  if (!cond) return null;
  const list = lang === "hi" ? "hi" : "en";
  const name = problemName(problem, lang);
  const hin = lang === "hinglish" ? HINGLISH[cond.slug] : undefined;
  const aspect = ACUTE.has(cond.slug) && DO_RE.test(text) ? ASPECTS[0] : ASPECTS.find((a) => a.cue.test(text));
  const items = aspect ? (hin && aspect.field !== "treatmentApproaches" ? hin[aspect.field] : cond[aspect.field][list]) : [];
  // "What should I do?" gets the short explanation first; Hinglish has no separate treatment list.
  const lead = aspect && (DO_RE.test(text) && ACUTE.has(cond.slug) || (hin && aspect.field === "treatmentApproaches")) ? `${hin?.summary ?? cond.summary[list]}\n\n` : "";
  if (hin && aspect?.field === "treatmentApproaches") {
    const care = ASPECTS.find((a) => a.field === "whenToSeeDoctor") as (typeof ASPECTS)[number];
    return {
      reply: `${lead}${care.title.hinglish.replace("{p}", name)}\n${hin.whenToSeeDoctor.map((s) => `• ${s}`).join("\n")}\n\n${ASK_DOCTOR[lang]}`,
      links: [{ href: `/health/${cond.slug}`, labelEn: "Read more in Health Book", labelHi: "हेल्थ बुक में पढ़ें" }],
    };
  }
  const body = aspect
    ? `${lead}${aspect.title[lang].replace("{p}", name)}\n${items.slice(0, 4).map((s) => `• ${s}`).join("\n")}`
    : hin?.summary ?? cond.summary[list];
  return {
    reply: `${body.charAt(0).toUpperCase()}${body.slice(1)}\n\n${ASK_DOCTOR[lang]}`,
    links: [{ href: `/health/${cond.slug}`, labelEn: "Read more in Health Book", labelHi: "हेल्थ बुक में पढ़ें" }],
  };
}

const HEALTH_BOOK = (slug: string) => ({ href: `/health/${slug}`, labelEn: "Read more in Health Book", labelHi: "हेल्थ बुक में पढ़ें" });
const AYUSHMAN_LINKS = [
  { href: "/cost?view=real", labelEn: "See what you may still pay", labelHi: "आपको कितना देना पड़ सकता है" },
  { href: "/find-care?tab=hospitals", labelEn: "Find hospitals", labelHi: "अस्पताल खोजें" },
];

/** Reads a blood pressure or sugar value typed by the user and says how soon to see a doctor. */
export function answerReading(text: string, lang: AssistantLang): HealthAnswer | null {
  const t = (en: string, hinglish: string, hi: string) => ({ en, hinglish, hi })[lang];
  const bp = text.match(/\b(\d{2,3})\s*(?:\/|\\|by|over|bata|बटा)\s*(\d{2,3})\b/i);
  if (bp && /\b(bp|blood pressure|pressure)\b|बीपी|ब्लड प्रेशर/i.test(text)) {
    const [hiVal, loVal] = [Number(bp[1]), Number(bp[2])];
    if (hiVal < 60 || hiVal > 280 || loVal < 30 || loVal > 180) return null;
    const v = `${hiVal}/${loVal}`;
    const links = [{ href: "/find-care?specialty=Cardiology", labelEn: "Find a doctor", labelHi: "डॉक्टर खोजें" }, HEALTH_BOOK("hypertension")];
    if (hiVal >= 180 || loVal >= 120) {
      return { links, urgent: true, reply: t(
        `${v} is very high. Sit quietly for 5 minutes and measure again. If it stays this high, see a doctor today. If there is chest pain, breathlessness, weakness, confusion or trouble seeing or speaking, call 108 now.`,
        `${v} bahut zyada hai. 5 minute shaanti se baithkar dobara naapiye. Phir bhi itna hi rahe to aaj hi doctor ko dikhaiye. Seene mein dard, saans ki dikkat, kamzori, ya bolne-dekhne mein dikkat ho to abhi 108 par call kijiye.`,
        `${v} बहुत ज़्यादा है। 5 मिनट शांति से बैठकर दोबारा नापिए। फिर भी इतना ही रहे तो आज ही डॉक्टर को दिखाइए। सीने में दर्द, सांस की दिक्कत, कमजोरी, या बोलने-देखने में दिक्कत हो तो अभी 108 पर कॉल कीजिए।`) };
    }
    if (hiVal >= 140 || loVal >= 90) {
      return { links, reply: t(
        `${v} is higher than the usual limit of 140/90. One reading is not enough: measure at the same time for a few days, write it down and show a doctor this week.`,
        `${v} aam seema 140/90 se zyada hai. Ek baar ki reading kaafi nahi hoti: kuch din ek hi samay par naapkar likhiye aur isi hafte doctor ko dikhaiye.`,
        `${v} आम सीमा 140/90 से ज़्यादा है। एक बार की रीडिंग काफी नहीं होती: कुछ दिन एक ही समय पर नापकर लिखिए और इसी हफ्ते डॉक्टर को दिखाइए।`) };
    }
    if (hiVal < 90 || loVal < 60) {
      return { links, reply: t(
        `${v} is on the low side. If you feel dizzy, faint or very weak, lie down and see a doctor today. If you feel fine, mention it at your next visit.`,
        `${v} thoda kam hai. Chakkar, behoshi jaisa ya bahut kamzori lage to let jaiye aur aaj hi doctor ko dikhaiye. Theek lag raha hai to agli baar doctor ko bata dijiye.`,
        `${v} थोड़ा कम है। चक्कर, बेहोशी जैसा या बहुत कमजोरी लगे तो लेट जाइए और आज ही डॉक्टर को दिखाइए। ठीक लग रहा है तो अगली बार डॉक्टर को बता दीजिए।`) };
    }
    return { links, reply: t(
      `${v} is below the high-BP limit of 140/90. Keep checking now and then, and tell your doctor if it changes or you feel unwell.`,
      `${v} high BP ki seema 140/90 se neeche hai. Beech-beech mein naapte rahiye, aur badle ya tabiyat theek na lage to doctor ko bataiye.`,
      `${v} हाई बीपी की सीमा 140/90 से नीचे है। बीच-बीच में नापते रहिए, और बदले या तबीयत ठीक न लगे तो डॉक्टर को बताइए।`) };
  }

  const sugar = /\b(sugar|shugar|glucose|fasting|diabetes)\b|शुगर/i.test(text) ? text.match(/(?<![\d.])(\d{2,3})(?![\d.])(?!\s*(?:din|day|saal|year|month|mahin|baje|rs|rupay|दिन|साल))/i) : null;
  if (sugar) {
    const v = Number(sugar[1]);
    if (v < 30) return null;
    const links = [{ href: "/find-care?specialty=Endocrinology&treatment=trt-122", labelEn: "Find a sugar doctor", labelHi: "शुगर के डॉक्टर खोजें" }, HEALTH_BOOK("diabetes")];
    if (v < 70) {
      return { links, urgent: true, reply: t(
        `Sugar of ${v} is low. If the person is awake and can swallow, give something sweet now (glucose, sugar water or juice) and check again in 15 minutes. If they are drowsy, confused or faint, call 108.`,
        `Sugar ${v} kam hai. Mareez hosh mein hai aur nigal sakta hai to abhi kuch meetha dijiye (glucose, cheeni ka paani ya juice) aur 15 minute baad dobara naapiye. Susti, uljhan ya behoshi ho to 108 par call kijiye.`,
        `शुगर ${v} कम है। मरीज होश में है और निगल सकता है तो अभी कुछ मीठा दीजिए (ग्लूकोज, चीनी का पानी या जूस) और 15 मिनट बाद दोबारा नापिए। सुस्ती, उलझन या बेहोशी हो तो 108 पर कॉल कीजिए।`) };
    }
    if (v >= 250) {
      return { links, urgent: true, reply: t(
        `Sugar of ${v} is high. Talk to a doctor today, and keep drinking plain water. If there is vomiting, fast breathing, stomach pain, strong thirst or drowsiness, go to a hospital or call 108 now. Do not change medicines on your own.`,
        `Sugar ${v} zyada hai. Aaj hi doctor se baat kijiye aur saada paani peete rahiye. Ulti, tez saans, pet dard, bahut pyaas ya susti ho to turant hospital jaiye ya 108 par call kijiye. Dawai khud se kam-zyada mat kijiye.`,
        `शुगर ${v} ज़्यादा है। आज ही डॉक्टर से बात कीजिए और सादा पानी पीते रहिए। उल्टी, तेज सांस, पेट दर्द, बहुत प्यास या सुस्ती हो तो तुरंत अस्पताल जाइए या 108 पर कॉल कीजिए। दवा खुद से कम-ज़्यादा मत कीजिए।`) };
    }
    return { links, reply: t(
      `For ${v}, it matters when it was measured. Before food, about 70 to 99 is usual and 126 or more needs a doctor's check. Two hours after food, under 140 is usual and 200 or more needs a check. An HbA1c test shows the last 3 months.`,
      `${v} ka matlab is par hai ki kab naapa. Khaali pet lagbhag 70 se 99 aam hai, aur 126 ya zyada ho to doctor ko dikhaiye. Khane ke 2 ghante baad 140 se kam aam hai, 200 ya zyada ho to dikhaiye. HbA1c test pichhle 3 mahine ka haal batata hai.`,
      `${v} का मतलब इस पर है कि कब नापा। खाली पेट लगभग 70 से 99 आम है, और 126 या ज़्यादा हो तो डॉक्टर को दिखाइए। खाने के 2 घंटे बाद 140 से कम आम है, 200 या ज़्यादा हो तो दिखाइए। HbA1c टेस्ट पिछले 3 महीने का हाल बताता है।`) };
  }
  return null;
}

const NORMAL_CUE = /\b(normal|kitn[aie]\s+hon[aie]|kitana\s+hona|should be|range)\b|नॉर्मल|सामान्य|कितन[ाी]\s*होन[ाी]/i;

export function answerNormalRange(problem: CareProblem | undefined, text: string, lang: AssistantLang): HealthAnswer | null {
  if (!NORMAL_CUE.test(text)) return null;
  if (problem?.key === "bp") {
    return { links: [HEALTH_BOOK("hypertension")], reply: {
      en: "For most adults, BP around 120/80 is normal. 140/90 or more on several days needs a doctor's check. 180/120 or more needs a doctor the same day. Sit quietly for 5 minutes before measuring.",
      hinglish: "Zyada-tar bade logon mein BP lagbhag 120/80 normal hota hai. Kai din tak 140/90 ya zyada aaye to doctor ko dikhaiye. 180/120 ya zyada ho to usi din dikhaiye. Naapne se pehle 5 minute shaanti se baithiye.",
      hi: "ज़्यादातर बड़े लोगों में बीपी लगभग 120/80 सामान्य होता है। कई दिन तक 140/90 या ज़्यादा आए तो डॉक्टर को दिखाइए। 180/120 या ज़्यादा हो तो उसी दिन दिखाइए। नापने से पहले 5 मिनट शांति से बैठिए।",
    }[lang] };
  }
  if (problem?.key === "diabetes") {
    return { links: [HEALTH_BOOK("diabetes")], reply: {
      en: "Before food, sugar of about 70 to 99 is usual; 126 or more needs a doctor's check. Two hours after food, under 140 is usual. HbA1c below 5.7% is usual, and 6.5% or more suggests diabetes, which a doctor confirms.",
      hinglish: "Khaali pet sugar lagbhag 70 se 99 aam hai; 126 ya zyada ho to doctor ko dikhaiye. Khane ke 2 ghante baad 140 se kam aam hai. HbA1c 5.7% se kam aam hai, aur 6.5% ya zyada diabetes ki taraf ishara karta hai, jise doctor pakka karte hain.",
      hi: "खाली पेट शुगर लगभग 70 से 99 आम है; 126 या ज़्यादा हो तो डॉक्टर को दिखाइए। खाने के 2 घंटे बाद 140 से कम आम है। HbA1c 5.7% से कम आम है, और 6.5% या ज़्यादा डायबिटीज की ओर इशारा करता है, जिसे डॉक्टर पक्का करते हैं।",
    }[lang] };
  }
  return null;
}

/** Ayushman card and "no money for treatment" questions. */
export function answerScheme(text: string, lang: AssistantLang): HealthAnswer {
  const how = /\b(kaise|kese|kahan|kaha|how|where|apply|ban\w*|register|document\w*|kagaz|kaagaz|download)\b|कैसे|कहां|कहाँ|बनवा|बनेगा|बनता|दस्तावेज/i.test(text);
  const money = /\b(paise|paisa|money|garib|gareeb|afford)\b.{0,20}\b(nahi|nahin|nhi|ni|nai|no|not|kam|hu|hoon|hai)|\b(no money|can'?t afford|garib|gareeb)\b|पैसे नहीं|पैसा नहीं|गरीब/i.test(text) && !/ayush?man/i.test(text);
  const pick = (t: Text) => t[lang];
  if (money) {
    return { links: AYUSHMAN_LINKS, reply: pick({
      en: "Money should not stop treatment. Three things to try:\n• Check if your family has Ayushman cover: free helpline 14555.\n• Ask at a government hospital or medical college first. Fees there are very low.\n• Ask the hospital's Ayushman desk or medical social worker for help before you are admitted.",
      hinglish: "Paise ki wajah se ilaaj mat rokiye. Ye teen kaam kijiye:\n• Dekhiye parivar ka Ayushman cover hai ya nahi: free helpline 14555.\n• Pehle sarkari hospital ya medical college mein poochhiye. Wahan fees bahut kam hoti hai.\n• Admit hone se pehle hospital ke Ayushman desk ya social worker se madad maangiye.",
      hi: "पैसे की वजह से इलाज मत रोकिए। ये तीन काम कीजिए:\n• देखिए परिवार का आयुष्मान कवर है या नहीं: मुफ़्त हेल्पलाइन 14555।\n• पहले सरकारी अस्पताल या मेडिकल कॉलेज में पूछिए। वहां फीस बहुत कम होती है।\n• भर्ती होने से पहले अस्पताल के आयुष्मान डेस्क या सोशल वर्कर से मदद मांगिए।",
    }) };
  }
  if (how) {
    return { links: AYUSHMAN_LINKS, reply: pick({
      en: "To get an Ayushman card:\n• Check your name in the Ayushman app or at beneficiary.nha.gov.in.\n• Take Aadhaar and ration or family ID to a Common Service Centre, or to the Ayushman desk of a listed hospital.\n• After Aadhaar verification you can download the card.\nHelp is free on 14555.",
      hinglish: "Ayushman card banwane ke liye:\n• Ayushman app ya beneficiary.nha.gov.in par apna naam dekhiye.\n• Aadhaar aur ration card ya family ID lekar CSC centre ya listed hospital ke Ayushman desk par jaiye.\n• Aadhaar verify hone ke baad card download ho jaata hai.\nFree madad: 14555.",
      hi: "आयुष्मान कार्ड बनवाने के लिए:\n• आयुष्मान ऐप या beneficiary.nha.gov.in पर अपना नाम देखिए।\n• आधार और राशन कार्ड या परिवार आईडी लेकर सीएससी सेंटर या सूचीबद्ध अस्पताल के आयुष्मान डेस्क पर जाइए।\n• आधार सत्यापन के बाद कार्ड डाउनलोड हो जाता है।\nमुफ़्त मदद: 14555।",
    }) };
  }
  return { links: AYUSHMAN_LINKS, reply: pick({
    en: "The Ayushman card (PM-JAY) covers hospital admission up to ₹5 lakh per family per year at listed hospitals, without paying first. People aged 70 or more can get it whatever their income. It usually does not cover OPD visits or medicines bought outside. Always confirm at the hospital's Ayushman desk or on 14555.",
    hinglish: "Ayushman card (PM-JAY) se listed hospital mein bharti hone par parivar ko saal mein ₹5 lakh tak ka cashless ilaaj milta hai. 70 saal ya usse upar wale kisi bhi income mein bana sakte hain. OPD aur bahar ki dawai aam taur par isme nahi aati. Hospital ke Ayushman desk ya 14555 par pakka kar lijiye.",
    hi: "आयुष्मान कार्ड (PM-JAY) से सूचीबद्ध अस्पताल में भर्ती होने पर परिवार को साल में ₹5 लाख तक का कैशलेस इलाज मिलता है। 70 साल या उससे ऊपर वाले किसी भी आय में बनवा सकते हैं। ओपीडी और बाहर की दवा आम तौर पर इसमें नहीं आती। अस्पताल के आयुष्मान डेस्क या 14555 पर पक्का कर लीजिए।",
  }) };
}
