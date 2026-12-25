/**
 * Companion layer: small talk + "how do I use this app?" guide.
 *
 * Runs locally (no cloud, no consent needed) AFTER the deterministic emergency / self-harm
 * checks and BEFORE the symptom-triage flow, so friendly or app questions get a real answer
 * instead of "Could you tell me a little more about what you mean?".
 *
 * It never names medicines or doses, never diagnoses, and only mentions helplines when the
 * safety engine says so or the user clearly asks for them.
 */
import { findAboutAnswer } from "./aboutAnswers";
import type { AssistantLang } from "./types";

export type CompanionKind =
  | "greeting"
  | "how_are_you"
  | "bot_feelings"
  | "identity"
  | "creator"
  | "joke"
  | "thanks"
  | "bye"
  | "bored"
  | "affection"
  | "insult"
  | "sad"
  | "stressed"
  | "out_of_scope"
  | "acknowledge"
  | "medicine_question"
  | "medicine_stop"
  | "app_guide"
  | "help_menu";

export interface CompanionLink {
  href: string;
  labelEn: string;
  labelHi: string;
}

export interface CompanionResult {
  kind: CompanionKind;
  /** Topic id for app-guide answers (e.g. "book_appointment"). */
  topic?: string;
  reply: string;
  links: CompanionLink[];
  suggestions: string[];
  /** True for pure chit-chat that free-form Gemini may rephrase more naturally. */
  geminiMayRephrase: boolean;
}

type L = AssistantLang;

function tr(lang: L, en: string, hinglish: string, hi: string): string {
  return lang === "hi" ? hi : lang === "hinglish" ? hinglish : en;
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function pick<T>(arr: T[], seed: string): T {
  return arr[hash(seed) % arr.length];
}

const has = (text: string, re: RegExp) => re.test(text);

/* ------------------------------------------------------------------ */
/* App knowledge base                                                  */
/* ------------------------------------------------------------------ */

interface GuideTopic {
  id: string;
  /** Matches when the user is clearly asking about this feature. */
  match: RegExp;
  /** If set, the message must also look like a question / request about the app. */
  needsHowCue?: boolean;
  en: string;
  hinglish: string;
  hi: string;
  links: CompanionLink[];
}

const HOW_CUE =
  /\b(how|where|what\s+is|what's|whats|can\s+i|could\s+i|do\s+you|help\s+me|kaise|kaisay|kahan|kaha|kya\s+hai|kya\s+hota|kya\s+main|kya\s+mai|batao|bataiye|samjhao|guide|explain|use|chahiye|karna\s+hai|karu|karoon|karun)\b|कैसे|कहाँ|कहां|क्या\s+है|बताओ|बताइए|\?/i;

export const APP_GUIDE: GuideTopic[] = [
  {
    id: "book_appointment",
    match:
      /\b(book|booking|schedule|fix|lena|leni|lu|loon|karwa\w*|chahiye)\b.{0,25}\b(appointment|apointment|appoinment|opd|slot|consult\w*)\b|\b(appointment|apointment|opd)\b.{0,25}\b(kaise|how|book|lena|leni|chahiye|karna)\b|अपॉइंटमेंट/i,
    en: "To book an appointment: open Find care, pick a partner hospital (marked with a Partner badge) and tap “Request appointment”. With Premium you can also get an instant online doctor call. Your saved appointments and reminders live under Appointments.",
    hinglish:
      "Appointment ke liye: Find care kholiye, koi partner hospital chuniye (uspe Partner badge hota hai) aur “Request appointment” dabaiye. Premium ho to aap turant online doctor se baat bhi kar sakte hain. Saare appointments aur reminders Appointments page par milenge.",
    hi: "अपॉइंटमेंट के लिए: Find care खोलें, कोई पार्टनर अस्पताल चुनें (उस पर Partner बैज होता है) और “Request appointment” दबाएँ। Premium होने पर आप तुरंत ऑनलाइन डॉक्टर से बात भी कर सकते हैं। आपके अपॉइंटमेंट और रिमाइंडर Appointments पेज पर मिलेंगे।",
    links: [
      { href: "/find-care?tab=hospitals&partner=1", labelEn: "Partner hospitals", labelHi: "पार्टनर अस्पताल" },
      { href: "/premium", labelEn: "Instant doctor (Premium)", labelHi: "तुरंत डॉक्टर (Premium)" },
      { href: "/appointments", labelEn: "My appointments", labelHi: "मेरे अपॉइंटमेंट" },
    ],
  },
  {
    id: "premium",
    match: /\b(premium|subscription|subscribe|plan|instant\s+(doctor|consult\w*|appointment)|online\s+doctor|video\s+(call|consult\w*)|doctor\s+se\s+(baat|call))\b|प्रीमियम/i,
    en: "SehatSaarthi Premium gives you 2 instant online doctor calls every month, a follow-up visit within 21 days for 39% of the first fee or less, and discounts, at partner hospitals that offer them. After 2 calls, calls join the queue. Free users can also request an online consult, but get a short call (about 5 minutes) and are queued after Premium requests. Premium here is a demo plan, so no real payment is taken.",
    hinglish:
      "SehatSaarthi Premium mein har mahine 2 baar aap turant online doctor se baat kar sakte hain. Jo partner hospital dete hain, wahan 21 din ke andar doctor ko dobara dikhane par pehli fees ka 39% ya usse kam lagta hai, aur discount bhi milta hai. 2 ke baad ki call queue mein aati hai. Free users bhi online consult request kar sakte hain, par unhe chhota call (lagbhag 5 minute) milta hai aur woh Premium requests ke baad queue mein aate hain. Abhi Premium demo plan hai, koi asli payment nahi liya jata.",
    hi: "SehatSaarthi Premium में हर महीने 2 बार आप तुरंत ऑनलाइन डॉक्टर से बात कर सकते हैं। जो पार्टनर अस्पताल देते हैं, वहाँ 21 दिन के अंदर डॉक्टर को दोबारा दिखाने पर पहली फ़ीस का 39% या उससे कम लगता है, और छूट भी मिलती है। 2 के बाद की कॉल कतार में आती है। फ्री उपयोगकर्ता भी ऑनलाइन परामर्श माँग सकते हैं, पर उन्हें छोटा कॉल (लगभग 5 मिनट) मिलता है और वे Premium के बाद कतार में आते हैं। अभी Premium डेमो प्लान है, कोई असली भुगतान नहीं लिया जाता।",
    links: [{ href: "/premium", labelEn: "See Premium", labelHi: "Premium देखें" }],
  },
  {
    id: "partner",
    match: /\b(partner|tie[\s-]?up|tieup|empanel\w*\s+with\s+you|list\s+my\s+hospital|hospital\s+(join|register)|join\s+as\s+(a\s+)?hospital|hospital\s+owner)\b|पार्टनर/i,
    en: "Partner hospitals have a tie-up with SehatSaarthi and pay a fixed monthly fee. Only partner hospitals take appointments through the app. They get their own dashboard, see patient requests you choose to share, and can contact our team. Hospitals can apply on the Partner page.",
    hinglish:
      "Partner hospitals ka SehatSaarthi ke saath tie-up hota hai aur woh fixed monthly fee dete hain. App se appointment sirf partner hospitals mein hota hai. Unka apna dashboard hota hai jahan woh wahi patient requests dekhte hain jo aap share karne ki ijazat dete ho, aur woh humari team se contact kar sakte hain. Hospital Partner page par apply kar sakte hain.",
    hi: "पार्टनर अस्पतालों का SehatSaarthi के साथ टाई-अप होता है और वे तय मासिक शुल्क देते हैं। ऐप से अपॉइंटमेंट सिर्फ पार्टनर अस्पतालों में होते हैं। उनका अपना डैशबोर्ड होता है जहाँ वे सिर्फ वही मरीज़ अनुरोध देखते हैं जिन्हें आप साझा करने की अनुमति देते हैं, और वे हमारी टीम से संपर्क कर सकते हैं।",
    links: [
      { href: "/partners", labelEn: "Partner with us", labelHi: "हमारे पार्टनर बनें" },
      { href: "/find-care?tab=hospitals&partner=1", labelEn: "Partner hospitals", labelHi: "पार्टनर अस्पताल" },
    ],
  },
  {
    id: "bill_check",
    match: /\b(bill|billing|overcharg\w*|zyada\s+paisa|invoice)\b|बिल/i,
    needsHowCue: true,
    en: "To check a hospital bill: open Scan → Hospital Bill Check, then take a photo, upload a PDF or paste the bill text. Everything is read on your phone. It flags lines that look high against our reference ranges, so you know what to ask the billing desk about.",
    hinglish:
      "Hospital bill check karne ke liye: Scan → Hospital Bill Check kholiye, bill ki photo lijiye, PDF upload kijiye ya text paste kijiye. Sab kuch aapke phone par hi padha jaata hai. Jo items zyada lagte hain woh highlight ho jaate hain, taaki aap billing desk se sawaal pooch sakein.",
    hi: "अस्पताल का बिल जांचने के लिए: Scan → Hospital Bill Check खोलें, बिल की फोटो लें, PDF अपलोड करें या टेक्स्ट पेस्ट करें। सब कुछ आपके फ़ोन पर ही पढ़ा जाता है। जो आइटम ज़्यादा लगते हैं वे हाइलाइट होते हैं, ताकि आप बिलिंग डेस्क से पूछ सकें।",
    links: [{ href: "/scan?mode=bill", labelEn: "Check a bill", labelHi: "बिल जांचें" }],
  },
  {
    id: "report",
    match: /\b(lab\s+report|blood\s+(test\s+)?report|test\s+report|report)\b|रिपोर्ट/i,
    needsHowCue: true,
    en: "To understand a lab report: open Scan → Medical Report and add a photo or PDF. I'll explain each value in simple words and show which ones are outside the normal range, so you know what to discuss with your doctor. I won't diagnose.",
    hinglish:
      "Lab report samajhne ke liye: Scan → Medical Report kholiye aur photo ya PDF daaliye. Har value simple bhasha mein samjhayi jaayegi aur dikhaya jaayega kaunsi normal range se bahar hai, taaki aap doctor se baat kar sakein. Diagnosis nahi diya jaata.",
    hi: "लैब रिपोर्ट समझने के लिए: Scan → Medical Report खोलें और फोटो या PDF डालें। हर मान को आसान भाषा में समझाया जाएगा और बताया जाएगा कौन-सा सामान्य सीमा से बाहर है, ताकि आप डॉक्टर से बात कर सकें। निदान नहीं दिया जाता।",
    links: [{ href: "/scan?mode=report", labelEn: "Read a report", labelHi: "रिपोर्ट पढ़ें" }],
  },
  {
    id: "asli_kharcha",
    match: /\b(asli\s+kharcha|asli\s+kharch|real\s+cost|out[\s-]of[\s-]pocket|sticker\s+price)\b|असली\s*खर्च/i,
    en: "Asli Kharcha shows what you are likely to actually pay, not just the hospital's sticker price. It takes off Ayushman / PM-JAY or insurance cover and adds travel and the attendant's food and stay. Open Cost and choose the Real cost view.",
    hinglish:
      "Asli Kharcha batata hai ki aapko asal mein kitna dena padega, sirf hospital ka sticker price nahi. Ayushman / PM-JAY ya insurance cover kam karta hai, aur travel aur saath rehne wale ke khane-rehne ka kharcha jodta hai. Cost page par Real cost view chuniye.",
    hi: "असली खर्च बताता है कि आपको असल में कितना देना पड़ेगा, सिर्फ अस्पताल की स्टिकर कीमत नहीं। आयुष्मान / PM-JAY या बीमा कवर घटाता है और यात्रा और साथ रहने वाले के खाने-रहने का खर्च जोड़ता है। Cost पेज पर Real cost व्यू चुनें।",
    links: [{ href: "/cost?view=real", labelEn: "Open Asli Kharcha", labelHi: "असली खर्च खोलें" }],
  },
  {
    id: "cost_estimate",
    match: /\b(cost|kharcha|kharch|price|charges|kitna\s+paisa|kitne\s+ka|kitna\s+lagega|estimate)\b|खर्च|कीमत/i,
    needsHowCue: true,
    en: "Open Cost, choose the treatment, your city, the hospital type and the room type. You'll get a likely price range with a breakdown, and Asli Kharcha then shows what you would actually pay after schemes. These are modeled estimates, not quotes, so always confirm with the hospital.",
    hinglish:
      "Cost page kholiye, treatment, apna shehar, hospital type aur room chuniye. Aapko ek anumaanit price range aur break-up milega, aur Asli Kharcha dikhayega ki schemes ke baad aapko asal mein kitna dena hoga. Yeh modeled estimates hain, quote nahi, isliye hospital se confirm zaroor karein.",
    hi: "Cost पेज खोलें, इलाज, अपना शहर, अस्पताल का प्रकार और कमरा चुनें। आपको अनुमानित कीमत की सीमा और विवरण मिलेगा, और असली खर्च दिखाएगा कि योजनाओं के बाद आपको असल में कितना देना होगा। ये मॉडल अनुमान हैं, कोटेशन नहीं, इसलिए अस्पताल से पुष्टि ज़रूर करें।",
    links: [{ href: "/cost", labelEn: "Estimate cost", labelHi: "खर्च का अनुमान" }],
  },
  {
    id: "compare",
    match: /\b(compare|comparison|tulna|which\s+hospital\s+is\s+(better|best)|best\s+hospital)\b|तुलना/i,
    en: "Compare lets you put hospitals side by side on cost, distance and quality, and you choose what matters most to you. Add hospitals from Find care, then open Compare.",
    hinglish:
      "Compare mein aap hospitals ko cost, doori aur quality par saath-saath dekh sakte hain, aur aap tay karte hain ki aapke liye kya zyada zaroori hai. Find care se hospitals add kijiye, phir Compare kholiye.",
    hi: "Compare में आप अस्पतालों को खर्च, दूरी और गुणवत्ता पर साथ-साथ देख सकते हैं, और आप तय करते हैं कि आपके लिए क्या ज़्यादा ज़रूरी है।",
    links: [{ href: "/compare", labelEn: "Compare hospitals", labelHi: "अस्पताल तुलना" }],
  },
  {
    id: "find_care",
    match:
      /\b(hospital|hospitals|doctor|doctors|clinic|aspatal|daktar)\b.{0,20}\b(near|nearby|nearest|paas|pass|nazdeek|najdeek|around|find|dhundh\w*|kahan|kaha|search)\b|\b(find|search|dhundh\w*|nearest|nearby|near|paas|pass|nazdeek|najdeek|aas\s*paas)\b.{0,20}\b(hospital|hospitals|doctor|doctors|clinic|aspatal)\b|पास\s+(का|के)?\s*अस्पताल|नज़दीकी/i,
    en: "Open Find care to see hospitals and doctors near you on a map. You can filter by specialty, emergency, ICU, Ayushman and more. Partner hospitals can take appointments through the app.",
    hinglish:
      "Find care kholiye, wahan map par aapke paas ke hospitals aur doctors dikhenge. Specialty, emergency, ICU, Ayushman wagairah se filter kar sakte hain. Partner hospitals mein app se appointment bhi ho jaata hai.",
    hi: "Find care खोलें, वहाँ नक्शे पर आपके पास के अस्पताल और डॉक्टर दिखेंगे। विशेषज्ञता, इमरजेंसी, ICU, आयुष्मान आदि से फ़िल्टर कर सकते हैं।",
    links: [{ href: "/find-care", labelEn: "Find care", labelHi: "देखभाल खोजें" }],
  },
  {
    id: "sign_in",
    match: /\b(sign\s*in|signin|log\s*in|login|sign\s*up|signup|register|account|password)\b|लॉगिन|साइन\s*इन/i,
    en: "Use the Sign in button at the top right. Patients can use most of the app without an account. Signing in lets you keep appointments across devices. Hospitals and admins sign in from the same window using their own tabs.",
    hinglish:
      "Upar right mein Sign in button dabaiye. Patients bina account ke bhi zyaadatar app use kar sakte hain. Sign in karne se aapke appointments sab devices par rehte hain. Hospital aur admin bhi usi window ke apne tab se sign in karte hain.",
    hi: "ऊपर दाईं ओर Sign in बटन दबाएँ। मरीज़ बिना अकाउंट के भी ज़्यादातर ऐप इस्तेमाल कर सकते हैं। साइन इन करने से आपके अपॉइंटमेंट सभी डिवाइस पर रहते हैं।",
    links: [{ href: "/login", labelEn: "Sign in", labelHi: "साइन इन" }],
  },
  {
    id: "language",
    match: /\b(language|bhasha|hindi\s+mein|in\s+hindi|english\s+mein|change\s+language)\b|भाषा|हिंदी\s+में/i,
    en: "Tap the globe or language button at the top to switch between English and Hindi. You can also simply write to me in Hindi or Hinglish and I'll reply the same way.",
    hinglish:
      "Upar globe / language button dabakar English aur Hindi mein badal sakte hain. Aap mujhse seedha Hindi ya Hinglish mein bhi baat kar sakte hain, main usi mein jawab dunga.",
    hi: "ऊपर भाषा बटन दबाकर अंग्रेज़ी और हिंदी के बीच बदल सकते हैं। आप मुझसे सीधे हिंदी या हिंग्लिश में भी बात कर सकते हैं।",
    links: [],
  },
  {
    id: "privacy",
    match: /\b(privacy|private|data\s+(safe|secure|share\w*)|my\s+data|is\s+it\s+safe|meri\s+jankari|data\s+kahan)\b|गोपनीयता|डेटा/i,
    en: "Your health notes and appointments stay on your device unless you sign in. I only send a message to the cloud AI if you turn Smart replies on, and phone numbers and emails are removed first. A hospital only sees your details when you tick “share with hospital” on a request.",
    hinglish:
      "Aapke health notes aur appointments aapke device par hi rehte hain jab tak aap sign in na karein. Cloud AI ko message tabhi jaata hai jab aap Smart replies on karte hain, aur phone number / email pehle hata diye jaate hain. Hospital ko aapki details tabhi milti hain jab aap request par “hospital ke saath share karein” tick karte hain.",
    hi: "आपके स्वास्थ्य नोट और अपॉइंटमेंट आपके डिवाइस पर ही रहते हैं जब तक आप साइन इन न करें। क्लाउड AI को संदेश तभी जाता है जब आप Smart replies चालू करें, और फ़ोन नंबर / ईमेल पहले हटा दिए जाते हैं। अस्पताल को आपकी जानकारी तभी मिलती है जब आप अनुरोध पर “अस्पताल के साथ साझा करें” चुनते हैं।",
    links: [{ href: "/trust", labelEn: "Trust & privacy", labelHi: "विश्वास और गोपनीयता" }],
  },
  {
    id: "emergency_info",
    match: /\b(emergency\s+(number|no|helpline|contact)|ambulance\s+(number|no)|108|112|helpline\s+number)\b/i,
    en: "In an emergency call 108 for an ambulance or 112 for any emergency. For mental-health support call Tele-MANAS on 14416, free and 24x7. The red Emergency button at the top shows the nearest emergency hospitals.",
    hinglish:
      "Emergency mein ambulance ke liye 108 ya kisi bhi emergency ke liye 112 call kariye. Mann ki pareshani ke liye Tele-MANAS 14416 (free, 24x7). Upar laal Emergency button se nazdeek ke emergency hospitals dikhte hain.",
    hi: "आपातकाल में एम्बुलेंस के लिए 108 या किसी भी आपात स्थिति के लिए 112 पर कॉल करें। मानसिक स्वास्थ्य सहायता के लिए Tele-MANAS 14416 (निःशुल्क, 24x7)।",
    links: [{ href: "/emergency", labelEn: "Emergency", labelHi: "आपातकाल" }],
  },
  {
    id: "library",
    match: /\b(health\s+library|condition\s+info|learn\s+about|bmi|due\s+date|pregnancy\s+calculator)\b/i,
    en: "The Health Library explains common conditions in simple words, and Tools has a BMI calculator and a pregnancy due-date calculator. Both are in the ⋮ More menu under Learn.",
    hinglish:
      "Health Library mein aam bimariyon ki jaankari simple bhasha mein hai, aur Tools mein BMI aur pregnancy due-date calculator hain. Dono ⋮ More menu ke Learn mein milenge.",
    hi: "स्वास्थ्य कोश में आम बीमारियों की जानकारी आसान भाषा में है, और Tools में BMI और गर्भावस्था की तारीख़ का कैलकुलेटर है।",
    links: [
      { href: "/health", labelEn: "Health Library", labelHi: "स्वास्थ्य कोश" },
      { href: "/tools", labelEn: "Health tools", labelHi: "स्वास्थ्य टूल" },
    ],
  },
  {
    id: "insights",
    match: /\b(insights|city\s+report|city\s+insights|district\s+data)\b/i,
    en: "City Insights shows, for each town in Madhya Pradesh, how many hospitals are mapped, how far the nearest ICU, CT scan or blood bank is, and typical price levels.",
    hinglish:
      "City Insights mein MP ke har shehar ke liye dikhta hai ki kitne hospitals map hue hain, sabse nazdeek ICU, CT scan ya blood bank kitni door hai, aur aam taur par kitna kharcha hota hai.",
    hi: "City Insights में मध्य प्रदेश के हर शहर के लिए दिखता है कि कितने अस्पताल मैप हैं, नज़दीकी ICU, CT स्कैन या ब्लड बैंक कितनी दूर है, और आम कीमतें।",
    links: [{ href: "/insights", labelEn: "City Insights", labelHi: "शहर अंतर्दृष्टि" }],
  },
];

const CAPABILITIES_RE =
  /\b(what\s+(can|do)\s+you\s+do|what\s+can\s+(this|the)\s+app\s+do|what\s+is\s+(this|sehat\s*saarthi)|how\s+(does|do)\s+(this|the)\s+app\s+work|features|help\s*$|^help\b|tum\s+kya\s+kar\s+sakte|aap\s+kya\s+kar\s+sakte|ye\s+app\s+kya|is\s+app\s+(mein|me)\s+kya|kya\s+kya\s+kar\s+sakte|madad\s+karo|guide\s+karo|menu)\b|क्या\s+कर\s+सकते/i;

/* ------------------------------------------------------------------ */
/* Small talk                                                          */
/* ------------------------------------------------------------------ */

const RE = {
  greeting: /^\s*(hi+|hii+|hello+|hey+|hlo|helo|namaste|namaskar|namaskaar|good\s+(morning|afternoon|evening)|ram\s+ram|salaam|salam|yo|sup)\b[\s!.,]*$|^\s*(नमस्ते|नमस्कार|हेलो)\s*[!.।]*$/i,
  howAreYou:
    /\b(how\s+are\s+(you|u)|how\s*r\s*u|how('|\s+i)?s\s+it\s+going|how\s+(is|was)\s+your\s+day|kaise\s+ho|kaisi\s+ho|kaise\s+hain|kya\s+haal|kya\s+hal|kaisa\s+chal|sab\s+theek|what'?s\s+up|wassup)\b|कैसे\s+हो|कैसे\s+हैं|क्या\s+हाल/i,
  botFeelings:
    /\b(are\s+(you|u)\s+(happy|sad|ok|okay|fine|angry|tired|bored|lonely|alive|real|human|a\s+(bot|robot|human|machine|ai)|an\s+ai)|do\s+(you|u)\s+(have\s+feelings|feel|get\s+tired|sleep|eat|dream|love\s+me|like\s+me|miss\s+me)|kya\s+tum\s+mujhse\s+pyaar|tum\s+khush|aap\s+khush|khush\s+ho|tum\s+(insaan|robot|bot)|kya\s+tum\s+(insaan|robot|bot|ai)|tumhe\s+(dukh|gussa|neend))\b|खुश\s+हो|क्या\s+तुम\s+(इंसान|रोबोट)/i,
  identity:
    /\b(who\s+are\s+(you|u)|what\s+(is|'s)\s+your\s+name|your\s+name|what\s+are\s+you|tum\s+kaun|aap\s+kaun|tumhara\s+naam|aapka\s+naam|tera\s+naam|introduce\s+yourself)\b|तुम\s+कौन|आप\s+कौन|तुम्हारा\s+नाम|आपका\s+नाम/i,
  creator: /\b(who\s+(made|created|built|developed|owns)\s+(you|u|this)|kisne\s+banaya|kisne\s+bnaya|tumhe\s+kisne|who\s+is\s+your\s+(creator|owner|developer))\b|किसने\s+बनाया/i,
  joke: /\b(joke|jokes|chutkula|chutkule|make\s+me\s+laugh|hasao|hansao|something\s+funny|funny\s+baat)\b|चुटकुला/i,
  thanks: /\b(thank|thanks|thanku|thank\s+you|thx|tysm|shukriya|shukria|dhanyavad|dhanyawad|dhanyavaad|meherbani)\b|धन्यवाद|शुक्रिया/i,
  bye: /^\s*(bye+|goodbye|good\s+night|gn|see\s+(you|ya)|tata|alvida|chalta\s+(hu|hoon)|chalti\s+(hu|hoon)|ok\s+bye|phir\s+milte)\b|अलविदा|शुभ\s+रात्रि/i,
  bored: /\b(bored|boring|bore\s+(ho|hu|lag)|boriyat|kuch\s+baat\s+karo|baat\s+karo\s+mujhse|talk\s+to\s+me|let'?s\s+chat|time\s+pass|timepass)\b|बोर/i,
  affection:
    /\b(i\s+(love|like)\s+(you|u)|love\s+(you|u)|you('re|\s+are)\s+(good|great|nice|smart|awesome|amazing|the\s+best|cute|sweet)|good\s+(bot|job)|well\s+done|pyaar|tum\s+acche\s+ho|aap\s+acche\s+ho|bahut\s+badhiya|mast\s+ho)\b|प्यार|अच्छे\s+हो/i,
  insult:
    /\b(stupid|useless|dumb|idiot|bakwas|bekaar|bekar|faltu|pagal|worst|you\s+suck|not\s+helpful|bad\s+bot|kuch\s+nahi\s+aata|samajh\s+nahi\s+aata\s+tumhe)\b|बेकार|बकवास/i,
  sad: /\b(i('m|\s+am)\s+(sad|upset|unhappy|lonely|feeling\s+low|down|heartbroken)|feeling\s+(sad|low|lonely|down|empty)|udaas|udas|dukhi|akela|akeli|mann\s+nahi\s+lag|dil\s+toot|rona\s+aa\s+raha)\b|उदास|दुखी|अकेला|अकेली/i,
  stressed:
    /\b(stress\w*|tension|anxious|anxiety|worried|worry|ghabrahat|chinta|pareshan|overthink\w*|exam\s+(pressure|stress))\b|तनाव|चिंता|परेशान/i,
  strongDistress: /\b(depress\w*|hopeless|worthless|can'?t\s+(cope|go\s+on|take\s+it)|for\s+(weeks|months)|panic\s+attack|haar\s+gaya|koi\s+umeed\s+nahi)\b|निराश/i,
  outOfScope:
    /\b(weather|mausam|temperature\s+today|rain\s+today|cricket|match|ipl|score|movie|film|song|gaana|news|khabar|politics|election|stock|share\s+market|bitcoin|crypto|recipe|math|homework|capital\s+of|who\s+won|kaun\s+jeeta)\b|मौसम|क्रिकेट|फिल्म|खबर/i,
  acknowledge: /^\s*(ok+|okay|okk+|k|kk|hmm+|hm+|achha|acha|accha|theek\s+hai|thik\s+hai|ji|haan|han|nice|cool|great|good|wow|sahi|sahi\s+hai|done)\s*[.!]*$/i,
  medicineAsk:
    /\b(paracetamol|crocin|dolo|calpol|ibuprofen|combiflam|aspirin|disprin|antibiotic\w*|painkiller\w*|medicine|medicines|tablet|tablets|goli|dawai|dawa|syrup|capsule|dose|dosage|kaunsi\s+dawai|which\s+medicine)\b|दवा|दवाई|गोली/i,
};

function guideReply(topic: GuideTopic, lang: L): CompanionResult {
  return {
    kind: "app_guide",
    topic: topic.id,
    reply: tr(lang, topic.en, topic.hinglish, topic.hi),
    links: topic.links,
    suggestions: [],
    geminiMayRephrase: false,
  };
}

export function helpMenu(lang: L): CompanionResult {
  return {
    kind: "help_menu",
    reply: tr(
      lang,
      "I'm Saarthi, your health guide in this app. I can chat with you, help you work out which doctor or department to see for a symptom, estimate treatment costs and your real out-of-pocket cost, find hospitals near you, check a hospital bill or explain a lab report, and help you book with partner hospitals. What would you like to do?",
      "Main Saarthi hoon, is app mein aapka health guide. Main aapse baat kar sakta hoon, symptom ke hisaab se sahi doctor ya department bata sakta hoon, ilaaj ka kharcha aur asli kharcha (out-of-pocket) bata sakta hoon, paas ke hospital dhundh sakta hoon, hospital bill check aur lab report samjha sakta hoon, aur partner hospitals mein appointment mein madad kar sakta hoon. Kya karna chahenge?",
      "मैं सारथी हूँ, इस ऐप में आपका स्वास्थ्य गाइड। मैं आपसे बात कर सकता हूँ, लक्षण के हिसाब से सही डॉक्टर या विभाग बता सकता हूँ, इलाज का खर्च और असली खर्च बता सकता हूँ, पास के अस्पताल ढूँढ सकता हूँ, बिल जांच और लैब रिपोर्ट समझा सकता हूँ, और पार्टनर अस्पतालों में अपॉइंटमेंट में मदद कर सकता हूँ। क्या करना चाहेंगे?"
    ),
    links: [
      { href: "/assistant", labelEn: "Health Check", labelHi: "स्वास्थ्य जांच" },
      { href: "/cost?view=real", labelEn: "Asli Kharcha", labelHi: "असली खर्च" },
      { href: "/find-care", labelEn: "Find care", labelHi: "देखभाल खोजें" },
      { href: "/scan?mode=bill", labelEn: "Check a bill", labelHi: "बिल जांचें" },
    ],
    suggestions: suggestionChips(lang),
    geminiMayRephrase: false,
  };
}

export function suggestionChips(lang: L): string[] {
  return lang === "hi"
    ? ["मुझे 2 दिन से बुखार है", "घुटने के ऑपरेशन का खर्च?", "अपॉइंटमेंट कैसे लें?", "Premium क्या है?"]
    : lang === "hinglish"
      ? ["Mujhe 2 din se bukhar hai", "Knee replacement ka kharcha?", "Appointment kaise lein?", "Premium kya hai?"]
      : ["I've had a fever for 2 days", "Knee replacement cost?", "How do I book an appointment?", "What is Premium?"];
}

function smallTalk(kind: CompanionKind, lang: L, seed: string, opts: { strongDistress?: boolean }): CompanionResult {
  const mk = (reply: string, suggestions: string[] = [], links: CompanionLink[] = []): CompanionResult => ({
    kind,
    reply,
    links,
    suggestions,
    // Keep the exact local wording (with the helpline) for strong distress.
    geminiMayRephrase: kind !== "medicine_question" && !opts.strongDistress,
  });
  switch (kind) {
    case "greeting":
      return mk(
        pick(
          [
            tr(lang, "Hi! I'm Saarthi 👋 How are you doing today?", "Hi! Main Saarthi hoon 👋 Aaj aap kaise ho?", "नमस्ते! मैं सारथी हूँ 👋 आज आप कैसे हैं?"),
            tr(lang, "Hello! Good to see you. What's on your mind today: a health question, costs, or just a chat?", "Hello! Aapse milkar accha laga. Aaj kya baat karni hai: health, kharcha, ya bas gup-shup?", "नमस्ते! आपसे मिलकर अच्छा लगा। आज क्या बात करनी है: सेहत, खर्च, या बस बातचीत?"),
          ],
          seed
        ),
        suggestionChips(lang)
      );
    case "how_are_you":
      return mk(
        pick(
          [
            tr(lang, "I'm doing well, thanks for asking! 😊 How about you, how's your day going?", "Main badhiya hoon, poochne ke liye shukriya! 😊 Aap batao, aapka din kaisa ja raha hai?", "मैं बढ़िया हूँ, पूछने के लिए शुक्रिया! 😊 आप बताइए, आपका दिन कैसा जा रहा है?"),
            tr(lang, "All good on my side, always happy to chat! How are you feeling today?", "Meri taraf sab badhiya, baat karke hamesha accha lagta hai! Aap aaj kaisa feel kar rahe ho?", "मेरी तरफ़ सब बढ़िया, बात करके हमेशा अच्छा लगता है! आप आज कैसा महसूस कर रहे हैं?"),
          ],
          seed
        )
      );
    case "bot_feelings":
      return mk(
        pick(
          [
            tr(lang, "I'm an AI, so I don't have feelings the way you do. But if I could pick one, chatting with you would make me happy 😊 How are *you* feeling?", "Main ek AI hoon, toh insaano jaisi feelings nahi hain. Par agar hoti, toh aapse baat karke main khush hi hota 😊 Aap batao, aap kaise feel kar rahe ho?", "मैं एक AI हूँ, इसलिए इंसानों जैसी भावनाएँ नहीं हैं। पर अगर होतीं, तो आपसे बात करके मैं खुश ही होता 😊 आप बताइए, आप कैसा महसूस कर रहे हैं?"),
            tr(lang, "Honestly? I'm a computer program, so no real moods here. Still, a good conversation is the closest thing I have to a happy day! What about you?", "Sach kahun toh main computer program hoon, mood nahi hota. Phir bhi acchi baatcheet mere liye khushi jaisi hi hai! Aapka kya haal hai?", "सच कहूँ तो मैं कंप्यूटर प्रोग्राम हूँ, मूड नहीं होता। फिर भी अच्छी बातचीत मेरे लिए खुशी जैसी ही है! आपका क्या हाल है?"),
          ],
          seed
        )
      );
    case "identity":
      return mk(
        tr(lang, "I'm Saarthi, the AI guide inside SehatSaarthi. I'm not a doctor, but I can chat with you, help you work out which doctor to see, explain costs, find hospitals and show you around the app. What would you like to do?", "Main Saarthi hoon, SehatSaarthi ka AI guide. Main doctor nahi hoon, par aapse baat kar sakta hoon, sahi doctor chunne mein madad, kharcha samjhana, hospital dhundhna aur app chalana sikha sakta hoon. Kya karna chahenge?", "मैं सारथी हूँ, SehatSaarthi का AI गाइड। मैं डॉक्टर नहीं हूँ, पर बात कर सकता हूँ, सही डॉक्टर चुनने में मदद, खर्च समझाना, अस्पताल ढूँढना और ऐप चलाना सिखा सकता हूँ। क्या करना चाहेंगे?"),
        suggestionChips(lang)
      );
    case "creator":
      return mk(
        tr(lang, "I was built by the SehatSaarthi team to help families in Tier 2 and Tier 3 India find the right hospital at the right cost. Under the hood I use safety rules, plus Google's Gemini when you turn on Smart replies.", "Mujhe SehatSaarthi team ne banaya hai, taaki Tier 2 / Tier 3 shehron ke parivaar sahi hospital sahi kharche mein dhundh sakein. Andar safety rules hain, aur Smart replies on karne par Google ka Gemini bhi.", "मुझे SehatSaarthi टीम ने बनाया है, ताकि छोटे शहरों के परिवार सही अस्पताल सही खर्च में ढूँढ सकें। अंदर सुरक्षा नियम हैं, और Smart replies चालू करने पर Google का Gemini भी।")
      );
    case "joke":
      return mk(
        pick(
          [
            tr(lang, "Why did the doctor carry a red pen? In case they needed to draw blood 😄", "Doctor laal pen kyun rakhta hai? Kya pata kab blood draw karna pad jaaye 😄", "डॉक्टर लाल पेन क्यों रखते हैं? क्या पता कब ब्लड ड्रॉ करना पड़ जाए 😄"),
            tr(lang, "Patient: “Doctor, I keep seeing the future!” Doctor: “Since when?” Patient: “Next Tuesday.” 😄", "Patient: “Doctor sahab, mujhe bhavishya dikhta hai!” Doctor: “Kab se?” Patient: “Agle mangalvaar se.” 😄", "मरीज़: “डॉक्टर साहब, मुझे भविष्य दिखता है!” डॉक्टर: “कब से?” मरीज़: “अगले मंगलवार से।” 😄"),
            tr(lang, "I told my friend to drink more water. Now they keep sending me “well” wishes 😄", "Pappu se doctor ne kaha roz walk karo. Ek hafte baad phone aaya: “Doctor sahab, main 70 km door pahunch gaya, ab wapas kaise aaun?” 😄", "डॉक्टर ने पप्पू से कहा रोज़ टहलो। हफ़्ते बाद फ़ोन आया: “डॉक्टर साहब, 70 किलोमीटर दूर आ गया, अब वापस कैसे आऊँ?” 😄"),
          ],
          seed
        )
      );
    case "thanks":
      return mk(
        pick(
          [
            tr(lang, "You're welcome! 😊 Anything else I can help with?", "Koi baat nahi! 😊 Aur kuch madad chahiye?", "कोई बात नहीं! 😊 और कुछ मदद चाहिए?"),
            tr(lang, "Happy to help! Take care.", "Madad karke accha laga! Apna khayal rakhiye.", "मदद करके अच्छा लगा! अपना ख़याल रखिए।"),
          ],
          seed
        )
      );
    case "bye":
      return mk(tr(lang, "Take care! I'm here whenever you need me 👋", "Apna khayal rakhna! Jab zaroorat ho, main yahin hoon 👋", "अपना ख़याल रखिए! जब ज़रूरत हो, मैं यहीं हूँ 👋"));
    case "bored":
      return mk(
        tr(lang, "Let's fix that! Want a quick health fact, a joke, or shall I show you something useful in the app, like how much a common surgery really costs in your city?", "Chalo bore hona band karte hain! Ek health fact sunoge, ek chutkula, ya app ki koi kaam ki cheez dikhaun, jaise aapke shehar mein koi operation asal mein kitne ka padta hai?", "चलो बोरियत दूर करते हैं! एक सेहत की बात सुनेंगे, एक चुटकुला, या ऐप की कोई काम की चीज़ दिखाऊँ?"),
        lang === "en" ? ["Tell me a joke", "Health fact", "What can you do?"] : ["Ek joke sunao", "Health fact batao", "Tum kya kar sakte ho?"]
      );
    case "affection":
      return mk(
        pick(
          [
            tr(lang, "Aww, that's kind of you! 😊 I'm always here to help.", "Aww, bahut meetha! 😊 Main hamesha madad ke liye yahin hoon.", "अरे, बहुत प्यारी बात! 😊 मैं हमेशा मदद के लिए यहीं हूँ।"),
            tr(lang, "Thank you, that made my day (or at least my code!) 😄", "Shukriya, aapne mera din bana diya (ya kam se kam mera code!) 😄", "शुक्रिया, आपने मेरा दिन बना दिया 😄"),
          ],
          seed
        )
      );
    case "insult":
      return mk(
        tr(lang, "Sorry I let you down 😔 Tell me what you were trying to do and I'll try a better answer, or tap one of the options below.", "Maaf kijiye, jawab accha nahi laga 😔 Batao aap kya karna chahte the, main behtar koshish karta hoon, ya neeche koi option chuno.", "माफ़ कीजिए, जवाब अच्छा नहीं लगा 😔 बताइए आप क्या करना चाहते थे, मैं बेहतर कोशिश करूँगा।"),
        suggestionChips(lang)
      );
    case "sad":
      return mk(
        opts.strongDistress
          ? tr(lang, "I'm really sorry you're going through this. You don't have to carry it alone. Would you like to tell me what's been happening? If it ever feels like too much, Tele-MANAS (14416) is free, confidential and open 24x7.", "Mujhe sach mein afsos hai ki aap yeh sab jhel rahe ho. Akele mat sahiye. Kya batana chahoge kya ho raha hai? Agar kabhi bahut bhaari lage, Tele-MANAS (14416) free aur 24x7 hai.", "मुझे सच में अफ़सोस है कि आप यह सब झेल रहे हैं। अकेले मत सहिए। क्या बताना चाहेंगे क्या हो रहा है? अगर कभी बहुत भारी लगे, Tele-MANAS (14416) निःशुल्क और 24x7 है।")
          : pick(
              [
                tr(lang, "I'm sorry you're feeling down 💙 Do you want to talk about what happened? I'm listening.", "Sun ke bura laga ki aap udaas ho 💙 Kya hua, batana chahoge? Main sun raha hoon.", "सुनकर बुरा लगा कि आप उदास हैं 💙 क्या हुआ, बताना चाहेंगे? मैं सुन रहा हूँ।"),
                tr(lang, "That sounds hard. Some days are just heavy. What's been on your mind?", "Lagta hai din bhaari hai. Kabhi kabhi aisa hota hai. Mann mein kya chal raha hai?", "लगता है दिन भारी है। कभी-कभी ऐसा होता है। मन में क्या चल रहा है?"),
              ],
              seed
            )
      );
    case "stressed":
      return mk(
        opts.strongDistress
          ? tr(lang, "That sounds really tough, and I'm glad you said it. Can you tell me a bit more about what's been going on? Talking to a counsellor can help too: Tele-MANAS (14416) is free and 24x7.", "Yeh sach mein mushkil lag raha hai, accha kiya jo bataya. Thoda aur batao kya chal raha hai? Counsellor se baat karna bhi madad karta hai: Tele-MANAS (14416) free aur 24x7.", "यह सच में मुश्किल लग रहा है, अच्छा किया जो बताया। थोड़ा और बताइए क्या चल रहा है?")
          : tr(lang, "Stress can really wear you down. Want to tell me what's causing it? Sometimes just naming it helps. A slow breath in for 4 and out for 6, a few times, can also calm things a little.", "Tension sach mein thaka deti hai. Batao kis baat ki tension hai? Kabhi kabhi bol dene se hi halka lagta hai. 4 tak saans andar, 6 tak bahar, kuch baar karke dekho, thoda sukoon milega.", "तनाव सच में थका देता है। बताइए किस बात का तनाव है? कभी-कभी कह देने से ही हल्का लगता है। 4 तक साँस अंदर, 6 तक बाहर, कुछ बार करके देखिए।")
      );
    case "out_of_scope":
      return mk(
        tr(lang, "I can't check live news, weather or scores, sorry! I'm best at health and hospital questions, but I'm happy to chat. Anything health-related I can help with today?", "Live news, mausam ya score main check nahi kar sakta, maaf kijiye! Main health aur hospital ke sawaalon mein sabse accha hoon, par baat karne mein koi dikkat nahi. Aaj health se juda kuch poochna hai?", "मैं लाइव ख़बरें, मौसम या स्कोर नहीं देख सकता, माफ़ कीजिए! मैं सेहत और अस्पताल के सवालों में सबसे अच्छा हूँ, पर बातचीत में कोई दिक्कत नहीं।"),
        suggestionChips(lang)
      );
    case "acknowledge":
      return mk(
        pick(
          [
            tr(lang, "👍 Anything else on your mind?", "👍 Aur kuch?", "👍 और कुछ?"),
            tr(lang, "Got it! Let me know if you need anything.", "Theek hai! Kuch chahiye ho toh batana.", "ठीक है! कुछ चाहिए हो तो बताइए।"),
          ],
          seed
        )
      );
    case "medicine_stop":
      return {
        kind: "medicine_question",
        reply: tr(lang, "Please don't stop, skip or change it on your own, even if you feel better. Some conditions, like BP, sugar or fits, can suddenly get worse. Call the doctor who gave it and tell them why you want to stop. If it is causing swelling, a rash or trouble breathing, get help today.", "Khud se dawai band ya kam-zyada mat kijiye, chahe theek lag raha ho. BP, sugar ya mirgi jaisi bimari achanak badh sakti hai. Jis doctor ne di hai unhe call karke bataiye ki aap kyun band karna chahte hain. Sujan, daane ya saans ki dikkat ho rahi ho to aaj hi dikhaiye.", "खुद से दवा बंद या कम-ज़्यादा मत कीजिए, चाहे ठीक लग रहा हो। बीपी, शुगर या मिर्गी जैसी बीमारी अचानक बढ़ सकती है। जिस डॉक्टर ने दी है उन्हें कॉल करके बताइए कि आप क्यों बंद करना चाहते हैं। सूजन, दाने या सांस की दिक्कत हो रही हो तो आज ही दिखाइए।"),
        links: [{ href: "/find-care?tab=doctors", labelEn: "Find a doctor", labelHi: "डॉक्टर खोजें" }],
        suggestions: [],
        geminiMayRephrase: false,
      };
    case "medicine_question":
      return {
        kind,
        reply: tr(lang, "I can't suggest a medicine or dose, because the wrong one can harm you. A doctor or pharmacist can tell you after asking your age, allergies and other medicines. If you have already taken too much, tell me now or call 108. What is troubling you, and since when? I'll tell you which doctor to see and how soon.", "Main dawai ya dose nahi bata sakta, kyunki galat dawai nuksaan kar sakti hai. Doctor ya pharmacist aapki umar, allergy aur baaki dawaiyan poochh kar bata sakte hain. Agar zyada dawai le li hai to abhi bataiye ya 108 par call kijiye. Kya takleef hai aur kab se? Main bata dunga kaunse doctor ko aur kitni jaldi dikhana hai.", "मैं दवा या खुराक नहीं बता सकता, क्योंकि गलत दवा नुकसान कर सकती है। डॉक्टर या फ़ार्मासिस्ट आपकी उम्र, एलर्जी और बाकी दवाइयाँ पूछकर बता सकते हैं। अगर ज़्यादा दवा ले ली है तो अभी बताइए या 108 पर कॉल कीजिए। क्या तकलीफ़ है और कब से? मैं बता दूँगा किस डॉक्टर को और कितनी जल्दी दिखाना है।"),
        links: [{ href: "/assistant", labelEn: "Start Health Check", labelHi: "स्वास्थ्य जांच" }],
        suggestions: [],
        geminiMayRephrase: false,
      };
    default:
      return helpMenu(lang);
  }
}

const HINGLISH_MARKERS =
  /\b(hai|hain|ho|hoon|hun|hu|kya|kyu|kyun|kaise|kaisa|kaisi|mujhe|mujhse|mera|meri|mere|tum|tumhe|tumhara|aap|aapka|bhai|yaar|nahi|nahin|kar|karo|karna|batao|bataiye|sunao|lu|loon|kaun|kaunsa|kaunsi|dawai|bukhar|khush|accha|acha|theek|thik|kal|paas|mein|wala|wali|chahiye|raha|rahi|gaya|gayi|bahut|bohot|haal|shukriya|dhanyavad|chalo|haan|matlab)\b/gi;

const HINGLISH_SMALL =
  /\b(ka|ki|ke|ko|se|pe|mai|mei|hota|hoti|kitna|kitne|kitni|kharcha|ilaaj|ilaj|lagega|dikhao|kholo|konsa|kon|kaha|kahan|karana|krana|karwana|dard|aur|meko|muje|mujhay|maine|kha|liya|saanp|kutte|kutta|bachhe|bachche|bacche|haath|batado|jhad|rahe|hogi|hoga|aaya|aayi|pehle|hafte)\b/gi;

/** Picks the reply language from the message itself; falls back to the engine's choice. */
export function detectCompanionLang(text: string, fallback: L): L {
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length === 0) return fallback;
  const hits = (text.match(HINGLISH_MARKERS) ?? []).length + (text.match(HINGLISH_SMALL) ?? []).length;
  if (hits >= 1 && hits / words.length >= 0.2) return "hinglish";
  if (hits === 0) return "en";
  return fallback;
}

export interface CompanionContext {
  lang: L;
  /** The safety engine found symptoms in this turn. */
  hasSymptoms: boolean;
  /** Conversation is mid-triage (assistant asked a clinical follow-up last turn). */
  midTriage: boolean;
  /** Safety engine urgency. Companion never runs for emergency. */
  urgency: "routine" | "urgent" | "emergency";
  turnCount?: number;
}

/**
 * Returns a companion reply, or null when the message should go to the symptom-triage flow.
 */
export function companionReply(message: string, ctx: CompanionContext): CompanionResult | null {
  if (ctx.urgency === "emergency") return null;
  const text = message.trim();
  if (!text) return null;
  const lang = detectCompanionLang(text, ctx.lang);
  const seed = `${text.toLowerCase()}#${ctx.turnCount ?? 0}`;

  // Questions about SehatSaarthi itself: data, AI, money, trust.
  const about = ctx.hasSymptoms ? undefined : findAboutAnswer(text);
  if (about) {
    return { kind: "app_guide", topic: about.id, reply: about.answer[lang], links: [about.link], suggestions: [], geminiMayRephrase: false };
  }

  // Medicine / dose questions: always refuse politely, even if a symptom is mentioned.
  if (has(text, RE.medicineAsk) && !has(text, /\b(bill|billing|cost|price|kharcha)\b/i)) {
    const stopping = has(text, /\b(stop|skip|quit|band|chhod\w*|chod\w*|miss(ed)?|bhool)\b|बंद|छोड़|भूल/i);
    return smallTalk(stopping ? "medicine_stop" : "medicine_question", lang, seed, {});
  }

  // Mid-triage short answers ("ok", "2 days", "haan") belong to the clinical flow.
  if (ctx.midTriage && text.split(/\s+/).length <= 4 && !has(text, RE.thanks) && !has(text, RE.bye)) {
    return null;
  }

  // App guide: specific features first.
  for (const topic of APP_GUIDE) {
    if (!has(text, topic.match)) continue;
    if (topic.needsHowCue && !has(text, HOW_CUE)) continue;
    // A symptom report that merely mentions "cost" or "doctor" stays in triage.
    if (ctx.hasSymptoms && !["book_appointment", "premium", "partner", "emergency_info"].includes(topic.id)) continue;
    return guideReply(topic, lang);
  }
  if (has(text, CAPABILITIES_RE)) return helpMenu(lang);

  if (ctx.hasSymptoms) return null;

  const strongDistress = has(text, RE.strongDistress);
  const order: Array<[CompanionKind, RegExp]> = [
    ["sad", RE.sad],
    ["stressed", RE.stressed],
    ["bot_feelings", RE.botFeelings],
    ["identity", RE.identity],
    ["creator", RE.creator],
    ["how_are_you", RE.howAreYou],
    ["joke", RE.joke],
    ["insult", RE.insult],
    ["affection", RE.affection],
    ["thanks", RE.thanks],
    ["bye", RE.bye],
    ["bored", RE.bored],
    ["out_of_scope", RE.outOfScope],
    ["greeting", RE.greeting],
    ["acknowledge", RE.acknowledge],
  ];
  for (const [kind, re] of order) {
    if (has(text, re)) return smallTalk(kind, lang, seed, { strongDistress });
  }
  if (strongDistress) return smallTalk("sad", lang, seed, { strongDistress: true });
  return null;
}

/** Compact app description injected into the free-form Gemini chat prompt. */
export function appKnowledgeForPrompt(): string {
  return APP_GUIDE.map((t) => `- ${t.id}: ${t.en} (pages: ${t.links.map((l) => l.href).join(", ") || "header"})`).join("\n");
}
