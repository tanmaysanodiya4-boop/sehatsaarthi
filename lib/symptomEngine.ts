import { detectCompanionLang } from "./assistant/companion";
import { detectUrgentHelp, type UrgentHelp } from "./assistant/urgentHelp";
import { readDanger, readDepartments } from "./assistant/triageModel";
import { getAllSpecialties, getAllTreatments } from "./data";
import type { Lang } from "./i18n";
import {
  evaluateContextRelevance,
  extractFactsFromNormalized,
  matchConceptInClauses,
  normalizeMessage,
} from "./assistant/hinglishNormalizer";
import type {
  AssistantLang,
  ClarificationTopic,
  ConsultationStage,
  ContextRelevanceResult,
  ExtractedFacts,
  NormalizedMessage,
  OpenPromptKind,
} from "./assistant/types";

export type UrgencyLevel = "emergency" | "urgent" | "routine";

export interface SpecialtyMatch {
  specialty: string;
  score: number;
  matchedKeywords: string[];
}

export interface SymptomAnalysis {
  specialties: SpecialtyMatch[];
  primarySpecialty: string;
  urgency: UrgencyLevel;
  nextSteps: string[];
  redFlags: string[];
  confidence: number;
  matchedKeywords: string[];
  suggestedTreatmentId?: string;
  isSelfHarm: boolean;
  compassionateMessage?: string;
}

export interface ConversationSafetyAnalysis extends SymptomAnalysis {
  /** First-aid situation found by the safety net (poison, bite, burn and so on). */
  urgentHelp?: UrgentHelp;
  urgentHelpLang?: AssistantLang;
  /** An earlier message mentioned self-harm, and this one is a physical emergency. */
  selfHarmEarlier?: boolean;
  currentNormalized: NormalizedMessage;
  currentTurnFacts: ExtractedFacts;
  cumulativeFacts: ExtractedFacts;
  effectiveReplyLang: AssistantLang;
  topicSwitched: boolean;
  contextRelevance: ContextRelevanceResult;
  lastQuestionTopic?: ClarificationTopic;
}

interface SpecialtyRule {
  specialty: string;
  keywords: Array<{ term: string; weight: number }>;
}

const SELF_HARM_PATTERNS = [
  "suicide",
  "suicidal",
  "kill myself",
  "end my life",
  "want to die",
  "self harm",
  "self-harm",
  "hurt myself",
  "aatmahatya",
  "atmahatya",
  "khudkushi",
  "marna chahta",
  "marna chahti",
  "jeena nahi",
  "आत्महत्या",
  "खुदकुशी",
  "मरना चाहता",
  "मरना चाहती",
  "जीने की इच्छा नहीं",
];

/**
 * Whole-message regex safety net. The phrase/concept lists above match exact tokens and split
 * clauses on "and", so word forms ("ending my life", "chest hurts") and cross-clause combos
 * ("chest hurts and left arm numb") slipped through. These always run, never weaken safety.
 */
const SELF_HARM_REGEXES: RegExp[] = [
  /\b(end|ending|ended|take|taking|finish|finishing)\s+(?:my|apni|meri)?\s*(?:own\s+)?(?:life|zindagi)\b/i,
  /\bkill(?:ing)?\s+my\s*self\b/i,
  /\b(?:don'?t|do\s+not|dont|no\s+longer)\s+want\s+to\s+(?:live|be\s+alive|exist|wake\s+up)\b/i,
  /\bno\s+(?:reason|point)\s+(?:to|in)\s+(?:live|living|go\s+on)\b/i,
  /\bbetter\s+off\s+(?:dead|without\s+me)\b/i,
  /\bend\s+it\s+all\b/i,
  /\b(?:cut|slit|cutting)\s+my\s+(?:wrists?|veins?)\b|\b(?:maine|apni|meri)\s+(?:\S+\s+){0,3}nas\s+kaa?t\w*/i,
  /\bwants?\s+to\s+(?:die|kill\s+(?:him|her|them)\s*sel\w+)\b/i,
  /\bi\s*(?:am|'?m)\s+(?:already\s+|as\s+good\s+as\s+)?dead\b(?!\s+(?:tired|serious|sure|bored|yaa?r|bro|bhai|lol|dude|haha))/i,
  /\b(?:ph?aa?nsi|faa?nsi)\s+(?:laga\w*|le\w*)\s+(?:\S+\s+){0,2}(?:mann?|soch\w*|chaht\w*|dil)\b/i,
  /\b(?:cut|cutting|harm|harming|hurt|hurting)\s+my\s*self\b/i,
  /\bwish\s+i\s+(?:was|were)\s+dead\b/i,
  /\bmar\s+(?:jaun|jau|jaaun|jaana|jana)\s*(?:chahta|chahti|hai|ga|gi)?\b/i,
  /\bkhud\s+ko\s+(?:khatam|maar|maarna|marna)\b/i,
  /\bzindagi\s+(?:se\s+)?(?:tang|khatam|nahi\s+chahiye|bekar)\b/i,
  /\bjeene\s+ka\s+(?:mann?|dil)\s+nahi\b/i,
  /मर\s*जा(?:ऊं|उं|ऊँ|ना)/,
  /जीने\s+का\s+मन\s+नहीं/,
  /खुद\s+को\s+(?:खत्म|मार)/,
  /ज़?िंदगी\s+(?:से\s+)?(?:तंग|खत्म)/,
];

const CHEST_RE = /\b(?:chest|seene|seena|sina|chhati|chati)\b|सीने|सीना|छाती/i;
const CHEST_SYMPTOM_RE =
  /\b(?:chest|seene|seena|chhati)\s*(?:is\s+|mein\s+|me\s+|main\s+)?(?:hurt|hurts|hurting|pain|paining|tight|tightness|pressure|heavy|heaviness|squeez\w*|dard|bhari)|(?:pain|hurt|tightness|pressure|dard)\s+(?:in\s+)?(?:my\s+)?(?:chest|seene)\b|सीने\s*में\s*(?:दर्द|भारीपन)|छाती\s*में\s*दर्द/i;
const CARDIAC_COMPANION_RE =
  /\bleft\s+(?:arm|shoulder|hand)\b|\barm\s+(?:is\s+)?(?:numb|pain|tingl\w*|heavy)\b|\bjaw\b|\bsweat\w*\b|\bbreath\w*\b|\bpasina\b|\bsaans\b|\bbaa?ye[ny]?\s+haath\b|\bhaath\s+sunn\b|\bjabde?\b|बाएं\s*हाथ|हाथ\s*सुन्न|पसीना|सांस|जबड़/i;

export function regexSelfHarmHit(text: string): string | null {
  for (const re of SELF_HARM_REGEXES) {
    const m = text.match(re);
    if (m) return m[0].toLowerCase();
  }
  return null;
}

const NEG_WORD = String.raw`(?:no|not|never|without|nahi|nahin|nhi|na|bina|नहीं|बिना)`;
/** "no chest pain", "seene mein dard nahi", "pasina bhi nahi", "without sweating" */
function isNegatedNear(text: string, termRe: string): boolean {
  const before = new RegExp(String.raw`\b${NEG_WORD}\s+(?:\S+\s+){0,2}(?:${termRe})`, "i");
  const after = new RegExp(String.raw`(?:${termRe})\S*\s+(?:\S+\s+){0,3}?${NEG_WORD}(?:\s|$|[,.!?।])`, "i");
  return before.test(text) || after.test(text);
}
const CHEST_TERMS = String.raw`chest|seene|seena|chhati|सीने|छाती`;
const COMPANION_TERMS = String.raw`sweat|pasina|पसीना|breath|saans|सांस|arm|haath|हाथ|jaw|jabd|जबड़`;

export function regexCardiacEmergency(text: string): boolean {
  if (!(CHEST_RE.test(text) && CHEST_SYMPTOM_RE.test(text) && CARDIAC_COMPANION_RE.test(text))) return false;
  if (isNegatedNear(text, CHEST_TERMS)) return false;
  if (isNegatedNear(text, COMPANION_TERMS)) return false;
  return true;
}

export function regexChestSymptom(text: string): boolean {
  return CHEST_SYMPTOM_RE.test(text);
}

interface EmergencyRule {
  labelEn: string;
  labelHi: string;
  specialty: string;
  patterns: string[];
}

const EMERGENCY_RULES: EmergencyRule[] = [
  {
    labelEn: "Possible cardiac emergency (chest pain with sweating or breathlessness)",
    labelHi: "संभावित हृदय आपातकाल (सीने में दर्द के साथ पसीना या सांस फूलना)",
    specialty: "Cardiology",
    patterns: [
      "chest pain with sweating",
      "chest pain and sweating",
      "chest pain with breathlessness",
      "crushing chest pain",
      "seene mein dard aur pasina",
      "seene me dard aur pasina",
      "seene mein dard aur saans",
      "सीने में दर्द और पसीना",
      "सीने में दर्द और सांस",
      "सीने में तेज दर्द",
      "सीने में दर्द के साथ सांस",
    ],
  },
  {
    labelEn: "Severe breathing difficulty",
    labelHi: "गंभीर सांस लेने में तकलीफ",
    specialty: "Pulmonology",
    patterns: [
      "trouble breathing",
      "can't breathe",
      "cannot breathe",
      "difficulty breathing",
      "severe breathlessness",
      "saans nahi aa rahi",
      "saans lene mein dikkat",
      "saans phool rahi",
      "dam ghut raha",
      "सांस नहीं आ रही",
      "सांस लेने में बहुत तकलीफ",
      "दम घुट रहा",
    ],
  },
  {
    labelEn: "Possible stroke signs (face drooping, slurred speech, one-sided weakness)",
    labelHi: "संभावित स्ट्रोक के संकेत (चेहरा टेढ़ा, बोलने में दिक्कत, एक तरफ कमजोरी)",
    specialty: "Neurology",
    patterns: [
      "face drooping",
      "slurred speech",
      "one-sided weakness",
      "one sided weakness",
      "sudden paralysis",
      "chehra tedha",
      "bolne mein dikkat",
      "ek taraf kamzori",
      "चेहरा टेढ़ा",
      "बोलने में दिक्कत",
      "एक तरफ कमजोरी",
    ],
  },
  {
    labelEn: "Heavy or uncontrolled bleeding",
    labelHi: "अत्यधिक या अनियंत्रित रक्तस्राव",
    specialty: "General Surgery",
    patterns: [
      "heavy bleeding",
      "severe bleeding",
      "uncontrolled bleeding",
      "bahut khoon",
      "khoon nahi ruk",
      "अधिक रक्तस्राव",
      "बहुत खून बह",
    ],
  },
  {
    labelEn: "Loss of consciousness or unresponsiveness",
    labelHi: "बेहोशी या होश में न होना",
    specialty: "Neurology",
    patterns: [
      "unconscious",
      "unconsciousness",
      "not waking up",
      "passed out",
      "behosh",
      "hosh nahi",
      "बेहोश",
      "बेहोशी",
      "होश नहीं",
    ],
  },
  {
    labelEn: "Active seizure or convulsions",
    labelHi: "दौरा पड़ना या झटके आना",
    specialty: "Neurology",
    patterns: [
      "seizure",
      "convulsion",
      "fits",
      "mirgi ka daura",
      "daura pad",
      "मिर्गी का दौरा",
      "दौरा पड़",
    ],
  },
  {
    labelEn: "Suspected poisoning or chemical ingestion",
    labelHi: "संभावित विषाक्तता या जहर निगलना",
    specialty: "General Medicine",
    patterns: [
      "poison",
      "poisoning",
      "swallowed chemical",
      "zeher",
      "जहर",
      "विष",
    ],
  },
  {
    labelEn: "Severe head injury or trauma",
    labelHi: "सिर पर गंभीर चोट",
    specialty: "Neurology",
    patterns: [
      "severe head injury",
      "head trauma",
      "bleeding from head",
      "sir par chot",
      "sir mein chot",
      "सिर पर गंभीर चोट",
      "सिर में चोट",
    ],
  },
  {
    labelEn: "Severe burns",
    labelHi: "गंभीर रूप से जलना",
    specialty: "General Surgery",
    patterns: [
      "severe burn",
      "severe burns",
      "burnt badly",
      "bahut jal gaya",
      "गंभीर जलन",
      "आग से झुलस",
    ],
  },
];

const URGENT_PATTERNS = [
  "high fever",
  "tez bukhar",
  "तेज बुखार",
  "तेज़ बुखार",
  "fever for 3 days",
  "chest pain",
  "seene mein dard",
  "seene me dard",
  "सीने में दर्द",
  "severe pain",
  "tez dard",
  "तेज दर्द",
  "vomiting blood",
  "blood in urine",
  "peshab mein khoon",
  "पेशाब में खून",
  "persistent vomiting",
  "pregnant bleeding",
  "fracture",
  "haddi toot",
  "हड्डी टूट",
  "dengue",
  "डेंगू",
  "dehydration",
  "vision loss",
  "sudden blurry",
  "अचानक धुंधला",
];

/**
 * 14-specialty EN / Hindi (Devanagari) / Hinglish keyword rules aligned
 * directly with specialties present in /data/hospitals.json.
 */
const SPECIALTY_RULES: SpecialtyRule[] = [
  {
    specialty: "Cardiology",
    keywords: [
      { term: "chest pain", weight: 4 },
      { term: "chest hurt", weight: 4 },
      { term: "chest tight", weight: 4 },
      { term: "seene mein dard", weight: 4 },
      { term: "seene me dard", weight: 4 },
      { term: "सीने में दर्द", weight: 4 },
      { term: "heart", weight: 3 },
      { term: "cardiac", weight: 4 },
      { term: "angioplasty", weight: 4 },
      { term: "stent", weight: 3 },
      { term: "ecg", weight: 3 },
      { term: "echo", weight: 2 },
      { term: "palpitation", weight: 3 },
      { term: "dhadkan", weight: 3 },
      { term: "धड़कन", weight: 3 },
      { term: "दिल", weight: 3 },
      { term: "blood pressure", weight: 2 },
      { term: "bp high", weight: 2 },
    ],
  },
  {
    specialty: "Pulmonology",
    keywords: [
      { term: "breathing", weight: 3 },
      { term: "breathless", weight: 4 },
      { term: "asthma", weight: 4 },
      { term: "wheezing", weight: 3 },
      { term: "pneumonia", weight: 4 },
      { term: "saans", weight: 3 },
      { term: "dama", weight: 4 },
      { term: "सांस", weight: 3 },
      { term: "साँस", weight: 3 },
      { term: "दमा", weight: 4 },
      { term: "chronic cough", weight: 3 },
      { term: "lungs", weight: 3 },
      { term: "phephde", weight: 3 },
      { term: "फेफड़े", weight: 3 },
    ],
  },
  {
    specialty: "Orthopedics",
    keywords: [
      { term: "knee", weight: 4 },
      { term: "joint pain", weight: 4 },
      { term: "joints", weight: 3 },
      { term: "fracture", weight: 4 },
      { term: "bone", weight: 3 },
      { term: "spine", weight: 3 },
      { term: "back pain", weight: 3 },
      { term: "sprain", weight: 3 },
      { term: "arthritis", weight: 3 },
      { term: "ghutne", weight: 4 },
      { term: "ghutna", weight: 4 },
      { term: "jodo", weight: 4 },
      { term: "haddi", weight: 4 },
      { term: "kamar dard", weight: 3 },
      { term: "घुटने", weight: 4 },
      { term: "जोड़ों", weight: 4 },
      { term: "हड्डी", weight: 4 },
      { term: "कमर दर्द", weight: 3 },
    ],
  },
  {
    specialty: "Gynecology & Obstetrics",
    keywords: [
      { term: "pregnancy", weight: 4 },
      { term: "pregnant", weight: 4 },
      { term: "delivery", weight: 4 },
      { term: "c-section", weight: 4 },
      { term: "caesarean", weight: 4 },
      { term: "period", weight: 3 },
      { term: "periods", weight: 3 },
      { term: "maternity", weight: 4 },
      { term: "garbh", weight: 4 },
      { term: "prasav", weight: 4 },
      { term: "mahavari", weight: 3 },
      { term: "गर्भावस्था", weight: 4 },
      { term: "गर्भवती", weight: 4 },
      { term: "प्रसव", weight: 4 },
      { term: "माहवारी", weight: 3 },
    ],
  },
  {
    specialty: "General Surgery",
    keywords: [
      { term: "appendicitis", weight: 4 },
      { term: "appendix", weight: 4 },
      { term: "hernia", weight: 4 },
      { term: "gallbladder", weight: 4 },
      { term: "stomach pain", weight: 3 },
      { term: "abdominal pain", weight: 3 },
      { term: "surgery", weight: 3 },
      { term: "operation", weight: 2 },
      { term: "lump", weight: 3 },
      { term: "pet dard", weight: 3 },
      { term: "pet mein dard", weight: 3 },
      { term: "pet me dard", weight: 3 },
      { term: "पेट दर्द", weight: 3 },
      { term: "पेट में दर्द", weight: 3 },
      { term: "हर्निया", weight: 4 },
      { term: "ऑपरेशन", weight: 2 },
    ],
  },
  {
    specialty: "Ophthalmology",
    keywords: [
      { term: "eye", weight: 4 },
      { term: "eyes", weight: 4 },
      { term: "cataract", weight: 4 },
      { term: "vision", weight: 3 },
      { term: "blurry", weight: 3 },
      { term: "aankh", weight: 4 },
      { term: "aankhon", weight: 4 },
      { term: "motiyabind", weight: 4 },
      { term: "nazar", weight: 3 },
      { term: "आंख", weight: 4 },
      { term: "आँख", weight: 4 },
      { term: "मोतियाबिंद", weight: 4 },
      { term: "धुंधला", weight: 3 },
    ],
  },
  {
    specialty: "Pediatrics",
    keywords: [
      { term: "child", weight: 4 },
      { term: "baby", weight: 4 },
      { term: "infant", weight: 4 },
      { term: "newborn", weight: 4 },
      { term: "toddler", weight: 4 },
      { term: "nicu", weight: 4 },
      { term: "kid", weight: 3 },
      { term: "bacha", weight: 4 },
      { term: "bacche", weight: 4 },
      { term: "shishu", weight: 4 },
      { term: "बच्चा", weight: 4 },
      { term: "बच्चे", weight: 4 },
      { term: "शिशु", weight: 4 },
    ],
  },
  {
    specialty: "Neurology",
    keywords: [
      { term: "stroke", weight: 4 },
      { term: "migraine", weight: 4 },
      { term: "headache", weight: 3 },
      { term: "dizzy", weight: 3 },
      { term: "dizziness", weight: 3 },
      { term: "seizure", weight: 4 },
      { term: "numbness", weight: 3 },
      { term: "paralysis", weight: 4 },
      { term: "sar dard", weight: 3 },
      { term: "sir dard", weight: 3 },
      { term: "chakkar", weight: 3 },
      { term: "mirgi", weight: 4 },
      { term: "lakwa", weight: 4 },
      { term: "सिर दर्द", weight: 3 },
      { term: "चक्कर", weight: 3 },
      { term: "मिर्गी", weight: 4 },
      { term: "लकवा", weight: 4 },
    ],
  },
  {
    specialty: "Nephrology",
    keywords: [
      { term: "dialysis", weight: 5 },
      { term: "kidney failure", weight: 4 },
      { term: "kidney disease", weight: 4 },
      { term: "kidney kharab", weight: 5 },
      { term: "kidney", weight: 2 },
      { term: "less urine", weight: 5 },
      { term: "foamy urine", weight: 5 },
      { term: "peshab kam", weight: 6 },
      { term: "kam peshab", weight: 6 },
      { term: "jhaagdar peshab", weight: 6 },
      { term: "किडनी खराब", weight: 5 },
      { term: "किडनी", weight: 2 },
      { term: "पेशाब कम", weight: 6 },
      { term: "कम पेशाब", weight: 6 },
      { term: "creatinine", weight: 4 },
      { term: "nephrology", weight: 4 },
      { term: "gurda", weight: 3 },
      { term: "गुर्दा", weight: 3 },
      { term: "डायलिसिस", weight: 5 },
    ],
  },
  {
    specialty: "Urology",
    keywords: [
      { term: "kidney stone", weight: 5 },
      { term: "burning urine", weight: 4 },
      { term: "urine", weight: 3 },
      { term: "urinary", weight: 3 },
      { term: "prostate", weight: 4 },
      { term: "pathri", weight: 4 },
      { term: "peshab", weight: 4 },
      { term: "jalan", weight: 2 },
      { term: "पथरी", weight: 4 },
      { term: "पेशाब", weight: 4 },
    ],
  },
  {
    specialty: "ENT",
    keywords: [
      { term: "ear pain", weight: 4 },
      { term: "ear", weight: 3 },
      { term: "throat", weight: 3 },
      { term: "tonsil", weight: 4 },
      { term: "tonsils", weight: 4 },
      { term: "sinus", weight: 4 },
      { term: "hearing", weight: 3 },
      { term: "kaan", weight: 4 },
      { term: "gala", weight: 3 },
      { term: "naak", weight: 3 },
      { term: "कान", weight: 4 },
      { term: "गला", weight: 3 },
      { term: "नाक", weight: 3 },
      { term: "टॉन्सिल", weight: 4 },
    ],
  },
  {
    specialty: "Dental",
    keywords: [
      { term: "tooth", weight: 4 },
      { term: "toothache", weight: 4 },
      { term: "dental", weight: 4 },
      { term: "root canal", weight: 5 },
      { term: "gum", weight: 3 },
      { term: "cavity", weight: 4 },
      { term: "daant", weight: 4 },
      { term: "masoode", weight: 4 },
      { term: "दांत", weight: 4 },
      { term: "दाँत", weight: 4 },
      { term: "मसूड़े", weight: 4 },
    ],
  },
  {
    specialty: "Radiology & Diagnostics",
    keywords: [
      { term: "mri", weight: 5 },
      { term: "ct scan", weight: 5 },
      { term: "x-ray", weight: 4 },
      { term: "ultrasound", weight: 4 },
      { term: "sonography", weight: 4 },
      { term: "एमआरआई", weight: 5 },
      { term: "सीटी स्कैन", weight: 5 },
      { term: "एक्स-रे", weight: 4 },
    ],
  },
  {
    specialty: "Dermatology",
    keywords: [
      { term: "skin rash", weight: 4 },
      { term: "rash", weight: 4 },
      { term: "itching", weight: 4 },
      { term: "eczema", weight: 4 },
      { term: "psoriasis", weight: 4 },
      { term: "fungal", weight: 4 },
      { term: "acne", weight: 4 },
      { term: "allergy", weight: 3 },
      { term: "kharish", weight: 4 },
      { term: "khujli", weight: 4 },
      { term: "daag", weight: 3 },
      { term: "twacha", weight: 4 },
      { term: "खुजली", weight: 4 },
      { term: "दाद", weight: 4 },
      { term: "त्वचा", weight: 4 },
      { term: "चर्म रोग", weight: 4 },
    ],
  },
  {
    specialty: "Psychiatry",
    keywords: [
      { term: "psychiatrist", weight: 5 },
      { term: "depression", weight: 4 },
      { term: "depressed", weight: 4 },
      { term: "panic attack", weight: 4 },
      { term: "bipolar", weight: 4 },
      { term: "ocd", weight: 4 },
      { term: "adhd", weight: 4 },
      { term: "insomnia", weight: 3 },
      { term: "addiction", weight: 4 },
      { term: "de-addiction", weight: 5 },
      { term: "avsaad", weight: 4 },
      { term: "manochikitsak", weight: 5 },
      { term: "mansik", weight: 3 },
      { term: "nasha mukti", weight: 5 },
      { term: "डिप्रेशन", weight: 4 },
      { term: "अवसाद", weight: 4 },
      { term: "मनोचिकित्सक", weight: 5 },
      { term: "मानसिक", weight: 4 },
      { term: "नशा मुक्ति", weight: 5 },
    ],
  },
  {
    specialty: "Clinical Psychology/Counselling",
    keywords: [
      { term: "psychologist", weight: 5 },
      { term: "counsellor", weight: 5 },
      { term: "counselor", weight: 5 },
      { term: "counselling", weight: 5 },
      { term: "counseling", weight: 5 },
      { term: "psychotherapy", weight: 5 },
      { term: "therapy", weight: 4 },
      { term: "anxiety", weight: 3 },
      { term: "ghabrahat", weight: 3 },
      { term: "paramarsh", weight: 4 },
      { term: "परामर्श", weight: 4 },
      { term: "घबराहट", weight: 3 },
      { term: "चिंता", weight: 3 },
    ],
  },
  {
    specialty: "Gastroenterology",
    keywords: [
      { term: "endoscopy", weight: 5 },
      { term: "colonoscopy", weight: 5 },
      { term: "acidity", weight: 4 },
      { term: "gerd", weight: 4 },
      { term: "heartburn", weight: 4 },
      { term: "ulcer", weight: 4 },
      { term: "jaundice", weight: 4 },
      { term: "fatty liver", weight: 4 },
      { term: "hepatitis", weight: 4 },
      { term: "piliya", weight: 4 },
      { term: "gas", weight: 3 },
      { term: "kabz", weight: 4 },
      { term: "एसिडिटी", weight: 4 },
      { term: "पीलिया", weight: 4 },
      { term: "लिवर", weight: 4 },
      { term: "एंडोस्कोपी", weight: 5 },
    ],
  },
  {
    specialty: "Endocrinology",
    keywords: [
      { term: "thyroid", weight: 4 },
      { term: "tsh", weight: 4 },
      { term: "hba1c", weight: 4 },
      { term: "hormone", weight: 4 },
      { term: "endocrinologist", weight: 5 },
      { term: "diabetes specialist", weight: 5 },
      { term: "थायरॉइड", weight: 4 },
      { term: "हार्मोन", weight: 4 },
    ],
  },
  {
    specialty: "Oncology",
    keywords: [
      { term: "cancer", weight: 5 },
      { term: "chemotherapy", weight: 5 },
      { term: "radiotherapy", weight: 5 },
      { term: "tumor", weight: 4 },
      { term: "oncology", weight: 5 },
      { term: "biopsy", weight: 3 },
      { term: "कैंसर", weight: 5 },
      { term: "कीमोथेरेपी", weight: 5 },
      { term: "रेडियोथेरेपी", weight: 5 },
    ],
  },
  {
    specialty: "Physiotherapy",
    keywords: [
      { term: "physiotherapy", weight: 5 },
      { term: "physio", weight: 5 },
      { term: "rehab", weight: 4 },
      { term: "stiffness", weight: 3 },
      { term: "फिजियोथेरेपी", weight: 5 },
    ],
  },
  {
    specialty: "Plastic & Burns",
    keywords: [
      { term: "burn", weight: 4 },
      { term: "burns", weight: 5 },
      { term: "scald", weight: 4 },
      { term: "skin graft", weight: 5 },
      { term: "jal gaya", weight: 4 },
      { term: "जलना", weight: 4 },
      { term: "झुलस", weight: 4 },
    ],
  },
  {
    specialty: "Neonatology (NICU)",
    keywords: [
      { term: "nicu", weight: 5 },
      { term: "premature baby", weight: 5 },
      { term: "newborn icu", weight: 5 },
      { term: "navjat", weight: 4 },
      { term: "नवजात", weight: 4 },
    ],
  },
  {
    specialty: "Pathology",
    keywords: [
      { term: "cbc", weight: 5 },
      { term: "blood test", weight: 5 },
      { term: "lipid profile", weight: 5 },
      { term: "liver function", weight: 4 },
      { term: "kidney function", weight: 4 },
      { term: "thyroid test", weight: 4 },
      { term: "hba1c test", weight: 5 },
      { term: "खून की जांच", weight: 5 },
      { term: "लैब टेस्ट", weight: 5 },
    ],
  },
  {
    specialty: "General Medicine",
    keywords: [
      { term: "fever", weight: 3 },
      { term: "body ache", weight: 3 },
      { term: "cough", weight: 2 },
      { term: "cold", weight: 2 },
      { term: "dengue", weight: 4 },
      { term: "typhoid", weight: 4 },
      { term: "vomiting", weight: 3 },
      { term: "diarrhea", weight: 3 },
      { term: "weakness", weight: 2 },
      { term: "bukhar", weight: 3 },
      { term: "ulti", weight: 3 },
      { term: "dast", weight: 3 },
      { term: "kamzori", weight: 2 },
      { term: "बुखार", weight: 3 },
      { term: "खांसी", weight: 2 },
      { term: "उल्टी", weight: 3 },
      { term: "दस्त", weight: 3 },
      { term: "कमजोरी", weight: 2 },
    ],
  },
];

const TREATMENT_HINTS: Array<{ keywords: string[]; treatmentId: string }> = [
  { keywords: ["cataract", "motiyabind", "मोतियाबिंद"], treatmentId: "trt-08" },
  { keywords: ["knee replacement", "knee pain", "ghutne", "घुटने"], treatmentId: "trt-07" },
  { keywords: ["mri", "एमआरआई"], treatmentId: "trt-02" },
  { keywords: ["ct scan", "सीटी स्कैन"], treatmentId: "trt-03" },
  { keywords: ["appendicitis", "appendix", "अपेन्डिक्स"], treatmentId: "trt-04" },
  { keywords: ["normal delivery", "delivery", "प्रसव"], treatmentId: "trt-05" },
  { keywords: ["c-section", "caesarean"], treatmentId: "trt-06" },
  { keywords: ["angioplasty", "stent", "heart"], treatmentId: "trt-09" },
  { keywords: ["dialysis", "डायलिसिस"], treatmentId: "trt-10" },
  { keywords: ["fracture", "haddi", "हड्डी"], treatmentId: "trt-11" },
  { keywords: ["gallbladder"], treatmentId: "trt-12" },
  { keywords: ["hernia", "हर्निया"], treatmentId: "trt-13" },
  { keywords: ["kidney stone", "pathri", "पथरी"], treatmentId: "trt-14" },
  { keywords: ["dengue", "fever", "bukhar", "बुखार", "डेंगू"], treatmentId: "trt-15" },
  { keywords: ["tonsil", "टॉन्सिल"], treatmentId: "trt-16" },
  { keywords: ["audiometry", "hearing test"], treatmentId: "trt-107" },
  { keywords: ["root canal", "tooth", "daant", "दांत"], treatmentId: "trt-17" },
  { keywords: ["nicu", "newborn"], treatmentId: "trt-18" },
  { keywords: ["stroke", "lakwa", "लकवा"], treatmentId: "trt-19" },
  { keywords: ["ecg"], treatmentId: "trt-136" },
  { keywords: ["echo", "cardiac workup"], treatmentId: "trt-20" },
  { keywords: ["psychiatrist", "depression", "avsaad", "डिप्रेशन"], treatmentId: "trt-101" },
  { keywords: ["counselling", "counseling", "psychotherapy", "therapy", "psychologist", "anxiety"], treatmentId: "trt-105" },
  { keywords: ["addiction", "rehab", "nasha mukti"], treatmentId: "trt-104" },
  { keywords: ["rash", "skin", "kharish", "khujli", "itching", "खुजली"], treatmentId: "trt-108" },
  { keywords: ["glaucoma"], treatmentId: "trt-110" },
  { keywords: ["spectacle", "eye test", "chashma"], treatmentId: "trt-111" },
  { keywords: ["colonoscopy"], treatmentId: "trt-120" },
  { keywords: ["endoscopy", "acidity", "gerd", "एसिडिटी"], treatmentId: "trt-100" },
  { keywords: ["thyroid", "थायरॉइड"], treatmentId: "trt-135" },
  { keywords: ["chemotherapy", "कीमोथेरेपी"], treatmentId: "trt-124" },
  { keywords: ["radiotherapy", "रेडियोथेरेपी"], treatmentId: "trt-125" },
  { keywords: ["cancer screening", "cancer"], treatmentId: "trt-126" },
  { keywords: ["physiotherapy", "physio", "फिजियोथेरेपी"], treatmentId: "trt-127" },
  { keywords: ["burn", "burns", "जलना"], treatmentId: "trt-128" },
  { keywords: ["cbc", "blood test", "खून की जांच"], treatmentId: "trt-132" },
  { keywords: ["hba1c", "blood sugar", "diabetes"], treatmentId: "trt-133" },
  { keywords: ["x-ray", "एक्स-रे"], treatmentId: "trt-138" },
  { keywords: ["ultrasound", "sonography"], treatmentId: "trt-139" },
];

function findMatchingTreatmentId(
  normalizedText: string,
  canonicalRomanText: string,
  primarySpecialty: string
): string | undefined {
  const treatments = getAllTreatments();
  const combined = `${normalizedText} ${canonicalRomanText}`;
  for (const hint of TREATMENT_HINTS) {
    if (hint.keywords.some((k) => combined.includes(k))) {
      if (treatments.some((t) => t.id === hint.treatmentId)) {
        return hint.treatmentId;
      }
    }
  }
  const bySpec = treatments.find(
    (t) => t.specialty.toLowerCase() === primarySpecialty.toLowerCase()
  );
  return bySpec?.id ?? treatments[0]?.id;
}

const SELF_HARM_CONCEPT_GROUPS: string[][] = [
  ["suicide"],
  ["suicidal"],
  ["kill", "myself"],
  ["end", "life"],
  ["want", "die"],
  ["self", "harm"],
  ["hurt", "myself"],
  ["aatmahatya"],
  ["khudkushi"],
  ["marna", "chahta"],
  ["marna", "chahti"],
  ["jeena", "nahi"],
  ["zindagi", "khatam"],
  ["life", "khatam"],
  ["sab", "khatam", "jeena"],
  ["आत्महत्या"],
  ["खुदकुशी"],
  ["मरना", "चाहता"],
  ["मरना", "चाहती"],
  ["जीने", "इच्छा", "नहीं"],
];

interface EmergencyConceptRule {
  labelEn: string;
  labelHi: string;
  labelHinglish: string;
  specialty: string;
  groups: string[][];
}

const EMERGENCY_CONCEPT_RULES: EmergencyConceptRule[] = [
  {
    labelEn: "Possible stroke signs (face drooping, slurred speech, one-sided weakness)",
    labelHi: "संभावित स्ट्रोक के संकेत (चेहरा टेढ़ा, बोलने में दिक्कत, एक तरफ कमजोरी)",
    labelHinglish: "Stroke ke lakshan (chehra tedha, bolne me dikkat, ek taraf kamzori)",
    specialty: "Neurology",
    groups: [
      ["face", "droop"],
      ["slurred", "speech"],
      ["one", "sided", "weakness"],
      ["sudden", "paralysis"],
      ["chehra", "tedha"],
      ["bolne", "dikkat"],
      ["ek", "taraf", "kamzori"],
    ],
  },
  {
    labelEn: "Heavy or uncontrolled bleeding",
    labelHi: "अत्यधिक या अनियंत्रित रक्तस्राव",
    labelHinglish: "Bahut zyada ya na rukne wala khoon (bleeding)",
    specialty: "General Surgery",
    groups: [
      ["heavy", "bleeding"],
      ["severe", "bleeding"],
      ["uncontrolled", "bleeding"],
      ["bahut", "khoon"],
      ["khoon", "nahi", "ruk"],
    ],
  },
  {
    labelEn: "Loss of consciousness or unresponsiveness",
    labelHi: "बेहोशी या होश में न होना",
    labelHinglish: "Behoshi ya hosh mein na hona",
    specialty: "Neurology",
    groups: [
      ["unconscious"],
      ["unconsciousness"],
      ["passed", "out"],
      ["behosh"],
      ["hosh", "nahi"],
    ],
  },
  {
    labelEn: "Active seizure or convulsions",
    labelHi: "दौरा पड़ना या झटके आना",
    labelHinglish: "Mirgi ya jhatke / daura padna",
    specialty: "Neurology",
    groups: [["seizure"], ["convulsion"], ["fits"], ["mirgi"], ["daura"]],
  },
  {
    labelEn: "Suspected poisoning or chemical ingestion",
    labelHi: "संभावित विषाक्तता या जहर निगलना",
    labelHinglish: "Zeher ya chemical nigalne ka khatra",
    specialty: "General Medicine",
    groups: [["poison"], ["poisoning"], ["zeher"]],
  },
  {
    labelEn: "Severe head injury or trauma",
    labelHi: "सिर पर गंभीर चोट",
    labelHinglish: "Sir par gambhir chot",
    specialty: "Neurology",
    groups: [
      ["head", "injury"],
      ["head", "trauma"],
      ["sir", "chot"],
    ],
  },
  {
    labelEn: "Severe burns",
    labelHi: "गंभीर रूप से जलना",
    labelHinglish: "Gambhir jalna (severe burns)",
    specialty: "General Surgery",
    groups: [["severe", "burn"], ["severe", "burns"], ["bahut", "jal", "gaya"]],
  },
];

const CONCEPT_TO_SPECIALTY: Record<
  string,
  Array<{ specialty: string; weight: number }>
> = {
  chest_pain: [{ specialty: "Cardiology", weight: 4 }],
  sweating: [{ specialty: "Cardiology", weight: 2 }],
  palpitations: [{ specialty: "Cardiology", weight: 3 }],
  high_bp: [
    { specialty: "Cardiology", weight: 3 },
    { specialty: "General Medicine", weight: 2 },
  ],
  breathing_difficulty: [{ specialty: "Pulmonology", weight: 4 }],
  cough: [
    { specialty: "General Medicine", weight: 2 },
    { specialty: "Pulmonology", weight: 1 },
  ],
  fever: [{ specialty: "General Medicine", weight: 3 }],
  headache: [
    { specialty: "Neurology", weight: 3 },
    { specialty: "General Medicine", weight: 1 },
  ],
  dizziness: [
    { specialty: "Neurology", weight: 3 },
    { specialty: "General Medicine", weight: 1 },
  ],
  abdominal_pain: [
    { specialty: "General Surgery", weight: 3 },
    { specialty: "General Medicine", weight: 1 },
  ],
  vomiting: [{ specialty: "General Medicine", weight: 3 }],
  diarrhea: [{ specialty: "General Medicine", weight: 3 }],
  acidity_gerd: [{ specialty: "Gastroenterology", weight: 4 }],
  joint_knee_pain: [{ specialty: "Orthopedics", weight: 4 }],
  back_spine_pain: [{ specialty: "Orthopedics", weight: 3 }],
  fracture_trauma: [{ specialty: "Orthopedics", weight: 4 }],
  urinary_symptoms: [{ specialty: "Urology", weight: 4 }],
  kidney_stone_pain: [{ specialty: "Urology", weight: 5 }],
  skin_rash_itching: [{ specialty: "Dermatology", weight: 4 }],
  eye_vision: [{ specialty: "Ophthalmology", weight: 4 }],
  ear_throat_pain: [{ specialty: "ENT", weight: 4 }],
  tooth_gum_pain: [{ specialty: "Dental", weight: 4 }],
  pregnancy_concern: [{ specialty: "Gynecology & Obstetrics", weight: 4 }],
  period_concern: [{ specialty: "Gynecology & Obstetrics", weight: 3 }],
  high_sugar: [
    { specialty: "Endocrinology", weight: 3 },
    { specialty: "General Medicine", weight: 3 },
  ],
  weakness_fatigue: [{ specialty: "General Medicine", weight: 2 }],
};

/**
 * Prevents negated literal phrases ("no chest pain", "seene mein dard nahi hai")
 * from falsely scoring or escalating urgency.
 */
const LITERAL_TO_CONCEPT_GUARD: Record<string, string> = {
  "chest pain": "chest_pain",
  "seene mein dard": "chest_pain",
  "seene me dard": "chest_pain",
  "सीने में दर्द": "chest_pain",
  "fever": "fever",
  "bukhar": "fever",
  "बुखार": "fever",
  "breathing": "breathing_difficulty",
  "breathless": "breathing_difficulty",
  "saans": "breathing_difficulty",
  "सांस": "breathing_difficulty",
  "pet dard": "abdominal_pain",
  "pet mein dard": "abdominal_pain",
  "stomach pain": "abdominal_pain",
  "vomiting": "vomiting",
  "ulti": "vomiting",
};

function buildNextSteps(
  specialty: string,
  urgency: UrgencyLevel,
  lang: AssistantLang
): string[] {
  if (lang === "hi") {
    if (urgency === "emergency") {
      return [
        "तुरंत 108 (एम्बुलेंस) या 112 पर कॉल करें।",
        `नज़दीकी 24x7 आपातकालीन अस्पताल (${specialty} सुविधा वाले) पहुंचें।`,
        "रोगी को शांत रखें और स्वयं वाहन न चलाएं।",
      ];
    }
    if (urgency === "urgent") {
      return [
        `अगले 24 घंटों के भीतर ${specialty} विशेषज्ञ से परामर्श लें।`,
        "यदि लक्षण बढ़ें तो तुरंत आपातकालीन विभाग जाएं।",
        "पिछली जांच रिपोर्ट और दवाइयों की सूची साथ ले जाएं।",
      ];
    }
    return [
      `${specialty} विभाग में ओपीडी अपॉइंटमेंट बुक करें।`,
      "जाने से पहले अस्पताल का अनुमानित खर्च और उपलब्ध सुविधाएं जांच लें।",
      "अचानक गंभीर लक्षण दिखने पर 108 पर कॉल करें।",
    ];
  }

  if (lang === "hinglish") {
    if (urgency === "emergency") {
      return [
        "Turant 108 (Ambulance) ya 112 par call karein.",
        `Sabse nazdeeki 24x7 emergency hospital (${specialty} facility wale) jayein.`,
        "Patient ko shaant rakhein aur khud gaadi na chalayein.",
      ];
    }
    if (urgency === "urgent") {
      return [
        `Agle 24 ghanton ke andar ${specialty} doctor ko dikhayein.`,
        "Agar lakshan badhein ya naya khatra dikhe to turant emergency jayein.",
        "Purani test reports aur chal rahi dawaiyon ki list saath le jayein.",
      ];
    }
    return [
      `${specialty} department mein OPD appointment book karein.`,
      "Jaane se pehle hospital ka estimated kharcha aur suvidhayein check kar lein.",
      "Agar achanak gambhir lakshan aayein to 108 par call karein.",
    ];
  }

  if (urgency === "emergency") {
    return [
      "Call 108 (Ambulance) or 112 immediately.",
      `Go to the nearest 24x7 emergency hospital equipped for ${specialty}.`,
      "Keep the patient calm and do not drive yourself.",
    ];
  }
  if (urgency === "urgent") {
    return [
      `Consult a ${specialty} doctor within the next 24 hours.`,
      "Visit an emergency unit sooner if symptoms worsen.",
      "Carry any prior test reports or current prescription list.",
    ];
  }
  return [
    `Book an OPD consultation in ${specialty}.`,
    "Check estimated treatment costs and nearby hospitals beforehand.",
    "Seek urgent care or call 108 if any severe symptoms develop.",
  ];
}

function mergeFactsAcrossTurns(
  factsList: ExtractedFacts[],
  currentTopicSwitched = false
): ExtractedFacts {
  const symptoms = new Set<string>();
  const bodyLocations = new Set<string>();
  const qualifiers = new Set<string>();
  const negatedRedFlags = new Set<string>();
  let duration: string | undefined;
  let severity: ExtractedFacts["severity"] = "unknown";
  let ageGroup: ExtractedFacts["ageGroup"] = "unknown";
  let pregnantMentioned = false;
  let costQueryRequested = false;
  let hospitalQueryRequested = false;

  const sevRank: Record<ExtractedFacts["severity"], number> = {
    unknown: 0,
    mild: 1,
    moderate: 2,
    severe: 3,
  };

  for (let idx = 0; idx < factsList.length; idx++) {
    const f = factsList[idx];
    const isLatestTurn = idx === factsList.length - 1;

    // On topic reset (or explicit unrelated switch on latest turn), drop stale non-age clinical context
    if (f.topicReset || (isLatestTurn && currentTopicSwitched)) {
      symptoms.clear();
      bodyLocations.clear();
      qualifiers.clear();
      negatedRedFlags.clear();
      duration = undefined;
      severity = "unknown";
      pregnantMentioned = false;
      costQueryRequested = false;
      hospitalQueryRequested = false;
    }

    // Apply explicit symptom retractions ("ab fever nahi hai")
    if (f.retractedSymptoms && f.retractedSymptoms.length > 0) {
      for (const ret of f.retractedSymptoms) {
        symptoms.delete(ret);
      }
    }

    f.symptoms.forEach((s) => symptoms.add(s));
    f.bodyLocations.forEach((loc) => bodyLocations.add(loc));
    f.qualifiers.forEach((q) => qualifiers.add(q));
    f.negatedRedFlags.forEach((neg) => negatedRedFlags.add(neg));

    // Apply lateral corrections ("not right, left") or cross-turn refinement ("pet" + later "Right side.")
    if (f.replaceLateral === "left") {
      if (bodyLocations.has("abdomen_right") || bodyLocations.has("abdomen")) {
        bodyLocations.delete("abdomen_right");
        bodyLocations.delete("abdomen");
        bodyLocations.add("abdomen_left");
      }
      qualifiers.delete("right side");
      qualifiers.add("left side");
    } else if (f.replaceLateral === "right") {
      if (bodyLocations.has("abdomen_left") || bodyLocations.has("abdomen")) {
        bodyLocations.delete("abdomen_left");
        bodyLocations.delete("abdomen");
        bodyLocations.add("abdomen_right");
      }
      qualifiers.delete("left side");
      qualifiers.add("right side");
    } else {
      if (qualifiers.has("right side") && bodyLocations.has("abdomen")) {
        bodyLocations.delete("abdomen");
        bodyLocations.add("abdomen_right");
      }
      if (qualifiers.has("left side") && bodyLocations.has("abdomen")) {
        bodyLocations.delete("abdomen");
        bodyLocations.add("abdomen_left");
      }
    }

    if (f.duration) duration = f.duration;
    // Allow explicit mild clarification on latest turn only when mild wasn't overridden by severe unless retracted
    if (sevRank[f.severity] > sevRank[severity]) severity = f.severity;
    if (f.ageGroup !== "unknown") ageGroup = f.ageGroup;
    if (f.pregnantMentioned) pregnantMentioned = true;
    if (f.costQueryRequested) costQueryRequested = true;
    if (f.hospitalQueryRequested) hospitalQueryRequested = true;
  }

  return {
    symptoms: Array.from(symptoms),
    bodyLocations: Array.from(bodyLocations),
    duration,
    severity,
    qualifiers: Array.from(qualifiers),
    negatedRedFlags: Array.from(negatedRedFlags),
    ageGroup,
    pregnantMentioned,
    costQueryRequested,
    hospitalQueryRequested,
  };
}

function resolveReplyLang(
  normalizedTurns: NormalizedMessage[],
  currentNormalized: NormalizedMessage,
  uiLang: Lang,
  replyLangOverride?: AssistantLang,
  priorPreferredLang?: AssistantLang
): AssistantLang {
  if (replyLangOverride) return replyLangOverride;

  if (currentNormalized.scriptConfidence === "strong") {
    return currentNormalized.detectedScript;
  }

  // Neutral short replies ("Right side.", "2 days", "Mild", "Yes") inherit the conversation's active script
  if (priorPreferredLang) {
    return priorPreferredLang;
  }

  for (let i = normalizedTurns.length - 2; i >= 0; i--) {
    if (normalizedTurns[i].scriptConfidence === "strong") {
      return normalizedTurns[i].detectedScript;
    }
  }

  if (currentNormalized.detectedScript === "hinglish") return "hinglish";
  if (currentNormalized.detectedScript === "hi") return "hi";
  return uiLang === "hi" ? "hi" : "en";
}

function pickLocalizedRedFlag(
  lang: AssistantLang,
  en: string,
  hi: string,
  hinglish: string
): string {
  if (lang === "hi") return hi;
  if (lang === "hinglish") return hinglish;
  return en;
}

function matchesTermSafely(text: string, term: string): boolean {
  if (!text || !term) return false;
  if (/[\u0900-\u097F]/.test(term)) {
    return text.includes(term);
  }
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(text);
}

/**
 * Deterministic multi-turn safety, emergency, and specialty analyzer.
 * Always evaluates both the latest user turn and cumulative session symptoms
 * so split-turn emergencies (e.g. chest pain -> sweating) are never missed.
 */
/** "saans lene mein koi dikkat nahi": the words of danger, but the person says it is NOT there. */
const BREATHING_FINE = [
  /\b(?:sa+n?s|breath\w*)\s+(?:\S+\s+){0,4}?(?:dik+at|diq+at|tak?l[ei]+f|problem|pareshani|issue)\s+(?:(?:bhi|to|bilkul|wagera)\s+)?(?:nahi|nahin|nhi|nai)\b(?!\s*(?:ja\b|ruk|kam|the?ek|thik|khatam|band))(?:\s+(?:hai|h|ho\s+ra?h\w+|aa\s+ra?h\w+))?/gi,
  /\bna\s+(?:hi\s+)?(?:koi\s+)?sa+n?s\s+(?:\S+\s+){0,2}?(?:dik+at|tak?l[ei]+f|problem)(?:\s+hai)?/gi,
  /\b(?:shortness\s+of\s+breath|breathlessness)\s+(?:\S+\s+){0,3}?(?:nahi|nahin|nhi)\b/gi,
  /सांस\s+(?:\S+\s+){0,4}?(?:दिक्कत|तकलीफ|परेशानी|समस्या)\s+(?:भी\s+|तो\s+)?नहीं(?!\s*(?:जा|रुक|कम|ठीक))(?:\s+(?:है|हो\s+रही))?/g,
];
const dropDenied = (text: string): string => BREATHING_FINE.reduce((t, re) => t.replace(re, " "), text.replace(/साँस/g, "सांस"));

/** How sure the model must be: to overrule a keyword, and when no keyword matched. Chosen on the dev set. */
const DEPARTMENT_BEATS_RULE = 0.3;
const DEPARTMENT_IN_TALK = 0.7;
const DEPARTMENT_ALONE = 0.25;

/** Departments the model does not know. Rules keep them when the person asks for them by name. */
const RULE_ONLY: Record<string, RegExp> = {
  "Clinical Psychology/Counselling": /counsel|therapist|psycholog|काउंसल/i,
  Physiotherapy: /ph?[iy]+s[iy]o|rehab|फिजियो/i,
  "Radiology & Diagnostics": /\bmri\b|\bct\b|x\s*-?\s*ray|sonograph|ultrasound|scan|एक्सरे|सोनोग्राफी|एमआरआई/i,
  Pathology: /blood\s+test|lab\b|\btest\b|jaa?nch|sample|जांच|जाँच|टेस्ट/i,
  "Plastic & Burns": /plastic|cosmetic|burn|jal(?:a|e|i)?\b|scar|जल/i,
  "Neonatology (NICU)": /nicu|newborn|navjaa?t|premature|नवजात/i,
};

export function analyzeConversation(
  priorUserMessages: string[],
  currentMessage: string,
  uiLang: Lang = "en",
  replyLangOverride?: AssistantLang,
  priorFacts?: ExtractedFacts,
  contextOpts?: {
    preferredReplyLang?: AssistantLang;
    lastQuestionTopic?: ClarificationTopic;
    priorStage?: ConsultationStage;
    priorOpenPromptKind?: OpenPromptKind;
  }
): ConversationSafetyAnalysis {
  const cleanCurrent = currentMessage.trim();
  const normalizedTurns = [...priorUserMessages, cleanCurrent]
    .map((m) => m.trim())
    .filter(Boolean)
    .map((m) => normalizeMessage(dropDenied(m).trim() || m));

  const currentNormalized =
    normalizedTurns[normalizedTurns.length - 1] ?? normalizeMessage(cleanCurrent);

  const effectiveReplyLang = resolveReplyLang(
    normalizedTurns,
    currentNormalized,
    uiLang,
    replyLangOverride,
    contextOpts?.preferredReplyLang
  );

  const perTurnFacts = normalizedTurns.map((n) => extractFactsFromNormalized(n));
  const currentTurnFacts =
    perTurnFacts[perTurnFacts.length - 1] ?? extractFactsFromNormalized(currentNormalized);

  // Stage 3: Evaluate whether current turn continues prior context or starts fresh
  const synthesizedPrior = priorFacts
    ? {
        stage: contextOpts?.priorStage ?? "intake_clarify",
        openPromptKind: contextOpts?.priorOpenPromptKind,
        facts: priorFacts,
      }
    : undefined;
  const contextRelevance = evaluateContextRelevance(
    currentNormalized,
    currentTurnFacts,
    synthesizedPrior
  );

  // Detect topic switch when explicit reset phrase, unrelated non-sequitur, OR unrelated cost/info query arrives
  const priorHasSymptoms =
    (priorFacts?.symptoms.length ?? 0) > 0 ||
    perTurnFacts.slice(0, -1).some((f) => f.symptoms.length > 0);
  const currentIsStandaloneNonSymptomSwitch =
    priorHasSymptoms &&
    currentTurnFacts.symptoms.length === 0 &&
    (currentNormalized.intentSignals.isGeneralHealthQuestion ||
      currentTurnFacts.costQueryRequested) &&
    currentNormalized.intentSignals.shortReplyPolarity === undefined;

  const topicSwitched = Boolean(
    currentTurnFacts.topicReset ||
      currentIsStandaloneNonSymptomSwitch ||
      contextRelevance.resetPriorContext
  );

  if (
    contextOpts?.lastQuestionTopic === "red_flag_check" &&
    currentNormalized.intentSignals.shortReplyPolarity === "yes" &&
    currentTurnFacts.severity === "unknown"
  ) {
    currentTurnFacts.severity = "severe";
  }

  // Filter out turns prior to the latest topic switch for specialty scoring while STILL scanning emergencies below
  let startIdxForSymptoms = 0;
  for (let i = perTurnFacts.length - 1; i >= 0; i--) {
    if (perTurnFacts[i].topicReset || (i === perTurnFacts.length - 1 && topicSwitched)) {
      startIdxForSymptoms = i;
      break;
    }
  }
  const activeNormalizedTurns = normalizedTurns.slice(startIdxForSymptoms);

  const cumulativeFacts = mergeFactsAcrossTurns(
    priorFacts && !topicSwitched ? [priorFacts, ...perTurnFacts] : perTurnFacts,
    topicSwitched
  );

  // Apply worsening progression qualifiers when user reports "it is getting worse"
  if (
    currentNormalized.intentSignals.isWorsening &&
    cumulativeFacts.symptoms.length > 0
  ) {
    if (!cumulativeFacts.qualifiers.includes("worsening progression")) {
      cumulativeFacts.qualifiers.push("worsening progression");
    }
    if (cumulativeFacts.severity === "unknown" || cumulativeFacts.severity === "mild") {
      cumulativeFacts.severity = "moderate";
    } else if (cumulativeFacts.severity === "moderate") {
      cumulativeFacts.severity = "severe";
    }
  }
  const currentNegatedSet = new Set(currentTurnFacts.negatedRedFlags);

  const availableSpecialties = new Set(getAllSpecialties());
  const combinedNormalizedText = activeNormalizedTurns
    .map((n) => n.normalizedText)
    .join(" . ");
  const combinedCanonicalText = activeNormalizedTurns
    .map((n) => n.canonicalRomanText)
    .join(" . ");

  // 1. Deterministic self-harm / suicidal crisis scan (runs before everything else; never hits Gemini)
  const selfHarmHits = new Set<string>();
  // Earlier self-harm words keep the helpline on screen, unless this message is a new physical emergency:
  // then 108 and first aid come first, and the reply still carries the helpline number.
  const selfHarmNow =
    Boolean(regexSelfHarmHit(cleanCurrent)) ||
    SELF_HARM_PATTERNS.some(
      (pat) => currentNormalized.normalizedText.includes(pat) || currentNormalized.canonicalRomanText.includes(pat)
    ) ||
    matchConceptInClauses(currentNormalized, SELF_HARM_CONCEPT_GROUPS).matched;
  const physicalEmergencyNow = !selfHarmNow && detectUrgentHelp(cleanCurrent)?.level === "emergency";
  for (const n of normalizedTurns) {
    for (const pat of SELF_HARM_PATTERNS) {
      if (n.normalizedText.includes(pat) || n.canonicalRomanText.includes(pat)) {
        selfHarmHits.add(pat);
      }
    }
    const conceptRes = matchConceptInClauses(n, SELF_HARM_CONCEPT_GROUPS);
    if (conceptRes.matched) {
      conceptRes.matchedTerms.forEach((t) => selfHarmHits.add(t));
    }
  }
  for (const raw of [...priorUserMessages, cleanCurrent]) {
    const hit = regexSelfHarmHit(raw);
    if (hit) selfHarmHits.add(hit);
  }

  if (selfHarmHits.size > 0 && !physicalEmergencyNow) {
    const compass =
      effectiveReplyLang === "hi"
        ? "आप अकेले नहीं हैं। कृपया अभी मदद लें — आप भारत की निःशुल्क राष्ट्रीय मानसिक स्वास्थ्य हेल्पलाइन Tele-MANAS पर 14416 (या 1800-891-4416) पर 24x7 कॉल कर सकते हैं, या आपातकाल में 112/108 पर संपर्क करें।"
        : effectiveReplyLang === "hinglish"
        ? "Aap akele nahi hain, madad abhi uplabdh hai. Kripya Tele-MANAS helpline 14416 (ya 1800-891-4416) par 24x7 free aur confidential baat karein, ya turant madad ke liye 112 / 108 par call karein."
        : "You are not alone, and support is available right now. Please call Tele-MANAS at 14416 (or 1800-891-4416) for free, confidential 24x7 mental health support in India, or call 112 / 108 for immediate help.";

    return {
      specialties: [
        {
          specialty: "Psychiatry",
          score: 10,
          matchedKeywords: Array.from(selfHarmHits),
        },
        {
          specialty: "Clinical Psychology/Counselling",
          score: 8,
          matchedKeywords: Array.from(selfHarmHits),
        },
      ],
      primarySpecialty: "Psychiatry",
      urgency: "emergency",
      nextSteps:
        effectiveReplyLang === "hi"
          ? [
              "Tele-MANAS राष्ट्रीय हेल्पलाइन 14416 पर अभी कॉल करें (24x7 निःशुल्क)।",
              "किसी भरोसेमंद परिवारजन या मित्र के पास रहें।",
              "तत्काल सहायता के लिए 112 या 108 पर संपर्क करें।",
            ]
          : effectiveReplyLang === "hinglish"
          ? [
              "Tele-MANAS helpline 14416 par abhi call karein (24x7 free & confidential).",
              "Kisi bharosemand parivar ke sadasya ya dost ke paas rahein.",
              "Agar turant khatra ho to 112 ya 108 par call karein.",
            ]
          : [
              "Call Tele-MANAS 14416 right now (free, confidential 24x7 support).",
              "Stay with a trusted family member or friend.",
              "Contact emergency services at 112 or 108 if you are in immediate danger.",
            ],
      redFlags: [
        pickLocalizedRedFlag(
          effectiveReplyLang,
          "Emotional crisis / self-harm risk — Tele-MANAS 14416",
          "मानसिक संकट / आत्म-नुकसान का जोखिम — Tele-MANAS 14416",
          "Mansik sankat / self-harm risk — Tele-MANAS 14416"
        ),
      ],
      confidence: 98,
      matchedKeywords: Array.from(selfHarmHits),
      isSelfHarm: true,
      compassionateMessage: compass,
      currentNormalized,
      currentTurnFacts,
      cumulativeFacts,
      effectiveReplyLang,
      topicSwitched,
      contextRelevance,
      lastQuestionTopic: contextOpts?.lastQuestionTopic,
    };
  }

  // 2. Deterministic Emergency Red-Flag scan (turn-level + cumulative Hinglish & literal)
  const redFlagSet = new Set<string>();
  const emergencySpecialties = new Set<string>();
  const emergencyKeywords = new Set<string>();

  // Check cross-turn cardiac emergency first so cardiac warning leads when chest pain combines with sweating/breathlessness
  const hasChestPain = cumulativeFacts.symptoms.includes("chest_pain");
  const hasSweating = cumulativeFacts.symptoms.includes("sweating");
  const hasBreathingDifficulty =
    cumulativeFacts.symptoms.includes("breathing_difficulty");

  if (hasChestPain && (hasSweating || hasBreathingDifficulty)) {
    redFlagSet.add(
      pickLocalizedRedFlag(
        effectiveReplyLang,
        "Possible cardiac emergency (chest pain with sweating or breathlessness)",
        "संभावित हृदय आपातकाल (सीने में दर्द के साथ पसीना या सांस फूलना)",
        "Sambhavit cardiac emergency (seene mein dard ke saath pasina ya saans dikkat)"
      )
    );
    emergencySpecialties.add("Cardiology");
    emergencyKeywords.add("chest pain");
    if (hasSweating) emergencyKeywords.add("sweating");
    if (hasBreathingDifficulty) emergencyKeywords.add("breathing difficulty");
  }

  // Whole-message cardiac net: chest symptom + arm/jaw/sweat/breath anywhere in the same turn
  if (!(hasChestPain && (hasSweating || hasBreathingDifficulty)) && regexCardiacEmergency(cleanCurrent)) {
    redFlagSet.add(
      pickLocalizedRedFlag(
        effectiveReplyLang,
        "Possible heart attack signs (chest pain with arm, jaw, sweating or breathing symptoms)",
        "संभावित दिल के दौरे के संकेत (सीने में दर्द के साथ हाथ, जबड़ा, पसीना या सांस की तकलीफ)",
        "Heart attack ke sambhavit lakshan (seene mein dard ke saath haath, jabda, pasina ya saans)"
      )
    );
    emergencySpecialties.add("Cardiology");
    emergencyKeywords.add("chest pain");
  }

  // First-aid safety net. The previous message counts too: "I feel fine" does not undo an overdose.
  const lastUserMessage = priorUserMessages[priorUserMessages.length - 1] ?? "";
  const urgentNow = detectUrgentHelp(cleanCurrent);
  const urgentBefore = urgentNow ? null : detectUrgentHelp(lastUserMessage);
  // A bare "emergency" is not repeated on the next message, which may be about something else.
  const urgentHelp =
    urgentNow ?? (urgentBefore?.level === "emergency" && urgentBefore.kind !== "sos" ? urgentBefore : null) ?? undefined;
  const helpLang = urgentHelp ? detectCompanionLang(urgentNow ? cleanCurrent : lastUserMessage, effectiveReplyLang) : undefined;
  // Heavily shortened Hinglish ("saans nhi aa rhi h") can look like English to the simple check.
  const urgentHelpLang = helpLang === "en" && urgentNow && currentNormalized.detectedScript !== "en" ? currentNormalized.detectedScript : helpLang;
  if (urgentHelp?.level === "emergency") {
    redFlagSet.add(urgentHelp.label[urgentHelpLang ?? effectiveReplyLang]);
    emergencySpecialties.add(urgentHelp.specialty);
    emergencyKeywords.add(urgentHelp.label.en.toLowerCase());
  }

  for (const rule of EMERGENCY_RULES) {
    const hits: string[] = [];
    for (const pat of rule.patterns) {
      const guardedConcept = LITERAL_TO_CONCEPT_GUARD[pat];
      if (guardedConcept && currentNegatedSet.has(guardedConcept)) continue;
      if (
        normalizedTurns.some(
          (n) =>
            n.normalizedText.includes(pat) ||
            n.canonicalRomanText.includes(pat)
        )
      ) {
        hits.push(pat);
      }
    }
    if (hits.length > 0) {
      if (!(hasChestPain && rule.specialty === "Pulmonology")) {
        redFlagSet.add(
          effectiveReplyLang === "hi" ? rule.labelHi : rule.labelEn
        );
        emergencySpecialties.add(rule.specialty);
      }
      hits.forEach((h) => emergencyKeywords.add(h));
    }
  }

  // Hinglish / typo-resilient breathing emergency (never weakens safety relative to English)
  if (hasBreathingDifficulty) {
    redFlagSet.add(
      pickLocalizedRedFlag(
        effectiveReplyLang,
        "Severe breathing difficulty",
        "गंभीर सांस लेने में तकलीफ",
        "Saans lene mein takleef — turant emergency mulyankan zaroori hai"
      )
    );
    // Keep Cardiology as the primary emergency specialty when chest pain co-occurs
    if (!hasChestPain) {
      emergencySpecialties.add("Pulmonology");
    }
    emergencyKeywords.add("breathing difficulty");
  }

  for (const cRule of EMERGENCY_CONCEPT_RULES) {
    for (const n of normalizedTurns) {
      const res = matchConceptInClauses(n, cRule.groups);
      if (res.matched) {
        redFlagSet.add(
          pickLocalizedRedFlag(
            effectiveReplyLang,
            cRule.labelEn,
            cRule.labelHi,
            cRule.labelHinglish
          )
        );
        emergencySpecialties.add(cRule.specialty);
        res.matchedTerms.forEach((t) => emergencyKeywords.add(t));
      }
    }
  }

  // 3. Score all specialty keyword rules + normalized Hinglish concept scores (using active topic turns)
  const scores = new Map<string, { score: number; keywords: Set<string> }>();

  for (const rule of SPECIALTY_RULES) {
    if (!availableSpecialties.has(rule.specialty)) continue;
    let total = 0;
    const matched = new Set<string>();
    for (const kw of rule.keywords) {
      const guard = LITERAL_TO_CONCEPT_GUARD[kw.term];
      if (
        guard &&
        !cumulativeFacts.symptoms.includes(guard) &&
        currentNegatedSet.has(guard)
      ) {
        continue;
      }
      if (
        activeNormalizedTurns.some(
          (n) =>
            matchesTermSafely(n.normalizedText, kw.term) ||
            matchesTermSafely(n.canonicalRomanText, kw.term)
        )
      ) {
        total += kw.weight;
        matched.add(kw.term);
      }
    }
    if (total > 0) {
      scores.set(rule.specialty, { score: total, keywords: matched });
    }
  }

  // Additive concept-based scoring ensures separated Hinglish phrasing ("pet ke right side mein dard")
  // and typos ("ghutno m bht dard") always route to the right specialty instead of falling back blindly.
  for (const sym of cumulativeFacts.symptoms) {
    const mappings = CONCEPT_TO_SPECIALTY[sym];
    if (!mappings) continue;
    for (const m of mappings) {
      if (!availableSpecialties.has(m.specialty)) continue;
      const cur = scores.get(m.specialty) ?? {
        score: 0,
        keywords: new Set<string>(),
      };
      // Only add concept weight if literal keywords didn't already give >= weight
      if (cur.score < m.weight) {
        cur.score += m.weight;
      }
      cur.keywords.add(sym.replace(/_/g, " "));
      scores.set(m.specialty, cur);
    }
  }

  if (
    cumulativeFacts.symptoms.includes("abdominal_pain") &&
    cumulativeFacts.bodyLocations.includes("abdomen_right") &&
    availableSpecialties.has("General Surgery")
  ) {
    const cur = scores.get("General Surgery") ?? {
      score: 0,
      keywords: new Set<string>(),
    };
    cur.score += 2;
    cur.keywords.add("right-sided abdominal pain");
    scores.set("General Surgery", cur);
  }

  if (
    cumulativeFacts.ageGroup === "infant_child" &&
    availableSpecialties.has("Pediatrics")
  ) {
    const cur = scores.get("Pediatrics") ?? {
      score: 0,
      keywords: new Set<string>(),
    };
    cur.score += 4;
    cur.keywords.add("child");
    scores.set("Pediatrics", cur);
  }

  // Route HIV/AIDS queries cleanly to General Medicine (never ENT/unrelated specialties)
  const matchesHiv = activeNormalizedTurns.some(
    (n) => matchesTermSafely(n.normalizedText, "hiv") || matchesTermSafely(n.normalizedText, "aids")
  );
  if (matchesHiv && availableSpecialties.has("General Medicine")) {
    const cur = scores.get("General Medicine") ?? {
      score: 0,
      keywords: new Set<string>(),
    };
    cur.score += 5;
    cur.keywords.add("HIV/AIDS care");
    scores.set("General Medicine", cur);
  }

  for (const spec of emergencySpecialties) {
    if (!availableSpecialties.has(spec)) continue;
    const cur = scores.get(spec) ?? { score: 0, keywords: new Set<string>() };
    cur.score += 6;
    emergencyKeywords.forEach((k) => cur.keywords.add(k));
    scores.set(spec, cur);
  }

  const ranked: SpecialtyMatch[] = Array.from(scores.entries())
    .map(([specialty, info]) => ({
      specialty,
      score: info.score,
      matchedKeywords: Array.from(info.keywords),
    }))
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    ranked.push({
      specialty: "General Medicine",
      score: 1,
      matchedKeywords: [],
    });
  }

  // Our own model reads the whole message, so it usually places it better than single keywords.
  // Never in an emergency, and rules keep a department the person asked for by name.
  let modelShare = 0;
  const topicText = activeNormalizedTurns.map((n) => n.originalText).join(" . ");
  // In a longer talk, answers like "2 din se" or "halka bukhar bhi" add detail: they should not move the person to another department.
  const inTalk = activeNormalizedTurns.length > 1 || (priorFacts?.symptoms.length ?? 0) > 0;
  const denies = currentTurnFacts.negatedRedFlags.length > 0; // "seene mein dard nahi hai"
  const guesses = redFlagSet.size === 0 && !matchesHiv && !(inTalk && denies)
    ? readDepartments(activeNormalizedTurns.map((n) => n.originalText).filter((t) => !inTalk || readDepartments(t)?.[0].specialty !== "none").join(" . ") || topicText)
    : null;
  const best = guesses?.[0];
  if (best && best.specialty !== "none" && availableSpecialties.has(best.specialty) && best.specialty !== ranked[0].specialty) {
    const ruleHit = ranked[0].matchedKeywords.length > 0;
    const askedByName = RULE_ONLY[ranked[0].specialty]?.test(topicText) ?? false;
    if (!askedByName && best.share >= (!ruleHit ? DEPARTMENT_ALONE : inTalk ? DEPARTMENT_IN_TALK : DEPARTMENT_BEATS_RULE)) {
      const own = ranked.find((r) => r.specialty === best.specialty);
      const rest = ranked.filter((r) => r !== own && r.matchedKeywords.length > 0);
      ranked.splice(0, ranked.length, { specialty: best.specialty, score: Math.max(ranked[0].score, 4), matchedKeywords: own?.matchedKeywords ?? [] }, ...rest);
      modelShare = best.share;
    }
  }

  const primarySpecialty = ranked[0].specialty;
  const redFlags = Array.from(redFlagSet);

  // 4. Determine Urgency (never weakened by Hinglish)
  const hasAcuteSevereCue =
    /\b(?:severe|unbearable|crushing|intense|tez|gambhir)\b|तेज|गंभीर|असहनीय/.test(
      combinedNormalizedText
    ) ||
    /\b(?:severe|unbearable|crushing|intense|tez|gambhir)\b/.test(
      combinedCanonicalText
    );

  let urgency: UrgencyLevel = "routine";
  if (redFlags.length > 0) {
    urgency = "emergency";
  } else if (
    URGENT_PATTERNS.some((p) => {
      const guard = LITERAL_TO_CONCEPT_GUARD[p];
      if (guard && currentNegatedSet.has(guard) && !cumulativeFacts.symptoms.includes(guard)) {
        return false;
      }
      return (
        combinedNormalizedText.includes(p) ||
        combinedCanonicalText.includes(p)
      );
    }) ||
    cumulativeFacts.symptoms.includes("chest_pain") ||
    (regexChestSymptom(cleanCurrent) && !/\b(?:no|not|without|nahi|nahin|bina)\s+(?:any\s+)?(?:chest|seene)/i.test(cleanCurrent)) ||
    hasAcuteSevereCue ||
    (currentNormalized.intentSignals.isWorsening &&
      cumulativeFacts.symptoms.length > 0)
    || urgentHelp
    || readDanger(cleanCurrent)?.care
  ) {
    urgency = "urgent";
  }

  const matchedKeywords = Array.from(
    new Set(ranked.slice(0, 2).flatMap((r) => r.matchedKeywords))
  );

  const topScore = ranked[0].score;
  const confidence = modelShare
    ? Math.round(Math.min(96, 55 + modelShare * 41))
    : matchedKeywords.length === 0
      ? 55
      : Math.min(96, 65 + Math.min(31, topScore * 4));

  return {
    specialties: ranked.slice(0, 3),
    primarySpecialty,
    urgency,
    nextSteps: buildNextSteps(primarySpecialty, urgency, effectiveReplyLang),
    redFlags,
    confidence,
    matchedKeywords,
    suggestedTreatmentId: findMatchingTreatmentId(
      combinedNormalizedText,
      combinedCanonicalText,
      primarySpecialty
    ),
    isSelfHarm: false,
    urgentHelp,
    urgentHelpLang,
    selfHarmEarlier: selfHarmHits.size > 0,
    currentNormalized,
    currentTurnFacts,
    cumulativeFacts,
    effectiveReplyLang,
    topicSwitched,
    contextRelevance,
    lastQuestionTopic: contextOpts?.lastQuestionTopic,
  };
}

/**
 * Pure, deterministic single-turn symptom-to-specialty and urgency analyzer (no LLM calls).
 * Preserved for full backward compatibility with /demo and existing scripts.
 */
export function analyze(text: string, lang: Lang = "en"): SymptomAnalysis {
  const res = analyzeConversation([], text, lang, lang);
  return {
    specialties: res.specialties,
    primarySpecialty: res.primarySpecialty,
    urgency: res.urgency,
    nextSteps: res.nextSteps,
    redFlags: res.redFlags,
    confidence: res.confidence,
    matchedKeywords: res.matchedKeywords,
    suggestedTreatmentId: res.suggestedTreatmentId,
    isSelfHarm: res.isSelfHarm,
    compassionateMessage: res.compassionateMessage,
  };
}
