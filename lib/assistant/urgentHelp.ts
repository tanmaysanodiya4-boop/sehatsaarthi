/**
 * First-aid safety net: poison, overdose, snake bite, animal bite, burns, bleeding in pregnancy,
 * electric shock and choking. Runs on the raw message before anything else, needs no cloud AI, and
 * says what to do right now. No medicine names or doses.
 *
 * Helplines: 108 ambulance; 1800 116 117 National Poisons Information Centre, AIIMS New Delhi
 * (aiims.edu, 24x7); 15400 snakebite helpline, piloted in Madhya Pradesh (Health Ministry, 2024).
 */
import { detectEmergencyNow, EMERGENCY_NOW_HELP, type EmergencyNowKind } from "./emergencyNow";
import { readDanger, type DangerKind } from "./triageModel";
import type { AssistantLang } from "./types";

type Text = Record<AssistantLang, string>;

export interface UrgentHelp {
  kind: "snakebite" | "overdose" | "poison" | "pregnancy_bleeding" | "electric_shock" | "choking" | "animal_bite" | "burn" | "extra_dose" | "no_urine" | EmergencyNowKind;
  /** "emergency" shows the red 108 card. "today" gives first aid and asks the person to see a doctor today. */
  level: "emergency" | "today";
  specialty: string;
  label: Text;
  reply: Text;
}

const POISON_LINE = "1800 116 117";

/** Swallowed / drank / ate, in past or ongoing form. "Can I take" is a question, not an event. */
const TOOK =
  /\b(took|taken|swallow\w*|drank|drunk|ate|eaten|consumed|had|have\s+taken|(kha+|pee|pi|le|nigal)\s*(li|liya|liye|lee|gaya|gayi|gaye|chuk\w*|dal\w*)|khali|khaya|khayi|khaye|piya|peeya|nigla|nigli)\b|(खा|पी|ले|निगल)\s*(ली|लिया|लिए|लीं|गया|गई|गए|चुक)|खाई|पिया/i;
const MED = String.raw`(?:tablets?|pills?|capsules?|goli|goliya\w*|dawai\w*|dawa|medicines?|paracetamol|crocin|dolo|calpol|ibuprofen|combiflam|aspirin|disprin|sleeping\s+pills?|neend\s+ki\s+goli\w*|syrup)`;
const MED_RE = new RegExp(String.raw`\b${MED}\b|गोली|गोलियां|गोलियाँ|दवा|दवाई|कैप्सूल`, "i");
const COUNT_RE = new RegExp(String.raw`(?<![\d.])(\d{1,3})(?![\d.]|\s*(?:mg|ml|gm?|g|din|days?|baje|am|pm|saal|years?|months?|mahin\w*|hours?|ghante|weeks?|hafte)\b)\s*(?:\S+\s+){0,2}?${MED}`, "i");
const COUNT_HI_RE = /(\d{1,3})\s*(?:\S+\s+){0,2}?(?:गोली|गोलियां|गोलियाँ|दवा|कैप्सूल|पैरासिटामोल)/;
const MANY_RE =
  /\b(too\s+many|too\s+much|lots?\s+of|handful|whole\s+(strip|bottle|pack)|full\s+(strip|bottle)|poor[aei]\s+(patta|patti|strip|bottle|dabba)|saar[iea]\s+(goli\w*|dawai\w*|tablets?)|bahut\s+(saar[iea]|zyada|jyada)|bohot\s+(saar[iea]|zyada|jyada)|zyada|jyada|mutthi)\b|ज़्यादा|ज्यादा|बहुत सारी|पूरा पत्ता|सारी गोलियां/i;
const CHEMICAL_RE =
  /\b(phenyl|finayl|harpic|lizol|toilet\s+cleaner|tezaab|tezab|acid(?!\s*(?:reflux|ity))|kerosene|mitti\s+ka\s+tel|petrol|diesel|bleach|detergent|surf|pesticide|insecticide|keetnashak|sulphas|celphos|rat\s*(?:poison|kill\w*)|chuh[ae]\s*(?:maar|mar)\w*|zeher|zehar|jahar|poison|mosquito\s+(?:liquid|coil|repellent)|hit\s+spray|sanitizer|thinner|button\s+battery|battery|cell)\b|फिनाइल|हार्पिक|तेजाब|एसिड|मिट्टी का तेल|केरोसिन|कीटनाशक|चूहे मार|जहर|ज़हर|सैनिटाइजर/i;
const CHILD_RE = /\b(child|kid|baby|toddler|son|daughter|bachh?[aeio]+|bachch?[aeio]+|bacch[aeio]+|beta|bete|beti)\b|बच्च|बेटा|बेटे|बेटी/i;
const BITE = String.raw`(?:bit|bite|bites|bitten|kaat\w*|kat\s*(?:li\w*|gaya|diya)|das\s*(?:li\w*|gaya)|dasa|sting|stung)`;
const SNAKE = String.raw`(?:snake\s*bite|snakebite|snake|saanp|saamp|samp|sanp|cobra|naag|krait|viper|bichh?u|scorpion)`;
const SNAKE_RE = new RegExp(String.raw`\b${SNAKE}\b.{0,40}\b${BITE}\b|\b${BITE}\b.{0,30}\b${SNAKE}\b|\bsnake\s*bite\b|(?:सांप|साँप|नाग|बिच्छू).{0,30}(?:काट|डस|डंक)`, "i");
const ANIMAL = String.raw`(?:dog|cat|monkey|kutt[aeiy]\w*|billi|bandar|rabid|jaanwar|janwar)`;
const ANIMAL_RE = new RegExp(String.raw`\b${ANIMAL}\b.{0,30}\b(?:${BITE}|scratch\w*|panja|nakhun)\b|\b(?:${BITE}|scratched)\b.{0,25}\b${ANIMAL}\b|(?:कुत्त|बिल्ली|बंदर).{0,25}(?:काट|खरोंच)`, "i");
const PREGNANT_RE = /\b(pregnan\w*|garbh\w*|pet\s+se\s+(hu|hoon|hun|hai)|hamal)\b|गर्भ|प्रेग्नेंट/i;
const BLEED_RE = /\b(bleed\w*|spotting|(khoon|blood)\s+(aa|nikal|beh|gir|ja|coming)\w*)\b|ब्लीडिंग|(खून|रक्त)\s*(आ|निकल|बह|जा)|रक्तस्राव/i;
const SHOCK_RE = /\b(electric\s+shock|electrocut\w*|(current|karant|bijli)\s+(lag|laga|lagi|laga\s+hai)\w*|bijli\s+ka\s+jhatka)\b|करंट लग|बिजली का झटका/i;
const CHOKE_RE = /\b(chok(ing|ed)\b(?!\s+voice)|gale\s+(mein|me|main)\s+.{0,20}(atak|phas|fas)\w*|gala\s+(atak|ghut)\w*)|गले में .{0,20}(अटक|फंस|फँस)/i;
const BURN_RE =
  /\b((haath|hath|pair|per|chehra|ungli|skin|sharir|body|hand|leg|face|arm|finger)\s*(?:\S+\s+){0,2}(jal\s*(gaya|gayi|gaye|gya)|burn(t|ed)?)|burn\s+(ho\s+gaya|injury)|burn(t|ed)\s+(my|his|her)|(garam|ubalta|hot|boiling)\s+(paani|pani|water|tel|oil|chai|tea|doodh|milk)\s+(gir|spill|fell|dal)\w*|aag\s+se\s+jal\w*)\b|(हाथ|पैर|चेहरा|उंगली|शरीर|त्वचा).{0,12}जल (गया|गई|गए)|गर्म (पानी|तेल|चाय|दूध).{0,8}गिर/i;
const EXTRA_DOSE_RE =
  /\b(double\s+dose|extra\s+(dose|tablet|pill|goli)|(took|taken|le\s+li|kha\s+li)\b.{0,30}\btwice|(do|2|dobara|teen|3)\s*baar\s+.{0,15}(le|kha)\s*(li|liya|gaya|gayi)|wrong\s+(medicine|tablet|dose)|galat\s+(dawai|dawa|goli|tablet))\b|दो बार .{0,15}(ले|खा) (ली|लिया)|गलत दवा|डबल डोज/i;
/** No urine at all. People on dialysis often pass none, so for them this is not news. */
const NO_URINE_RE =
  /\b(peshaa?b|urine|pee)\b.{0,24}\b(bilkul\s+(nahi|nahin|nhi|band)|nahi\s+(aa|ho|utar)\w*|nhi\s+(aa|ho)\w*|band\s+(hai|ho|hua)\w*|ruk\s*(gaya|gya)|stopped)\b|\b(no|not\s+passing(\s+any)?|can'?t\s+pass|unable\s+to\s+pass|cannot\s+pass)\s+(urine|pee)\b|पेशाब.{0,16}(बंद|नहीं (आ|हो|उतर)|रुक गया)/i;
const PAST_OR_LEARNING =
  /\b(years?\s+ago|saal\s+pehle|months?\s+ago|mahine\s+pehle|bachpan|as\s+a\s+child|prevent\w*|avoid|bachne|bachav|how\s+to\s+(stop|protect)|kaise\s+bach\w*)\b|साल पहले|महीने पहले|बचपन|से बचने|कैसे बचें/i;
const JUST_NOW = /\b(aaj|abhi|today|now|just)\b|आज|अभी/i;
const NOT_HAPPENED = /\b(nahi|nahin|nhi|not|didn'?t|did\s+not|never|no)\s+(?:\S+\s+){0,2}(bit\w*|kaata|kata|liya|li|khaya|khayi|took|taken|swallow\w*|drank|bleed\w*|burn\w*)\b|(काटा|खाया|खाई|पिया|लिया|ली)\s+नहीं|\b(kaata|kata|khaya|khayi|piya)\s+(nahi|nahin|nhi)\b/i;

const HELP: Record<UrgentHelp["kind"], Omit<UrgentHelp, "kind">> = {
  ...EMERGENCY_NOW_HELP,
  snakebite: {
    level: "emergency",
    specialty: "General Medicine",
    label: { en: "Snake or scorpion bite", hinglish: "Saanp ya bichhu ka kaatna", hi: "सांप या बिच्छू का काटना" },
    reply: {
      en: "Call 108 now and go to the nearest hospital, even if there is no pain yet. You can also call the snakebite helpline 15400.\n\nUntil help comes:\n• Keep the person calm and still. Do not let them walk.\n• Remove rings, bangles and tight clothes near the bite.\n• Do NOT tie it tightly, cut it, suck it or go for jhaad-phoonk.",
      hinglish: "Abhi 108 par call kijiye aur turant nazdeeki hospital jaiye, dard na ho tab bhi. Saanp ke kaatne ki helpline 15400 par bhi call kar sakte hain.\n\nTab tak:\n• Mareez ko shaant rakhiye, hilne ya chalne mat dijiye.\n• Kaati hui jagah ke paas ki anguthi, choodi aur tight kapde utaar dijiye.\n• Kas kar baandhna, cheera lagana, choosna ya jhaad-phoonk bilkul NAHI.",
      hi: "अभी 108 पर कॉल कीजिए और तुरंत नज़दीकी अस्पताल जाइए, दर्द न हो तब भी। सर्पदंश हेल्पलाइन 15400 पर भी कॉल कर सकते हैं।\n\nतब तक:\n• मरीज़ को शांत रखिए, हिलने या चलने मत दीजिए।\n• काटी हुई जगह के पास की अंगूठी, चूड़ी और तंग कपड़े उतार दीजिए।\n• कसकर बांधना, चीरा लगाना, चूसना या झाड़-फूंक बिल्कुल नहीं।",
    },
  },
  overdose: {
    level: "emergency",
    specialty: "General Medicine",
    label: { en: "Too much medicine taken", hinglish: "Zyada dawai kha lena", hi: "ज़्यादा दवा खा लेना" },
    reply: {
      en: `Too much medicine can be dangerous even if you feel fine now. Go to the nearest hospital right away, or call 108. The free AIIMS poison helpline is ${POISON_LINE} (24x7).\n\nUntil then:\n• Do not take any more medicine and do not try to vomit.\n• Take the strip or bottle with you, and note the time and how many.\n• Do not stay alone.\n\nIf you took it because life feels too hard, please call Tele-MANAS on 14416. It is free, and you are not alone.`,
      hinglish: `Zyada dawai khatarnak ho sakti hai, chahe abhi theek lag raha ho. Turant nazdeeki hospital jaiye ya 108 par call kijiye. AIIMS ki free poison helpline: ${POISON_LINE} (24x7).\n\nTab tak:\n• Aur koi dawai mat lijiye, aur ulti karne ki koshish mat kijiye.\n• Dawai ka patta ya bottle saath le jaiye. Kitni li aur kab li, ye yaad rakhiye.\n• Akele mat rahiye.\n\nAgar mann bahut pareshan tha isliye li hai, to Tele-MANAS 14416 par baat kijiye. Free hai, aur aap akele nahi hain.`,
      hi: `ज़्यादा दवा खतरनाक हो सकती है, चाहे अभी ठीक लग रहा हो। तुरंत नज़दीकी अस्पताल जाइए या 108 पर कॉल कीजिए। AIIMS की मुफ़्त पॉइज़न हेल्पलाइन: ${POISON_LINE} (24x7)।\n\nतब तक:\n• और कोई दवा मत लीजिए, और उल्टी करने की कोशिश मत कीजिए।\n• दवा का पत्ता या बोतल साथ ले जाइए। कितनी ली और कब ली, यह याद रखिए।\n• अकेले मत रहिए।\n\nअगर मन बहुत परेशान था इसलिए ली है, तो Tele-MANAS 14416 पर बात कीजिए। मुफ़्त है, और आप अकेले नहीं हैं।`,
    },
  },
  poison: {
    level: "emergency",
    specialty: "General Medicine",
    label: { en: "Something poisonous swallowed", hinglish: "Zehreeli cheez nigalna", hi: "ज़हरीली चीज़ निगलना" },
    reply: {
      en: `Call 108 now and go to the nearest hospital. The free AIIMS poison helpline is ${POISON_LINE} (24x7).\n\nUntil then:\n• Do NOT make the person vomit. It can burn or block the airway.\n• Do not give milk, salt water or home remedies unless the helpline tells you to.\n• Take the bottle or packet with you.\n• If they are drowsy, lay them on their side.`,
      hinglish: `Abhi 108 par call kijiye aur turant nazdeeki hospital jaiye. AIIMS ki free poison helpline: ${POISON_LINE} (24x7).\n\nTab tak:\n• Ulti bilkul mat karwaiye. Isse gala jal sakta hai ya saans ruk sakti hai.\n• Doodh, namak ka paani ya gharelu nuskha mat dijiye, jab tak helpline na kahe.\n• Bottle ya packet saath le jaiye.\n• Susti aa rahi ho to karwat par litaiye.`,
      hi: `अभी 108 पर कॉल कीजिए और तुरंत नज़दीकी अस्पताल जाइए। AIIMS की मुफ़्त पॉइज़न हेल्पलाइन: ${POISON_LINE} (24x7)।\n\nतब तक:\n• उल्टी बिल्कुल मत करवाइए। इससे गला जल सकता है या सांस रुक सकती है।\n• दूध, नमक का पानी या घरेलू नुस्खा मत दीजिए, जब तक हेल्पलाइन न कहे।\n• बोतल या पैकेट साथ ले जाइए।\n• सुस्ती आ रही हो तो करवट पर लिटाइए।`,
    },
  },
  pregnancy_bleeding: {
    level: "emergency",
    specialty: "Gynecology & Obstetrics",
    label: { en: "Bleeding in pregnancy", hinglish: "Pregnancy mein khoon aana", hi: "गर्भावस्था में खून आना" },
    reply: {
      en: "Bleeding in pregnancy should be checked in a hospital now, even if it is little and there is no pain. Call 108, or 102 for the free ambulance for mothers.\n\nUntil then:\n• Lie down on your left side and rest.\n• Use a pad so the doctor can see how much there is.\n• Take your pregnancy card and reports. Do not go alone.",
      hinglish: "Pregnancy mein khoon aana abhi hospital mein dikhana zaroori hai, chahe thoda ho aur dard na ho. 108 par call kijiye, ya maa ke liye free ambulance 102.\n\nTab tak:\n• Baayi karwat let kar aaram kijiye.\n• Pad lagaiye, taaki doctor dekh sakein kitna khoon hai.\n• Pregnancy card aur reports saath le jaiye. Akele mat jaiye.",
      hi: "गर्भावस्था में खून आना अभी अस्पताल में दिखाना ज़रूरी है, चाहे थोड़ा हो और दर्द न हो। 108 पर कॉल कीजिए, या माँ के लिए मुफ़्त एम्बुलेंस 102।\n\nतब तक:\n• बाईं करवट लेटकर आराम कीजिए।\n• पैड लगाइए, ताकि डॉक्टर देख सकें कितना खून है।\n• गर्भावस्था कार्ड और रिपोर्ट साथ ले जाइए। अकेले मत जाइए।",
    },
  },
  electric_shock: {
    level: "emergency",
    specialty: "General Medicine",
    label: { en: "Electric shock", hinglish: "Current lagna", hi: "करंट लगना" },
    reply: {
      en: "First switch off the main power. Do not touch the person while they are still touching the current. Then call 108.\n\n• If they are not breathing, start pushing hard and fast in the centre of the chest until help comes.\n• Even if they look fine, get them checked in a hospital today. Current can affect the heart.",
      hinglish: "Pehle main switch band kijiye. Jab tak current se juda ho, mareez ko haath mat lagaiye. Phir 108 par call kijiye.\n\n• Saans nahi chal rahi ho to chhaati ke beech mein zor se aur tezi se dabate rahiye, jab tak madad na aaye.\n• Theek lage tab bhi aaj hi hospital mein dikhaiye. Current dil par asar kar sakta hai.",
      hi: "पहले मेन स्विच बंद कीजिए। जब तक करंट से जुड़ा हो, मरीज़ को हाथ मत लगाइए। फिर 108 पर कॉल कीजिए।\n\n• सांस नहीं चल रही हो तो छाती के बीच में ज़ोर से और तेज़ी से दबाते रहिए, जब तक मदद न आए।\n• ठीक लगे तब भी आज ही अस्पताल में दिखाइए। करंट दिल पर असर कर सकता है।",
    },
  },
  choking: {
    level: "emergency",
    specialty: "ENT",
    label: { en: "Something stuck in the throat", hinglish: "Gale mein kuch atakna", hi: "गले में कुछ अटकना" },
    reply: {
      en: "If the person can cough or speak, ask them to keep coughing. If they cannot breathe, cough or speak, call 108 now and:\n• Bend them forward and give 5 firm slaps between the shoulder blades.\n• Then give 5 quick inward and upward pushes above the navel. For a baby under 1 year or a pregnant woman, push on the chest instead.\n• Repeat until it comes out. Do not put a finger in blindly.",
      hinglish: "Agar khaans ya bol pa rahe hain to khaansne dijiye. Agar saans, khaansi ya awaaz nahi aa rahi to abhi 108 par call kijiye aur:\n• Aage jhukaakar peeth par, kandhon ke beech 5 baar zor se thapki dijiye.\n• Phir naabhi ke upar andar aur upar ki taraf 5 jhatke dijiye. 1 saal se chhote bachche ya pregnant mahila mein chhaati par dabaiye.\n• Nikalne tak dohraiye. Bina dekhe ungli mat daaliye.",
      hi: "अगर खांस या बोल पा रहे हैं तो खांसने दीजिए। अगर सांस, खांसी या आवाज़ नहीं आ रही तो अभी 108 पर कॉल कीजिए और:\n• आगे झुकाकर पीठ पर, कंधों के बीच 5 बार ज़ोर से थपकी दीजिए।\n• फिर नाभि के ऊपर अंदर और ऊपर की तरफ 5 झटके दीजिए। 1 साल से छोटे बच्चे या गर्भवती महिला में छाती पर दबाइए।\n• निकलने तक दोहराइए। बिना देखे उंगली मत डालिए।",
    },
  },
  animal_bite: {
    level: "today",
    specialty: "General Medicine",
    label: { en: "Animal bite or scratch", hinglish: "Jaanwar ka kaatna", hi: "जानवर का काटना" },
    reply: {
      en: "Please go to a hospital today for the rabies vaccine, even if the wound is small. Rabies can be prevented now, but it cannot be cured once it starts.\n\nDo this first:\n• Wash the wound with soap under running water for 15 minutes.\n• Do not put chilli, lime, turmeric or oil on it, and do not cover it tightly.\n• If it is bleeding a lot, or is on the face or neck, call 108.\n\nGovernment hospitals usually give the vaccine free.",
      hinglish: "Aaj hi hospital jaakar rabies ka tika lagwaiye, zakhm chhota ho tab bhi. Rabies ko abhi roka ja sakta hai, shuru hone ke baad iska ilaaj nahi hota.\n\nSabse pehle:\n• Zakhm ko behte paani mein sabun se 15 minute dhoiye.\n• Mirch, choona, haldi ya tel mat lagaiye, aur kas kar patti mat baandhiye.\n• Khoon zyada ho, ya chehre-gardan par kaata ho, to 108 par call kijiye.\n\nSarkari hospital mein tika aam taur par free lagta hai.",
      hi: "आज ही अस्पताल जाकर रेबीज का टीका लगवाइए, ज़ख्म छोटा हो तब भी। रेबीज को अभी रोका जा सकता है, शुरू होने के बाद इसका इलाज नहीं होता।\n\nसबसे पहले:\n• ज़ख्म को बहते पानी में साबुन से 15 मिनट धोइए।\n• मिर्च, चूना, हल्दी या तेल मत लगाइए, और कसकर पट्टी मत बांधिए।\n• खून ज़्यादा हो, या चेहरे-गर्दन पर काटा हो, तो 108 पर कॉल कीजिए।\n\nसरकारी अस्पताल में टीका आम तौर पर मुफ़्त लगता है।",
    },
  },
  no_urine: {
    level: "today",
    specialty: "Urology",
    label: { en: "No urine", hinglish: "Peshab band hona", hi: "पेशाब बंद होना" },
    reply: {
      en: "No urine for many hours should not wait. Please go to a hospital today. It can be a blockage or the kidneys, and both can be treated if seen early.\n\nCall 108 now if there is:\n• Strong pain or a tight, swollen lower belly.\n• Breathlessness, vomiting, drowsiness or confusion.\n• No urine for 8 hours or more.\n\nDo not take any medicine to bring urine on your own, and carry old reports with you.",
      hinglish: "Kai ghante se peshab na aaye to intezaar mat kijiye. Aaj hi hospital jaiye. Ye rukawat ho sakti hai ya kidney ki dikkat, aur jaldi dikhane par dono ka ilaaj hota hai.\n\nAbhi 108 par call kijiye agar:\n• Pet ke neeche tez dard ho ya pet tana hua lage.\n• Saans phoole, ulti ho, susti ya uljhan ho.\n• 8 ghante ya usse zyada se peshab bilkul na aaya ho.\n\nPeshab laane ki dawai khud se mat lijiye, aur purani report saath le jaiye.",
      hi: "कई घंटे से पेशाब न आए तो इंतज़ार मत कीजिए। आज ही अस्पताल जाइए। यह रुकावट हो सकती है या किडनी की दिक्कत, और जल्दी दिखाने पर दोनों का इलाज होता है।\n\nअभी 108 पर कॉल कीजिए अगर:\n• पेट के नीचे तेज दर्द हो या पेट तना हुआ लगे।\n• सांस फूले, उल्टी हो, सुस्ती या उलझन हो।\n• 8 घंटे या उससे ज़्यादा से पेशाब बिल्कुल न आया हो।\n\nपेशाब लाने की दवा खुद से मत लीजिए, और पुरानी रिपोर्ट साथ ले जाइए।",
    },
  },
  burn: {
    level: "today",
    specialty: "General Surgery",
    label: { en: "Burn", hinglish: "Jalna", hi: "जलना" },
    reply: {
      en: "Hold the burn under cool running water for 20 minutes, right now.\n\n• Remove rings and loose clothes, but not cloth stuck to the skin.\n• Do not put ice, toothpaste, ghee or turmeric on it. Do not burst blisters.\n• Cover it loosely with a clean cloth.\n\nCall 108 or go to a hospital now if it is bigger than the person's palm, on the face, hands, joints or private parts, from electricity or chemicals, or if it is a child or an elderly person.",
      hinglish: "Jali hui jagah ko abhi 20 minute tak thande behte paani ke neeche rakhiye.\n\n• Anguthi aur dheele kapde hataiye, par chamdi se chipka kapda mat kheenchiye.\n• Baraf, toothpaste, ghee ya haldi mat lagaiye. Chhale mat phodiye.\n• Saaf kapde se halka sa dhak dijiye.\n\nAbhi 108 par call kijiye ya hospital jaiye agar jala hua hissa hatheli se bada ho, chehre, haath, jod ya gupt ang par ho, bijli ya chemical se jala ho, ya bachcha ya buzurg ho.",
      hi: "जली हुई जगह को अभी 20 मिनट तक ठंडे बहते पानी के नीचे रखिए।\n\n• अंगूठी और ढीले कपड़े हटाइए, पर चमड़ी से चिपका कपड़ा मत खींचिए।\n• बर्फ, टूथपेस्ट, घी या हल्दी मत लगाइए। छाले मत फोड़िए।\n• साफ कपड़े से हल्का सा ढक दीजिए।\n\nअभी 108 पर कॉल कीजिए या अस्पताल जाइए अगर जला हुआ हिस्सा हथेली से बड़ा हो, चेहरे, हाथ, जोड़ या गुप्त अंग पर हो, बिजली या केमिकल से जला हो, या बच्चा या बुज़ुर्ग हो।",
    },
  },
  extra_dose: {
    level: "today",
    specialty: "General Medicine",
    label: { en: "Extra or wrong dose", hinglish: "Extra ya galat dawai", hi: "ज़्यादा या गलत दवा" },
    reply: {
      en: `Do not take any more of it for now. Call your doctor or the free AIIMS poison helpline ${POISON_LINE} (24x7) now, and tell them the medicine name, how much and when.\n\nCall 108 if there is drowsiness, fainting, shaking, sweating, fast or slow heartbeat, or trouble breathing.\n\nIf it was a sugar medicine, check your sugar now and every hour, eat something, and do not stay alone.`,
      hinglish: `Abhi aur dawai mat lijiye. Apne doctor ko ya AIIMS ki free poison helpline ${POISON_LINE} (24x7) par abhi call kijiye. Dawai ka naam, kitni li aur kab li, ye bataiye.\n\nSusti, behoshi, kaanpna, pasina, dhadkan tez ya dheemi, ya saans ki dikkat ho to 108 par call kijiye.\n\nSugar ki dawai thi to abhi aur har ghante sugar naapiye, kuch kha lijiye, aur akele mat rahiye.`,
      hi: `अभी और दवा मत लीजिए। अपने डॉक्टर को या AIIMS की मुफ़्त पॉइज़न हेल्पलाइन ${POISON_LINE} (24x7) पर अभी कॉल कीजिए। दवा का नाम, कितनी ली और कब ली, यह बताइए।\n\nसुस्ती, बेहोशी, कांपना, पसीना, धड़कन तेज़ या धीमी, या सांस की दिक्कत हो तो 108 पर कॉल कीजिए।\n\nशुगर की दवा थी तो अभी और हर घंटे शुगर नापिए, कुछ खा लीजिए, और अकेले मत रहिए।`,
    },
  },
};

const help = (kind: UrgentHelp["kind"]): UrgentHelp => ({ kind, ...HELP[kind] });

/** The model names the kind of danger; this picks the first aid. Without a clear match, the general advice is safest. */
function helpForDanger(kind: DangerKind, text: string): UrgentHelp {
  switch (kind) {
    case "heart attack": return help("heart_attack");
    case "stroke": return help("stroke");
    case "breathing":
    case "unconscious or fit": return help("not_breathing");
    case "heavy bleeding or injury": return help("bleeding");
    case "sugar emergency": return help("low_sugar");
    case "poison or bite": return help(/sa+[nm]?p|na+g\b|bi[ch]*h?u|snake|scorpion|सांप|साँप|नाग|बिच्छू/i.test(text) ? "snakebite" : /mak+h|bee\b|wasp|मक्खी|ततैया/i.test(text) ? "danger" : "poison");
    case "burn or shock": return /current|karant|bijli|shock|transformer|करंट|बिजली/i.test(text) ? help("electric_shock") : { ...help("burn"), level: "emergency" };
    case "pregnancy danger":
      if (/khoo?n|blood|bleed|खून|ब्लीड|रक्त/i.test(text)) return help("pregnancy_bleeding");
      return help(/labou?r|deliver|thaili|dard|pain|prasav|water\s+brok|प्रसव|डिलीवरी|दर्द|थैली/i.test(text) ? "labour" : "danger");
    default: return help("danger");
  }
}

/**
 * Exact first aid (snake bite, poison) wins; then "happening now"; then our own model, which has read
 * thousands of ways people describe danger; then things that need a doctor today.
 * The model can add an alarm, never remove one.
 */
export function detectUrgentHelp(raw: string): UrgentHelp | null {
  const specific = detectSpecific(raw);
  if (specific?.level === "emergency") return specific;
  const now = detectEmergencyNow(raw);
  if (now) return help(now);
  const read = readDanger(raw);
  // The rules already know a dog bite or a small burn: only strong signs of something worse overrule that.
  if (read?.alarm && !(specific && (specific.kind === "animal_bite" || read.danger < 0.8))) return read.kindShare >= 0.45 ? helpForDanger(read.kind, raw) : help("danger");
  return specific;
}

/** For the browser: open the 108 screen at once, without waiting for the network. */
export const isDangerNow = (raw: string): boolean => detectUrgentHelp(raw)?.level === "emergency";

function detectSpecific(raw: string): UrgentHelp | null {
  // Only the denied part is dropped: "khana nahi khaya aur saanp ne kaat liya" is still a snake bite.
  const text = raw.trim().replace(NOT_HAPPENED, " ").trim();
  if (!text || (PAST_OR_LEARNING.test(text) && !JUST_NOW.test(text))) return null;
  if (SNAKE_RE.test(text)) return help("snakebite");
  if (/\bover\s*dos\w*\b|ओवरडोज/i.test(text)) return help("overdose");

  const took = TOOK.test(text);
  if (took && CHEMICAL_RE.test(text) && !/\bacid\w*\s+(ki|ka|ke|medicine|tablet)\b/i.test(text)) return help("poison");
  if (took && MED_RE.test(text)) {
    const count = Number((text.match(COUNT_RE) ?? text.match(COUNT_HI_RE))?.[1] ?? 0);
    if (count >= 5 || MANY_RE.test(text)) return help("overdose");
    if (CHILD_RE.test(text) && /\b(galti|accident\w*|mistake|by\s+itself|khud\s+se|swallow\w*|nigal\w*)\b|गलती|निगल/i.test(text)) return help("poison");
  }
  if (PREGNANT_RE.test(text) && BLEED_RE.test(text)) return help("pregnancy_bleeding");
  if (SHOCK_RE.test(text)) return help("electric_shock");
  if (CHOKE_RE.test(text)) return help("choking");
  if (ANIMAL_RE.test(text)) return help("animal_bite");
  if (BURN_RE.test(text)) return help("burn");
  // Read the full message: "peshab nahi aa raha" is a denial that matters.
  if (NO_URINE_RE.test(raw) && !/dial[iy]s|डायलिसिस|jalan|जलन/i.test(raw)) return help("no_urine");
  if (EXTRA_DOSE_RE.test(text) && (MED_RE.test(text) || /dose|डोज/i.test(text))) return help("extra_dose");
  return null;
}
