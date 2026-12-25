/**
 * Clear answers for kidney trouble and dialysis: what it is, what to do first, what is free, and what a
 * creatinine number means. General information only: no diagnosis, no medicine names or doses.
 * Runs after the emergency check, so breathlessness, fainting and similar never reach this file.
 *
 * Facts and where they come from:
 * - 3 sessions a week, 3 to 4 hours each: kidney.org (National Kidney Foundation), Hemodialysis.
 * - Free dialysis for BPL patients at district hospitals: PIB release 1797696 (PM National Dialysis Programme).
 * - A working government dialysis centre in all 52 districts counted for MP: nhsrcindia.org/pmndp-map-table.
 */
import type { HealthAnswer } from "./healthAnswers";
import type { AssistantLang } from "./types";

const DIALYSIS = /\b(dial[iy]s[ie]s|hemodialysis|haemodialysis)\b|डायलिसिस|डायलेसिस/i;
const CREATININE = /\b(?:creatin\w*|kreatin\w*|cretin\w*|creatn\w*|criatin\w*)\b|क्रि[एय]े?टि|क्रिएट/i;
const SWELLING = /\b(s(?:u|oo|o)jan|s(?:u|oo)j\s*(?:gay\w*|rah\w*)|swell\w*|swollen|puffy)\b|सूजन|सूज/i;
const LIMBS = /\b(pair\w*|per|pao?n|paav|paanv|taang\w*|takhn\w*|legs?|feet|foot|ankles?|chehr\w*|munh|muh|face|aankh\w*)\b|पैर|पांव|पाँव|टखन|चेहर|आंख/i;
const LESS_URINE = /\b(peshaa?b|urine|pee|toilet)\b.{0,18}\b(kam|thoda|less|little|jhaag\w*|jhag\w*|foam\w*|froth\w*)\b|\b(kam|less|little|foamy|frothy|jhaagdar)\b.{0,10}\b(peshaa?b|urine|pee)\b|पेशाब.{0,12}(कम|झाग)|(कम|झाग\S*).{0,8}पेशाब/i;
const SUGAR_BP = /\b(sugar|shugar|diabet\w*|bp|blood\s+pressure)\b|शुगर|डायबिटीज|मधुमेह|बीपी/i;
const FREE = /\b(a?yush?man|aayushman|pm-?\s?jay|golden\s+card|scheme|yojana|yojna|free|muft|bpl|ration\s+card|paise\s+nahi|garib|gareeb)\b|आयुष्मान|मुफ्त|मुफ़्त|फ्री|योजना|गरीब/i;
const WHAT = /\b(what\s+is|kya\s+(?:hai|hota|hoti|cheez)|kya\s+h\b|matlab|meaning|kaise\s+(?:hota|hoti|karte)|kise\s+kehte|how\s+does)\b|क्या (?:है|होता|होती)|मतलब|कैसे (?:होता|होती|करते)/i;
const HOW_OFTEN = /\b(kitni\s+baar|kitne\s+(?:din|baar|ghant\w*)|kitna\s+(?:time|samay)|hafte\s+me\w*|how\s+(?:often|long|many\s+times)|times\s+a\s+week)\b|कितनी बार|कितने (?:दिन|घंटे)|हफ्ते में/i;
const WHAT_NOW = /\b(kya\s+kar\w*|ab\s+kya|kahan\s+se\s+shuru|what\s+(?:to|should|do)|what\s+now|next\s+step)\b|क्या कर|अब क्या/i;
const TOLD = /\b(bola|boli|bol\s+diya|kaha|kah\s+diya|bataya|likha|shuru|start\w*|needs?|told|advised|said|padeg\w*)\b|बोला|कहा|बताया|शुरू|पड़ेग/i;
const PLACE_OR_COST = /\b(kahan|kaha(?!\s+hai)|where|hospital|aspatal|kharch\w*|cost|price|kitna\s+lag\w*|compare)\b|कहां|कहाँ|अस्पताल|खर्च/i;

const HIGH = /\b(badh\w*|bada\s+hua|zyada|jyada|high|increas\w*|raised|gone\s+up)\b|बढ़|ज़्यादा|ज्यादा/i;

type Text = Record<AssistantLang, string>;
export interface KidneyContext {
  /** Illness this chat is already about. */
  priorKey?: string;
  city?: string;
}

const KIDNEY_DOCTOR = { href: "/find-care?tab=doctors&specialty=Nephrology", labelEn: "Find a kidney doctor", labelHi: "किडनी के डॉक्टर खोजें" };
const PLACES = (city?: string) => ({ href: `/find-care?tab=hospitals&specialty=Nephrology&treatment=trt-10${city ? `&city=${encodeURIComponent(city)}` : ""}`, labelEn: "Hospitals for dialysis", labelHi: "डायलिसिस के अस्पताल" });
const COST = (city?: string) => ({ href: `/cost?view=real&treatment=trt-10${city ? `&city=${encodeURIComponent(city)}` : ""}`, labelEn: "Full cost with travel", labelHi: "आने-जाने सहित पूरा खर्च" });
const REPORT = { href: "/scan?mode=report", labelEn: "Read my report", labelHi: "मेरी रिपोर्ट समझें" };
const BOOK = { href: "/health/chronic-kidney-disease", labelEn: "Read more in Health Book", labelHi: "हेल्थ बुक में पढ़ें" };

const DANGER: Text = {
  en: "Breathlessness, chest pain, confusion or no urine at all: call 108 now.",
  hinglish: "Saans phoole, seene mein dard ho, uljhan ho ya peshab bilkul band ho jaye to abhi 108 par call kijiye.",
  hi: "सांस फूले, सीने में दर्द हो, उलझन हो या पेशाब बिल्कुल बंद हो जाए तो अभी 108 पर कॉल कीजिए।",
};

const WHAT_IS: Text = {
  en: "Dialysis is a machine doing the kidneys' work: it takes the blood out, cleans the waste and extra water, and sends it back. Most people need it about 3 times a week, 3 to 4 hours each time. It does not cure the kidneys, but people live and work on it for years. Going on time every time matters most.",
  hinglish: "Dialysis mein machine kidney ka kaam karti hai: khoon bahar nikalti hai, gandagi aur extra paani saaf karti hai, aur khoon wapas bhej deti hai. Zyada-tar logon ko hafte mein lagbhag 3 baar lagta hai, har baar 3 se 4 ghante. Isse kidney theek nahi hoti, par log iske saath saalon tak jeete aur kaam karte hain. Sabse zaroori hai har baar samay par jaana.",
  hi: "डायलिसिस में मशीन किडनी का काम करती है: खून बाहर निकालती है, गंदगी और अतिरिक्त पानी साफ करती है, और खून वापस भेज देती है। ज़्यादातर लोगों को हफ्ते में लगभग 3 बार लगता है, हर बार 3 से 4 घंटे। इससे किडनी ठीक नहीं होती, पर लोग इसके साथ सालों तक जीते और काम करते हैं। सबसे ज़रूरी है हर बार समय पर जाना।",
};

const HOW_OFTEN_TEXT: Text = {
  en: "Usually about 3 times a week, 3 to 4 hours each time. Your kidney doctor sets the exact number. Please do not skip a session to save money or travel: ask your district hospital for a centre near home.",
  hinglish: "Aam taur par hafte mein lagbhag 3 baar, har baar 3 se 4 ghante. Sahi ginti aapke kidney doctor batayenge. Paise ya safar bachane ke liye koi dialysis mat chhodiye: ghar ke paas ke centre ke liye apne zila aspatal mein poochhiye.",
  hi: "आम तौर पर हफ्ते में लगभग 3 बार, हर बार 3 से 4 घंटे। सही गिनती आपके किडनी डॉक्टर बताएंगे। पैसे या सफर बचाने के लिए कोई डायलिसिस मत छोड़िए: घर के पास के केंद्र के लिए अपने ज़िला अस्पताल में पूछिए।",
};

const FREE_TEXT: Text = {
  en: "Yes, it can be free. Try these two:\n• District hospital: dialysis is free for BPL families under the PM National Dialysis Programme. Take the ration or BPL card.\n• Ayushman card: listed hospitals can give dialysis without you paying first. Check at the Ayushman desk or on 14555.\n\nTravel and food are not covered, and they add up at 3 visits a week. I can show that cost too.",
  hinglish: "Haan, free ho sakta hai. Ye do jagah poochhiye:\n• Zila aspatal: PM National Dialysis Programme mein BPL parivar ke liye dialysis free hai. Ration ya BPL card saath le jaiye.\n• Ayushman card: listed hospital mein bina paise diye dialysis ho sakta hai. Ayushman desk ya 14555 par pakka kar lijiye.\n\nAana-jaana aur khana isme nahi aata, aur hafte mein 3 baar jaane par wo bahut ho jaata hai. Wo kharcha bhi main dikha sakta hoon.",
  hi: "हां, मुफ़्त हो सकता है। ये दो जगह पूछिए:\n• ज़िला अस्पताल: प्रधानमंत्री राष्ट्रीय डायलिसिस कार्यक्रम में बीपीएल परिवार के लिए डायलिसिस मुफ़्त है। राशन या बीपीएल कार्ड साथ ले जाइए।\n• आयुष्मान कार्ड: सूचीबद्ध अस्पताल में बिना पैसे दिए डायलिसिस हो सकता है। आयुष्मान डेस्क या 14555 पर पक्का कर लीजिए।\n\nआना-जाना और खाना इसमें नहीं आता, और हफ्ते में 3 बार जाने पर वह बहुत हो जाता है। वह खर्च भी मैं दिखा सकता हूं।",
};

const FIRST_STEPS: Text = {
  en: "That is hard news, but there is a clear way forward:\n1. See a kidney doctor (nephrologist) with all the reports. Ask how many sessions a week and when to start.\n2. Ask your own district hospital first. Dialysis there is free for BPL families, and near home you save the travel.\n3. Before choosing a hospital, see the full cost: bill, travel and food for the whole month.\n4. Never skip a session.\n\n",
  hinglish: "Sunkar ghabrahat hoti hai, par raasta saaf hai:\n1. Saari report lekar kidney doctor (nephrologist) se miliye. Poochhiye hafte mein kitni baar aur kab se shuru karna hai.\n2. Pehle apne zila aspatal mein poochhiye. Wahan BPL parivar ke liye dialysis free hai, aur ghar ke paas hone se aana-jaana bachta hai.\n3. Hospital chunne se pehle poora kharcha dekhiye: bill, aana-jaana aur khana, poore mahine ka.\n4. Koi dialysis mat chhodiye.\n\n",
  hi: "सुनकर घबराहट होती है, पर रास्ता साफ है:\n1. सारी रिपोर्ट लेकर किडनी डॉक्टर (नेफ्रोलॉजिस्ट) से मिलिए। पूछिए हफ्ते में कितनी बार और कब से शुरू करना है।\n2. पहले अपने ज़िला अस्पताल में पूछिए। वहां बीपीएल परिवार के लिए डायलिसिस मुफ़्त है, और घर के पास होने से आना-जाना बचता है।\n3. अस्पताल चुनने से पहले पूरा खर्च देखिए: बिल, आना-जाना और खाना, पूरे महीने का।\n4. कोई डायलिसिस मत छोड़िए।\n\n",
};

const SIGNS: Text = {
  en: "Swelling with less or foamy urine can be a sign that the kidneys need a check. Please see a doctor today, and ask about two simple tests: serum creatinine and a urine protein test. Do not take painkillers on your own until then. Only the tests can tell for sure.\n\n",
  hinglish: "Sujan ke saath peshab kam ya jhaagdar ho to kidney ki jaanch zaroori hai. Aaj hi doctor ko dikhaiye aur do aasan jaanch ke baare mein poochhiye: serum creatinine aur peshab mein protein. Tab tak dard ki dawai khud se mat lijiye. Pakka jaanch se hi pata chalega.\n\n",
  hi: "सूजन के साथ पेशाब कम या झागदार हो तो किडनी की जांच ज़रूरी है। आज ही डॉक्टर को दिखाइए और दो आसान जांच के बारे में पूछिए: सीरम क्रिएटिनिन और पेशाब में प्रोटीन। तब तक दर्द की दवा खुद से मत लीजिए। पक्का जांच से ही पता चलेगा।\n\n",
};

const SUGAR_SWELLING: Text = {
  en: "When someone has sugar or BP, swelling in the feet or face needs a kidney check. Please see a doctor in the next day or two, and ask about serum creatinine and a urine protein test. The heart and other things can cause swelling too, so let the doctor decide.\n\n",
  hinglish: "Sugar ya BP ke mareez mein pair ya chehre ki sujan ho to kidney ki jaanch karani chahiye. Ek-do din mein doctor ko dikhaiye, aur serum creatinine aur peshab mein protein ki jaanch ke baare mein poochhiye. Sujan dil ya kisi aur wajah se bhi ho sakti hai, isliye faisla doctor ko karne dijiye.\n\n",
  hi: "शुगर या बीपी के मरीज़ में पैर या चेहरे की सूजन हो तो किडनी की जांच करानी चाहिए। एक-दो दिन में डॉक्टर को दिखाइए, और सीरम क्रिएटिनिन और पेशाब में प्रोटीन की जांच के बारे में पूछिए। सूजन दिल या किसी और वजह से भी हो सकती है, इसलिए फैसला डॉक्टर को करने दीजिए।\n\n",
};

const CREATININE_HIGH: Text = {
  en: "When creatinine goes up, the kidneys may not be cleaning the blood well enough. Tell me the number on the report, for example \"creatinine 2.4\", and I will say how soon to see a doctor. The usual range is about 0.6 to 1.3 mg/dL. Please show a kidney doctor this week, and do not take painkillers on your own.\n\n",
  hinglish: "Creatinine badhne ka matlab hai ki shayad kidney khoon theek se saaf nahi kar pa rahi. Report par likha number bataiye, jaise \"creatinine 2.4\", main bataunga ki kitni jaldi doctor ko dikhana hai. Aam range lagbhag 0.6 se 1.3 mg/dL hai. Isi hafte kidney doctor ko dikhaiye, aur dard ki dawai khud se mat lijiye.\n\n",
  hi: "क्रिएटिनिन बढ़ने का मतलब है कि शायद किडनी खून ठीक से साफ नहीं कर पा रही। रिपोर्ट पर लिखा नंबर बताइए, जैसे \"क्रिएटिनिन 2.4\", मैं बताऊंगा कि कितनी जल्दी डॉक्टर को दिखाना है। आम रेंज लगभग 0.6 से 1.3 mg/dL है। इसी हफ्ते किडनी डॉक्टर को दिखाइए, और दर्द की दवा खुद से मत लीजिए।\n\n",
};

/** The creatinine number typed next to the word, in mg/dL. Dates, ages and prices are not read as one. */
function creatinineValue(text: string): number | null {
  if (!CREATININE.test(text)) return null;
  for (const m of text.matchAll(/(?<![\d.])(\d{1,2}(?:\.\d{1,2})?)(?![\d.])(?!\s*(?:din|day|saal|year|month|mahin|baje|hafte|week|%|दिन|साल|महीन|हफ्त))/gi)) {
    const v = Number(m[1]);
    if (v >= 0.2 && v <= 25) return v;
  }
  return null;
}

function creatinineAnswer(v: number, lang: AssistantLang): HealthAnswer {
  const t = (en: string, hinglish: string, hi: string) => ({ en, hinglish, hi })[lang];
  const links = [KIDNEY_DOCTOR, REPORT, BOOK];
  if (v <= 1.3) {
    return { links, reply: t(
      `Creatinine of ${v} is inside the usual lab range of about 0.6 to 1.3 mg/dL. Labs differ a little, so check the range printed on your report. If you have sugar or BP, get it checked once a year.`,
      `Creatinine ${v} aam range (lagbhag 0.6 se 1.3 mg/dL) ke andar hai. Har lab ki range thodi alag hoti hai, isliye report par chhapi range dekh lijiye. Sugar ya BP ho to saal mein ek baar jaanch karaiye.`,
      `क्रिएटिनिन ${v} आम रेंज (लगभग 0.6 से 1.3 mg/dL) के अंदर है। हर लैब की रेंज थोड़ी अलग होती है, इसलिए रिपोर्ट पर छपी रेंज देख लीजिए। शुगर या बीपी हो तो साल में एक बार जांच कराइए।`) };
  }
  // Same limit as the report reader calls critical (lib/referenceRanges.ts).
  const high = v >= 3;
  return { links, urgent: high, reply: `${t(
    `Creatinine of ${v} is ${high ? "much higher" : "higher"} than the usual lab range of about 0.6 to 1.3 mg/dL. It shows how well the kidneys clean the blood, and a high number means they need a check. Please see a kidney doctor (nephrologist) ${high ? "today or tomorrow" : "this week"} with this report and any older one. Do not take painkillers on your own. One number does not decide on dialysis: the doctor looks at all the tests.`,
    `Creatinine ${v} aam range (lagbhag 0.6 se 1.3 mg/dL) se ${high ? "bahut zyada" : "zyada"} hai. Isse pata chalta hai ki kidney khoon kitna saaf kar rahi hai, aur zyada hone ka matlab hai ki kidney ki jaanch zaroori hai. Ye report aur purani report lekar ${high ? "aaj ya kal hi" : "isi hafte"} kidney doctor (nephrologist) ko dikhaiye. Dard ki dawai khud se mat lijiye. Sirf ek number se dialysis tay nahi hota, doctor saari jaanch dekhte hain.`,
    `क्रिएटिनिन ${v} आम रेंज (लगभग 0.6 से 1.3 mg/dL) से ${high ? "बहुत ज़्यादा" : "ज़्यादा"} है। इससे पता चलता है कि किडनी खून कितना साफ कर रही है, और ज़्यादा होने का मतलब है कि किडनी की जांच ज़रूरी है। यह रिपोर्ट और पुरानी रिपोर्ट लेकर ${high ? "आज या कल ही" : "इसी हफ्ते"} किडनी डॉक्टर (नेफ्रोलॉजिस्ट) को दिखाइए। दर्द की दवा खुद से मत लीजिए। सिर्फ एक नंबर से डायलिसिस तय नहीं होता, डॉक्टर सारी जांच देखते हैं।`)}\n\n${DANGER[lang]}` };
}

export interface KidneyAnswer extends HealthAnswer {
  key: "kidney" | "dialysis";
}

export function answerKidney(text: string, lang: AssistantLang, ctx: KidneyContext = {}): KidneyAnswer | null {
  const value = creatinineValue(text);
  if (value !== null) return { key: "kidney", ...creatinineAnswer(value, lang) };

  if (CREATININE.test(text) && HIGH.test(text)) return { key: "kidney", reply: CREATININE_HIGH[lang] + DANGER[lang], links: [REPORT, KIDNEY_DOCTOR, BOOK] };

  if (SWELLING.test(text) && !DIALYSIS.test(text)) {
    if (LESS_URINE.test(text)) return { key: "kidney", urgent: true, reply: SIGNS[lang] + DANGER[lang], links: [KIDNEY_DOCTOR, REPORT, BOOK] };
    if (LIMBS.test(text) && SUGAR_BP.test(text)) return { key: "kidney", reply: SUGAR_SWELLING[lang] + DANGER[lang], links: [KIDNEY_DOCTOR, REPORT, BOOK] };
  }

  const names = DIALYSIS.test(text);
  if (!names && !(ctx.priorKey === "dialysis" && text.trim().split(/\s+/).length <= 8)) return null;
  const answer = (reply: string, links: HealthAnswer["links"]): KidneyAnswer => ({ key: "dialysis", reply, links });
  if (FREE.test(text)) return answer(FREE_TEXT[lang], [COST(ctx.city), PLACES(ctx.city)]);
  if (PLACE_OR_COST.test(text)) return null;
  if (HOW_OFTEN.test(text)) return answer(HOW_OFTEN_TEXT[lang], [COST(ctx.city), PLACES(ctx.city), BOOK]);
  if (WHAT_NOW.test(text) && (names || TOLD.test(text))) return answer(FIRST_STEPS[lang] + DANGER[lang], [PLACES(ctx.city), COST(ctx.city), KIDNEY_DOCTOR]);
  if (names && WHAT.test(text)) return answer(WHAT_IS[lang], [PLACES(ctx.city), COST(ctx.city), BOOK]);
  return null;
}
