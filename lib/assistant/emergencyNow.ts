/**
 * "Something terrible is happening right now": heart attack, stroke, accident, heavy bleeding, not breathing,
 * labour, or a plain cry for help ("emergency", "urgent ambulance", "my friend will die").
 * Runs with no cloud AI, on the server and in the browser. When unsure it opens the 108 screen:
 * a wrong alarm costs one tap, a missed one can cost a life. No medicine names or doses.
 */
import type { AssistantLang } from "./types";

export type EmergencyNowKind = "heart_attack" | "stroke" | "not_breathing" | "bleeding" | "labour" | "low_sugar" | "danger" | "sos";

const HEART = /\b(?:h[ea]a?rt\s*-?\s*att?ac?k\w*|heart\s*(?:fail\w*|stop\w*|band)|cardiac\s+arrest|dil\s+ka\s+d(?:a|au)ura)\b|(?<!\b(?:panic|asthma|anxiety|dama|mirgi|migraine|gout)\s)(?<!\b(?:panic|asthma|anxiety|dama|mirgi|migraine|gout)\s+ka\s)\batt?ac?k\s+(?:aa?ya|aa\s+(?:gaya|gya|raha|rha)|pada|ho\s+(?:gaya|gya))\b|दिल का दौरा|हार्ट\s*अ?टैक|हृदयाघात/i;
const SEVERE_CHEST = /\b(?:severe|sudden|crushing|unbearable|achanak|tez|tezz|zor(?:\s+ka|\s+se)?|bhayanak)\b.{0,20}\b(?:chest\s+pain|dard)\b|\bchest\s+pain\b.{0,20}\b(?:severe|unbearable|crushing)\b/i;
const CHEST = /\b(?:chest|seene|seena|sine|chh?ati|chh?aati)\b/i;
const STROKE = /\b(?:strokes?|lakwe|(?:muh|munh|mooh|chehra|face)\s+(?:\S+\s+){0,2}(?:tedh[aei]|crooked|droop\w*)|paralys\w*|paralytic|lakwa|(?:ek|one)\s+(?:side|taraf|hissa)\s+(?:\S+\s+){0,3}(?:weak\w*|sunn|numb|kamzor\w*|kaam\s+nahi)|aadha\s+sharir\s+(?:\S+\s+){0,2}(?:sunn|kaam))\b|(?:मुंह|मुँह|चेहरा).{0,8}टेढ़|लकवा/i;
const NOT_BREATHING =
  /\b(?:(?:not|isn'?t|stopp?ed|no|can'?t|cannot|can\s+not|unable\s+to|hard\s+to|struggling\s+to)\s+breath\w*|asthma\s+(?:ka\s+)?attack|fainted|(?:turning|turned|gone|going)\s+blue|no\s+(?:pulse|heart\s*beat)|breathing\s+(?:has\s+)?stopp?ed|s[a]{1,2}n?s\s+(?:\S+\s+){0,2}(?:nahi|nahin|nhi|ruk\w*|band)|(?:nabz|dhadkan)\s+(?:nahi|nhi|band|ruk)\w*|dr[ao]wn(?:ed|ing)?|(?:paani|pani|nadi|talab|kuan|kuen|pool|river)\s+(?:\S+\s+){0,3}(?:doob|dub)\s*(?:gay\w*|gya|gyi|rah\w*)|(?:hanged|hung)\s+(?:him|her)self|(?:ph?aa?nsi|faa?nsi)\s+(?:laga|le|lag)\w*\s*(?:li|liya|gayi|gaya)|hanging\s+kar\s+li|collapsed|unresponsive|not\s+(?:responding|moving|waking)|hosh\s+(?:\S+\s+){0,2}(?:nahi|nhi)|(?:hil|uth|bol|jaag)\s+(?:nahi|nahin|nhi)\s+(?:rah\w*|rha|rhi)|throat\s+(?:is\s+)?(?:closing|swelling)|anaphyla\w*)\b|(?:सांस|साँस).{0,12}(?:नहीं|रुक|बंद)|डूब (?:गया|गई|रहा|रही)|फांसी लगा|फाँसी लगा|(?:हिल|उठ) नहीं रह/i;
const APPARATUS = /\b(?:app|site|website|page|button|phone|mobile|screen|link|chat|portal|map|battery|laptop|business|paisa|paise|naak|nose)\b/i;

const ACCIDENT = /\b(?:hit|crushed|ran\s+over)\s+(?:\S+\s+){0,3}(?:with|by)\s+(?:a\s+|his\s+|the\s+)?(?:car|truck|bus|bike|vehicle)\b|(?<!\bby\s)\b(?:accident|acc?id[ea]nt|exc?ident|axc?ident|aksident|durghatna)\b(?!\s+(?:se\s+)?(?:took|swallow|kha|pi)\b)|\bhit\s+by\s+(?:a\s+|an\s+)?(?:car|truck|bus|bike|train|auto|vehicle)\b|\b(?:car|truck|bus|bike|train|auto|gaa?di)\s+(?:ne\s+)?(?:\S+\s+){0,2}(?:takkar|thok|crash\w*|kuchal\w*)|\btakkar\s+(?:maar|lag|ho)\w*|\bfell\s+(?:\S+\s+){0,2}(?:from|off)\b.{0,15}\b(?:roof|height|terrace|floor|building|balcony|tree|bike|train|ladder|stairs)\b|\b(?:chh?at|chatt|seedhi\w*|sidhi\w*|building|balcony|ped|train|bike)\s+(?:se|par\s+se|pe\s+se)\s+(?:\S+\s+){0,2}gir\w*|एक्सीडेंट|ऐक्सिडेंट|दुर्घटना|छत से गिर/i;
const WOUND = /\b(?:stabb?ed|(?:got|was|been|is)\s+shot|(?:cut|slit)\s+(?:his|her|their|the|my)\s+wrists?|(?:haath\s+ki\s+|kalai\s+ki\s+)?nas\s+kaa?t\w*|chaa?ku\s+(?:\S+\s+){0,2}(?:maar|lag|ghus)\w*|gun\s*shot|shot\s+(?:him|her|me)|(?:attack\w*|hit|maar\w*)\s+(?:\S+\s+){0,3}(?:with|by)\s+(?:a\s+)?(?:knife|sword|gun|rod)|goli\s+(?:lagi|lag\s+gay\w*|maar\w*))\b|गोली लग|गोली मार|चाकू/i;
const BLOOD = String.raw`(?:bleed\w*|blood|khoo?n)`;
const LOTS = String.raw`(?:too\s+much|so\s+much|a\s+lot|lots?|heav\w*|bahut|bohot|bht|boht|zyada|jyada|badly|profuse\w*|everywhere|non\s*-?\s*stop)`;
const HEAVY_BLOOD = new RegExp(
  String.raw`\bblood\s+loss\b|\b(?:blood|khoo?n)\s+(?:is\s+)?(?:everywhere|hi\s+khoo?n)\b|\blos(?:ing|t)\s+(?:\S+\s+){0,3}blood\b|\b${LOTS}\s+(?:\S+\s+){0,2}${BLOOD}\b(?!\s+(?:ki\s+kami|test|sugar|pressure|group|patla|report))|\b(?:bleeding|khoo?n)\s+(?:\S+\s+){0,3}${LOTS}\b|\b(?:bleeding|khoo?n)\b.{0,25}\b(?:won'?t\s+stop|not\s+stop\w*|(?:ruk|band|tham)\s+(?:hi\s+)?(?:nahi|nhi)|(?:nahi|nhi)\s+(?:ruk|band|tham)\w*)|\b(?:vomit\w*|throwing\s+up|puk\w*)\s+(?:\S+\s+){0,2}blood\b|\bblood\s+in\s+(?:\S+\s+)?vomit|\bkhoo?n\s+ki\s+ulti\w*|\bulti\s+(?:me|mein|main)\s+khoo?n\b|खून (?:नहीं|नही) (?:रुक|बंद)|(?:बहुत|ज़्यादा|ज्यादा) (?:\S+ )?खून (?!की कमी)|खून की उल्टी|उल्टी में खून`,
  "i"
);
const FLOWING_BLOOD = /\bkhoo?n\s+(?:\S+\s+)?(?:beh|bah|nikal)\w*|\b(?:is|am|are|started|still)\s+bleeding\b|खून (?:बह|निकल)/i;
const SMALL_BLEED = /\b(?:naak|nose|masud\w*|gums?|daant|teeth|tooth|pimple|period\w*|mc|piles|bawasir)\b|नाक|मसूड़|दांत|पीरियड|बवासीर/i;

const LABOUR = /\b(?:labou?r\s+pain\w*|contractions?|in\s+labou?r|water\s+(?:has\s+)?(?:broke|broken|burst)|paani\s+ki\s+thaili|prasav|baby\s+is\s+coming|delivery\s+(?:ho\s+rah\w*|hone\s+wali|(?:ka\s+)?(?:dard|pain)))\b|प्रसव|डिलीवरी (?:हो रह|होने वाल|का दर्द)/i;

const AMBULANCE = /\bamb[aiu]?l[aeiou]n\w*\b|\b(?:call|dial)\s+(?:108|112)\b|\b(?:108|112)\s+(?:ko\s+|par\s+|pe\s+)?(?:call|phone|bulao|bulaao|bulaiye|bulado|lagao)\b|एम्बुलेंस|एंबुलेंस|ऐम्बुलेंस/i;
const DYING =
  /\b(?:(?:will|would|'ll|gonna|going\s+to|about\s+to|might)\s+die|dying|(?:he|she|they|friend|father|mother|papa|mummy|brother|sister|son|daughter|baby|someone|patient)\s+(?:is|are|looks)\s+dead|(?:mar|mer)\s+(?:rah[aei]|rh[aei]|jay?eg[aei]|jaaeg[aei]|jaeg[aei])|marne\s+wal[aei]|(?:jaan|jan)\s+(?:khatre|ja\s+rah)\w*|(?:dam|dum)\s+tod\w*|save\s+(?:me|him|her|them|(?:my|his|her)\s+(?:life|father|mother|son|daughter|friend|child|baby|brother|sister|husband|wife|papa|mummy))|life\s+(?:in\s+)?danger|(?:condition\s+(?:is\s+|bahut\s+)?(?:critical|serious)|(?:critical|serious|gambhir)\s+(?:condition|haalat|halat|(?:hai|h)\b(?!\s+(?:kya|ya))))|(?:very|bahut)\s+serious\b(?=.*\bhelp\b))\b|मर (?:रहा|रही|रहे|जाएगा|जाएगी|जायेगा)|जान खतरे|जान जा रही/i;
const IDIOM = /\b(?:bhook|bhukh|hasi|hansi|hass|hans|garmi|sardi|bore|boriyat|boredom|laugh\w*|hunger|hungry|pyaa?r|dying\s+to|curious\w*|phone|battery|mobile|laptop|plant\w*|cells?|hair|skin|fasal)\b/i;
const FIRE = /\b(?:gas\s+(?:is\s+)?leak\w*|gas\s+cylinder\s+(?:phat|blast)\w*|(?:call|send|bulao|need)\s+(?:the\s+)?police|police\s+(?:ko\s+)?(?:bulao|bulaiye|bhejo|call|phone)|rap(?:e|ed)|sexual(?:ly)?\s+assault\w*|aag\s+lag\s*(?:gay\w*|gyi|gai|rah\w*)|(?:house|home|room|kitchen|clothes)\s+(?:is\s+|are\s+)?on\s+fire)\b|आग लग (?:गई|गयी|रही)/i;
const RESCUE = /\bbacha+o\b|\bsend\s+(?:\S+\s+)?help\b|\bbacha\s+(?:lo|lijiye)\b|\bsos\b|बचाओ|मदद कर\S* जल्दी|जल्दी मदद|बचा लो|बचा लीजिए/i;
const EMG = String.raw`(?:[ei]m+[ae]?r+g[aei]?n?[cs][aeiy]\w{0,3}|emergeny|emargency|इमरजेंसी|इमर्जेंसी|आपातकाल\S*)`;
const EMG_RE = new RegExp(EMG, "i");
/** A question about a hospital's emergency department, or about the app. */
const EMG_FACILITY = new RegExp(
  String.raw`(?:\b(?:me|mein|main|in|at|have|has|with|ka|ki|ke)|में)\s+(?:an?\s+|24\s*x\s*7\s+|24\s+hour\s+)?${EMG}|24\s*x\s*7|${EMG}\s+(?:ward|department|dept|room|services?|facilit\w*|open|page|button|feature|section|contact|medicine|fund|kya|ka\s+matlab)`,
  "i"
);
const URGENT_ONLY = /^(?:(?:it'?s|its|is|very|so|bahut|bohot|please|plz|pls|help|me|us|need|i|we|sir|bhai|madam|doctor|koi|jaldi|quick(?:ly)?|fast|turant|now|abhi|immediately|urgent(?:ly)?|asap|hai|h|karo|kijiye|chahiye|madad|hospital|jana|jaana|karein|someone|anyone|medical)[\s!.,?]*)+$/i;
const URGENT_WORD = /\b(?:urgent(?:ly)?|turant|jaldi|quick(?:ly)?|immediately|asap)\b/i;
const HELP_WORD = /\b(?:help|madad|bachao|medical|sahayata)\b/i;

/** Learning, planning or paperwork, not an event. */
const INFO =
  /\b(?:kharch\w*|cost|price|charges?|fees?|lakshan|symptoms?|signs?|what\s+(?:is|are|causes?)|kya\s+(?:hota|hoti|hote|hai|h)|matlab|meaning|causes?|kaa?ran|se\s+dar+|kyu\w*|kyo\w*|why|risks?|chances?|diet|treatments?|ilaa?j|operation|specialist|cardiologist|(?:aa|ho|pad)\s+sakt\w*|can\s+(?:i|you|it)|could|difference|tell\s+me\s+about|ke\s+baa?re|jaankari|(?:know|learn|read|info\w*)\s+about|first\s*aid|training|follow\s*-?\s*up|recover\w*|rehab\w*)\b|खर्च|लक्षण|क्या होता|क्या है|इलाज|कारण|के बारे/i;
const PAPERWORK = /\b(?:insurance|claim|policy|fir|bima|compensation|muavza)\b|बीमा/i;
const HAPPENING =
  /\b(?:urgent(?:ly)?|jaldi|turant|abhi|right\s+now|bachao|having|(?:aa|pad|ho|lag)\s+(?:rah\w*|rh\w*|gay\w*|gya|gyi)|a+ya\s+h(?:ai|e)?|aa?ya\s+h|hua\s+h(?:ai|e)?|pada\s+h(?:ai|e)?|started|just)\b|आ रह|आया है|पड़ा है|हो गया|हो रह|अभी|तुरंत|जल्दी/i;
const LONG_AGO =
  /\b(?:(?:years?|months?|weeks?|days?|yrs?)\s+(?:ago|back)|(?:saal|sal|mahin[ae]|hafte|din)\s+(?:pehle|pahle)|last\s+(?:year|month|week)|pichh?l[ae]\s+(?:saal|mahine|hafte)|in\s+(?:19|20)\d\d|(?:19|20)\d\d\s+(?:me|mein)|bachpan|history\s+of|family\s+history|prevent\w*|avoid\w*|bachne|bachav|kaise\s+bach\w*)\b|साल पहले|महीने पहले|दिन पहले|पिछले|बचपन|से बचने|कैसे बचें/i;
const PAST_TENSE = /\b(?:accident|heart\s*attack|stroke)\s+ke\s+baad\b|\bafter\s+(?:an?|my|the|his|her)\s+(?:\S+\s+)?(?:accident|heart\s*attack|stroke)\b|\b(?:hua|hui|aaya|aya|pada|gaya|gya|gira)\s+(?:tha|thi|the)\b|(?:हुआ|आया|पड़ा|गया) था/i;
const AGAIN = /\b(?:again|phir\s+se|fir\s+se|dobara|urgent(?:ly)?)\b|फिर से|दोबारा/i;
const TODAY = /\b(?:aaj|abhi|today|just|right\s+now|minutes?|minat|ghante|hour|hours)\b|आज|अभी/i;
const DENIED = new RegExp(
  String.raw`\b(?:no|not|not\s+a|not\s+an|non)[\s-]+(?:an?\s+)?(?:heart\s*attack|accident|${EMG}|bleeding|stroke)\b|(?:\b(?:heart\s*attack|accident|bleeding|khoo?n|stroke|labou?r\s+pain)|${EMG})\s+(?:(?:to|bhi|wala)\s+)?(?:nahi|nahin|nhi|नहीं)(?!\s*(?:ruk|band|tham|रुक|बंद))`,
  "gi"
);

export function detectEmergencyNow(raw: string): EmergencyNowKind | null {
  const text = raw.normalize("NFC").replace(/[’‘]/g, "'").replace(DENIED, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (LONG_AGO.test(text) && !AGAIN.test(text)) return null;

  const happening = HAPPENING.test(text);
  const info = INFO.test(text) && !happening;
  const over = PAST_TENSE.test(text) && !TODAY.test(text) && !URGENT_WORD.test(text);
  const event = !info && !over;

  // Signs a person can see. These hold even inside a question.
  if (HEAVY_BLOOD.test(text) && !info && !over) return "bleeding";
  if (NOT_BREATHING.test(text) && !APPARATUS.test(text) && !info) return "not_breathing";
  if (WOUND.test(text) && !over) return "bleeding";
  if (FLOWING_BLOOD.test(text) && !SMALL_BLEED.test(text) && !info && !over) return "bleeding";
  if (HEART.test(text) && event && !PAPERWORK.test(text)) return "heart_attack";
  if (CHEST.test(text) && SEVERE_CHEST.test(text) && event && !/\b(?:nahi|nhi|no|not)\b/i.test(text)) return "heart_attack";
  if (/सीने में (?:बहुत |अचानक )?तेज़? दर्द/.test(text)) return "heart_attack";
  if (STROKE.test(text) && event) return "stroke";
  if (LABOUR.test(text) && event) return "labour";
  if (ACCIDENT.test(text) && event && !PAPERWORK.test(text)) return "bleeding";

  // Cries for help.
  if (AMBULANCE.test(text) && ((!INFO.test(text) && !/\bfree\b/i.test(text)) || URGENT_WORD.test(text))) return "sos";
  if (DYING.test(text) && !IDIOM.test(text)) return "sos";
  if (FIRE.test(text) || RESCUE.test(text)) return "sos";
  if (EMG_RE.test(text) && !EMG_FACILITY.test(text) && !INFO.test(text)) return "sos";
  if (URGENT_ONLY.test(text) && URGENT_WORD.test(text) && (HELP_WORD.test(text) || /urgent/i.test(text))) return "sos";
  return null;
}

type Text = Record<AssistantLang, string>;
interface NowHelp {
  level: "emergency";
  specialty: string;
  label: Text;
  reply: Text;
}

export const EMERGENCY_NOW_HELP: Record<EmergencyNowKind, NowHelp> = {
  heart_attack: {
    level: "emergency",
    specialty: "Cardiology",
    label: { en: "Possible heart attack", hinglish: "Heart attack ho sakta hai", hi: "दिल का दौरा हो सकता है" },
    reply: {
      en: "Call 108 now. This could be a heart attack, and every minute counts.\n\nUntil help comes:\n• Make the person sit and rest. Do not let them walk or drive.\n• Loosen tight clothes. Do not leave them alone.\n• If they do not respond and are not breathing normally, push hard and fast in the centre of the chest until help comes.",
      hinglish: "Abhi 108 par call kijiye. Ye heart attack ho sakta hai, har minute zaroori hai.\n\nTab tak:\n• Mareez ko bithaiye aur aaram karaiye. Chalne ya gaadi chalane mat dijiye.\n• Tight kapde dheele kijiye. Akela mat chhodiye.\n• Jawab na dein aur saans theek se na chale to chhaati ke beech mein zor se aur tezi se dabate rahiye, jab tak madad na aaye.",
      hi: "अभी 108 पर कॉल कीजिए। यह दिल का दौरा हो सकता है, हर मिनट ज़रूरी है।\n\nतब तक:\n• मरीज़ को बैठाइए और आराम कराइए। चलने या गाड़ी चलाने मत दीजिए।\n• तंग कपड़े ढीले कीजिए। अकेला मत छोड़िए।\n• जवाब न दें और सांस ठीक से न चले तो छाती के बीच में ज़ोर से और तेज़ी से दबाते रहिए, जब तक मदद न आए।",
    },
  },
  stroke: {
    level: "emergency",
    specialty: "Neurology",
    label: { en: "Possible stroke", hinglish: "Stroke (lakwa) ho sakta hai", hi: "स्ट्रोक (लकवा) हो सकता है" },
    reply: {
      en: "Call 108 now. This could be a stroke, and quick treatment can save the brain.\n\nUntil help comes:\n• Note the time it started and tell the doctor.\n• Do not give food, water or any medicine.\n• If they are sleepy or vomiting, lay them on their side.",
      hinglish: "Abhi 108 par call kijiye. Ye stroke (lakwa) ho sakta hai, jaldi ilaaj se dimaag bach sakta hai.\n\nTab tak:\n• Kitne baje shuru hua, ye yaad rakhiye aur doctor ko bataiye.\n• Khana, paani ya koi dawai mat dijiye.\n• Susti ya ulti ho to karwat par litaiye.",
      hi: "अभी 108 पर कॉल कीजिए। यह स्ट्रोक (लकवा) हो सकता है, जल्दी इलाज से दिमाग बच सकता है।\n\nतब तक:\n• कितने बजे शुरू हुआ, यह याद रखिए और डॉक्टर को बताइए।\n• खाना, पानी या कोई दवा मत दीजिए।\n• सुस्ती या उल्टी हो तो करवट पर लिटाइए।",
    },
  },
  not_breathing: {
    level: "emergency",
    specialty: "General Medicine",
    label: { en: "Not breathing or not responding", hinglish: "Saans ya hosh nahi", hi: "सांस या होश नहीं" },
    reply: {
      en: "Call 108 now and put the phone on speaker.\n\nCheck: do they respond, and is the chest moving?\n• Not responding and not breathing normally: lay them flat and push hard and fast in the centre of the chest, about 2 times a second. Do not stop until help comes.\n• Breathing but not awake: lay them on their side.\n• Do not give food or water.",
      hinglish: "Abhi 108 par call kijiye aur phone speaker par rakhiye.\n\nDekhiye: kya wo jawab de rahe hain, aur chhaati hil rahi hai?\n• Jawab nahi aur saans theek nahi: seedha litaiye aur chhaati ke beech mein zor se aur tezi se dabaiye, 1 second mein lagbhag 2 baar. Madad aane tak mat rukiye.\n• Saans chal rahi hai par hosh nahi: karwat par litaiye.\n• Khana ya paani mat dijiye.",
      hi: "अभी 108 पर कॉल कीजिए और फ़ोन स्पीकर पर रखिए।\n\nदेखिए: क्या वे जवाब दे रहे हैं, और छाती हिल रही है?\n• जवाब नहीं और सांस ठीक नहीं: सीधा लिटाइए और छाती के बीच में ज़ोर से और तेज़ी से दबाइए, 1 सेकंड में लगभग 2 बार। मदद आने तक मत रुकिए।\n• सांस चल रही है पर होश नहीं: करवट पर लिटाइए।\n• खाना या पानी मत दीजिए।",
    },
  },
  bleeding: {
    level: "emergency",
    specialty: "General Surgery",
    label: { en: "Accident or heavy bleeding", hinglish: "Accident ya zyada khoon behna", hi: "दुर्घटना या ज़्यादा खून बहना" },
    reply: {
      en: "Call 108 now.\n\nUntil help comes:\n• Press hard on the bleeding with a clean cloth and do not lift it. If it soaks through, put another cloth on top.\n• If something is stuck in the wound, do not pull it out. Press around it.\n• After a fall or crash, do not move the person's neck or back unless there is danger there.\n• Do not give food or water. Keep them warm.",
      hinglish: "Abhi 108 par call kijiye.\n\nTab tak:\n• Khoon ki jagah ko saaf kapde se zor se dabaiye aur kapda mat hataiye. Bheeg jaye to upar se doosra kapda rakhiye.\n• Zakhm mein kuch ghusa ho to mat nikaaliye. Uske aas paas dabaiye.\n• Girne ya takkar ke baad gardan aur peeth mat hilaiye, jab tak wahan khatra na ho.\n• Khana ya paani mat dijiye. Garam rakhiye.",
      hi: "अभी 108 पर कॉल कीजिए।\n\nतब तक:\n• खून की जगह को साफ़ कपड़े से ज़ोर से दबाइए और कपड़ा मत हटाइए। भीग जाए तो ऊपर से दूसरा कपड़ा रखिए।\n• ज़ख्म में कुछ घुसा हो तो मत निकालिए। उसके आसपास दबाइए।\n• गिरने या टक्कर के बाद गर्दन और पीठ मत हिलाइए, जब तक वहां खतरा न हो।\n• खाना या पानी मत दीजिए। गर्म रखिए।",
    },
  },
  labour: {
    level: "emergency",
    specialty: "Gynecology & Obstetrics",
    label: { en: "Labour or delivery", hinglish: "Delivery ka dard", hi: "प्रसव का दर्द" },
    reply: {
      en: "Call 108 now, or 102 for the free ambulance for mothers, and go to the hospital.\n\nUntil then:\n• Let her lie on her left side. Do not leave her alone.\n• Take the pregnancy card and reports.\n• If the baby is already coming, stay on the phone with 108 and follow what they say. Do not pull the baby.",
      hinglish: "Abhi 108 par call kijiye, ya maa ke liye free ambulance 102, aur hospital jaiye.\n\nTab tak:\n• Baayi karwat litaiye. Akela mat chhodiye.\n• Pregnancy card aur reports saath rakhiye.\n• Bachcha aane laga ho to 108 par phone chalu rakhiye aur unki baat maaniye. Bachche ko mat kheenchiye.",
      hi: "अभी 108 पर कॉल कीजिए, या माँ के लिए मुफ़्त एम्बुलेंस 102, और अस्पताल जाइए।\n\nतब तक:\n• बाईं करवट लिटाइए। अकेला मत छोड़िए।\n• प्रेग्नेंसी कार्ड और रिपोर्ट साथ रखिए।\n• बच्चा आने लगा हो तो 108 पर फ़ोन चालू रखिए और उनकी बात मानिए। बच्चे को मत खींचिए।",
    },
  },
  low_sugar: {
    level: "emergency",
    specialty: "Endocrinology",
    label: { en: "Possible sugar emergency", hinglish: "Sugar ki emergency ho sakti hai", hi: "शुगर की इमरजेंसी हो सकती है" },
    reply: {
      en: "Call 108 now. In someone with diabetes, sudden confusion, sweating, shaking or not waking up can be a sugar emergency.\n\nUntil help comes:\n• Awake and able to swallow: give sugar, a sweet drink or glucose now.\n• Sleepy or not awake: put nothing in the mouth. Lay them on their side.\n• Check the sugar if you have a machine, and tell 108 the number. Do not give insulin or sugar tablets now.",
      hinglish: "Abhi 108 par call kijiye. Sugar ke mareez ko achanak uljhan, pasina, kaanpna ya hosh na aana sugar ki emergency ho sakti hai.\n\nTab tak:\n• Hosh mein hon aur nigal sakte hon: abhi cheeni, meetha sharbat ya glucose dijiye.\n• Susti ho ya hosh na ho: muh mein kuch mat daaliye. Karwat par litaiye.\n• Machine ho to sugar naapiye aur 108 ko number bataiye. Abhi insulin ya sugar ki goli mat dijiye.",
      hi: "अभी 108 पर कॉल कीजिए। शुगर के मरीज़ को अचानक उलझन, पसीना, कांपना या होश न आना शुगर की इमरजेंसी हो सकती है।\n\nतब तक:\n• होश में हों और निगल सकते हों: अभी चीनी, मीठा शरबत या ग्लूकोज़ दीजिए।\n• सुस्ती हो या होश न हो: मुंह में कुछ मत डालिए। करवट पर लिटाइए।\n• मशीन हो तो शुगर नापिए और 108 को नंबर बताइए। अभी इंसुलिन या शुगर की गोली मत दीजिए।",
    },
  },
  danger: {
    level: "emergency",
    specialty: "General Medicine",
    label: { en: "This may be an emergency", hinglish: "Ye emergency ho sakti hai", hi: "यह इमरजेंसी हो सकती है" },
    reply: {
      en: "This sounds serious. Call 108 now, or go to the nearest hospital straight away.\n\nUntil help comes:\n• Do not leave the person alone. Keep them lying down and calm.\n• Drowsy or vomiting: lay them on their side and give nothing by mouth.\n• Not breathing normally and not responding: push hard and fast in the centre of the chest until help comes.\n\nIf this is not happening now, tell me a little more and I will guide you.",
      hinglish: "Ye gambhir lag raha hai. Abhi 108 par call kijiye, ya turant paas ke hospital jaiye.\n\nTab tak:\n• Mareez ko akela mat chhodiye. Litaiye aur shaant rakhiye.\n• Susti ya ulti ho to karwat par litaiye, muh se kuch mat dijiye.\n• Saans theek se na chale aur jawab na dein to chhaati ke beech mein zor se aur tezi se dabaiye, madad aane tak.\n\nAgar ye abhi nahi ho raha, to thoda aur bataiye, main raasta bataunga.",
      hi: "यह गंभीर लग रहा है। अभी 108 पर कॉल कीजिए, या तुरंत पास के अस्पताल जाइए।\n\nतब तक:\n• मरीज़ को अकेला मत छोड़िए। लिटाइए और शांत रखिए।\n• सुस्ती या उल्टी हो तो करवट पर लिटाइए, मुंह से कुछ मत दीजिए।\n• सांस ठीक से न चले और जवाब न दें तो छाती के बीच में ज़ोर से और तेज़ी से दबाइए, मदद आने तक।\n\nअगर यह अभी नहीं हो रहा, तो थोड़ा और बताइए, मैं रास्ता बताऊंगा।",
    },
  },
  sos: {
    level: "emergency",
    specialty: "General Medicine",
    label: { en: "Asked for emergency help", hinglish: "Emergency madad maangi", hi: "आपातकालीन मदद मांगी" },
    reply: {
      en: "Call 108 now for an ambulance. For fire, police or any other danger, call 112. Both are free.\n\nTell them where you are and what happened. Then tell me in a few words, like \"not breathing\" or \"heavy bleeding\", and I will show what to do until help comes.\n\nIf someone wants to end their life, stay with them and call Tele-MANAS 14416 (free, 24x7).",
      hinglish: "Ambulance ke liye abhi 108 par call kijiye. Aag, police ya kisi aur khatre ke liye 112. Dono free hain.\n\nUnhe bataiye aap kahan hain aur kya hua. Phir mujhe kuch shabdon mein bataiye, jaise \"saans nahi chal rahi\" ya \"bahut khoon beh raha hai\", main bataunga madad aane tak kya karna hai.\n\nKoi apni jaan lena chahta ho to uske saath rahiye aur Tele-MANAS 14416 (free, 24x7) par call kijiye.",
      hi: "एम्बुलेंस के लिए अभी 108 पर कॉल कीजिए। आग, पुलिस या किसी और खतरे के लिए 112। दोनों मुफ़्त हैं।\n\nउन्हें बताइए आप कहां हैं और क्या हुआ। फिर मुझे कुछ शब्दों में बताइए, जैसे \"सांस नहीं चल रही\" या \"बहुत खून बह रहा है\", मैं बताऊंगा मदद आने तक क्या करना है।\n\nकोई अपनी जान लेना चाहता हो तो उसके साथ रहिए और टेली-मानस 14416 (मुफ़्त, 24x7) पर कॉल कीजिए।",
    },
  },
};
