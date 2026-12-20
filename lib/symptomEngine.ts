import { getAllSpecialties, getAllTreatments } from "./data";
import type { Lang } from "./i18n";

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
      "stroke",
      "chehra tedha",
      "lakwa",
      "bolne mein dikkat",
      "ek taraf kamzori",
      "चेहरा टेढ़ा",
      "लकवा",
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
    specialty: "General Medicine",
    keywords: [
      { term: "fever", weight: 3 },
      { term: "body ache", weight: 3 },
      { term: "cough", weight: 2 },
      { term: "cold", weight: 2 },
      { term: "dengue", weight: 4 },
      { term: "typhoid", weight: 4 },
      { term: "skin rash", weight: 4 },
      { term: "rash", weight: 3 },
      { term: "itching", weight: 3 },
      { term: "vomiting", weight: 3 },
      { term: "diarrhea", weight: 3 },
      { term: "acidity", weight: 3 },
      { term: "weakness", weight: 2 },
      { term: "bukhar", weight: 3 },
      { term: "kharish", weight: 4 },
      { term: "khujli", weight: 4 },
      { term: "ulti", weight: 3 },
      { term: "dast", weight: 3 },
      { term: "kamzori", weight: 2 },
      { term: "बुखार", weight: 3 },
      { term: "खांसी", weight: 2 },
      { term: "खुजली", weight: 4 },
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
  { keywords: ["root canal", "tooth", "daant", "दांत"], treatmentId: "trt-17" },
  { keywords: ["nicu", "newborn"], treatmentId: "trt-18" },
  { keywords: ["stroke", "lakwa", "लकवा"], treatmentId: "trt-19" },
  { keywords: ["ecg", "echo", "cardiac workup"], treatmentId: "trt-20" },
];

function findMatchingTreatmentId(
  normalizedText: string,
  primarySpecialty: string
): string | undefined {
  const treatments = getAllTreatments();
  for (const hint of TREATMENT_HINTS) {
    if (hint.keywords.some((k) => normalizedText.includes(k))) {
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

function buildNextSteps(
  specialty: string,
  urgency: UrgencyLevel,
  lang: Lang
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

/**
 * Pure, deterministic symptom-to-specialty and urgency analyzer (no LLM calls).
 */
export function analyze(text: string, lang: Lang = "en"): SymptomAnalysis {
  const clean = text.trim();
  const lower = clean.toLowerCase();
  const availableSpecialties = new Set(getAllSpecialties());

  // 1. Compassionate self-harm / suicidal thought handling (never routed to LLM)
  const matchedSelfHarm = SELF_HARM_PATTERNS.filter((p) => lower.includes(p));
  if (matchedSelfHarm.length > 0) {
    const compass =
      lang === "hi"
        ? "आप अकेले नहीं हैं। कृपया अभी मदद लें — आप भारत की निःशुल्क राष्ट्रीय मानसिक स्वास्थ्य हेल्पलाइन Tele-MANAS पर 14416 (या 1800-891-4416) पर 24x7 कॉल कर सकते हैं, या आपातकाल में 112/108 पर संपर्क करें।"
        : "You are not alone, and support is available right now. Please call Tele-MANAS at 14416 (or 1800-891-4416) for free, confidential 24x7 mental health support in India, or call 112 / 108 for immediate help.";

    return {
      specialties: [
        {
          specialty: "General Medicine",
          score: 10,
          matchedKeywords: matchedSelfHarm,
        },
      ],
      primarySpecialty: "General Medicine",
      urgency: "emergency",
      nextSteps:
        lang === "hi"
          ? [
              "Tele-MANAS राष्ट्रीय हेल्पलाइन 14416 पर अभी कॉल करें (24x7 निःशुल्क)।",
              "किसी भरोसेमंद परिवारजन या मित्र के पास रहें।",
              "तत्काल सहायता के लिए 112 या 108 पर संपर्क करें।",
            ]
          : [
              "Call Tele-MANAS 14416 right now (free, confidential 24x7 support).",
              "Stay with a trusted family member or friend.",
              "Contact emergency services at 112 or 108 if you are in immediate danger.",
            ],
      redFlags:
        lang === "hi"
          ? ["मानसिक संकट / आत्म-नुकसान का जोखिम — Tele-MANAS 14416"]
          : ["Emotional crisis / self-harm risk — Tele-MANAS 14416"],
      confidence: 98,
      matchedKeywords: matchedSelfHarm,
      isSelfHarm: true,
      compassionateMessage: compass,
    };
  }

  // 2. Emergency red-flag scan
  const redFlags: string[] = [];
  const emergencySpecialties = new Set<string>();
  const emergencyKeywords: string[] = [];

  for (const rule of EMERGENCY_RULES) {
    const hits = rule.patterns.filter((p) => lower.includes(p));
    if (hits.length > 0) {
      redFlags.push(lang === "hi" ? rule.labelHi : rule.labelEn);
      emergencySpecialties.add(rule.specialty);
      emergencyKeywords.push(...hits);
    }
  }

  // 3. Score all specialty keyword rules
  const scores = new Map<string, { score: number; keywords: Set<string> }>();

  for (const rule of SPECIALTY_RULES) {
    if (!availableSpecialties.has(rule.specialty)) continue;
    let total = 0;
    const matched = new Set<string>();
    for (const kw of rule.keywords) {
      if (lower.includes(kw.term)) {
        total += kw.weight;
        matched.add(kw.term);
      }
    }
    if (total > 0) {
      scores.set(rule.specialty, { score: total, keywords: matched });
    }
  }

  // Boost specialties triggered by emergency rules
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

  // Fallback to General Medicine if no specific keywords matched
  if (ranked.length === 0) {
    ranked.push({
      specialty: "General Medicine",
      score: 1,
      matchedKeywords: [],
    });
  }

  const primarySpecialty = ranked[0].specialty;

  // 4. Determine Urgency
  let urgency: UrgencyLevel = "routine";
  if (redFlags.length > 0) {
    urgency = "emergency";
  } else if (URGENT_PATTERNS.some((p) => lower.includes(p))) {
    urgency = "urgent";
  }

  const matchedKeywords = Array.from(
    new Set(ranked.slice(0, 2).flatMap((r) => r.matchedKeywords))
  );

  // Confidence scales with number and weight of matched keywords
  const topScore = ranked[0].score;
  const confidence =
    matchedKeywords.length === 0
      ? 55
      : Math.min(96, 65 + Math.min(31, topScore * 4));

  return {
    specialties: ranked.slice(0, 3),
    primarySpecialty,
    urgency,
    nextSteps: buildNextSteps(primarySpecialty, urgency, lang),
    redFlags,
    confidence,
    matchedKeywords,
    suggestedTreatmentId: findMatchingTreatmentId(lower, primarySpecialty),
    isSelfHarm: false,
  };
}
