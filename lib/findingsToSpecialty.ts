import type { Lang } from "./i18n";

export interface FindingInput {
  normalizedName: string;
  status: "normal" | "borderline" | "high" | "low" | "critical";
}

export interface RankedFindingSpecialty {
  clinicalLabel: string;
  hospitalSpecialty: string;
  score: number;
  triggers: string[];
}

export interface HonestReportGuidance {
  whatItMayMean: string[];
  treatmentCategories: string[];
  questionsToAsk: string[];
  nextTests: string[];
  whenToSeekUrgentCare: string[];
  whatToolCannotKnow: string[];
  genericsNote: string;
  urgentCareRecommended: boolean;
}

interface FindingMappingRule {
  matchTerms: string[];
  clinicalLabel: string;
  hospitalSpecialty: string;
  meaningEn: string;
  meaningHi: string;
  questionsEn: string[];
  questionsHi: string[];
  nextTestsEn: string[];
  nextTestsHi: string[];
  urgentRedFlagEn?: string;
  urgentRedFlagHi?: string;
}

const FINDING_RULES: FindingMappingRule[] = [
  {
    matchTerms: ["creatinine", "urea"],
    clinicalLabel: "Nephrology (Kidney Care)",
    hospitalSpecialty: "Nephrology",
    meaningEn:
      "Elevated creatinine or blood urea can reflect temporary dehydration, medication effects, or reduced kidney filtering that a physician should assess.",
    meaningHi:
      "बढ़ा हुआ क्रिएटिनिन या यूरिया शरीर में पानी की कमी, किसी दवाई के असर या गुर्दे के फिल्टर पर दबाव का संकेत हो सकता है जिसकी डॉक्टर द्वारा जांच ज़रूरी है।",
    questionsEn: [
      "Could hydration, recent painkillers, or diet affect these kidney readings?",
      "Do I need a urine albumin/routine test or repeat KFT after hydration?",
    ],
    questionsHi: [
      "क्या पानी की कमी या हाल की किसी दवाई से क्रिएटिनिन/यूरिया बढ़ सकता है?",
      "क्या मुझे यूरिन टेस्ट या दोबारा KFT जांच करानी चाहिए?",
    ],
    nextTestsEn: ["Repeat KFT (eGFR)", "Urine Routine & Albumin-Creatinine Ratio", "Kidney Ultrasound (if advised)"],
    nextTestsHi: ["दोबारा KFT / eGFR जांच", "यूरिन रूटीन व एल्ब्यूमिन जांच", "किडनी अल्ट्रासाउंड (डॉक्टर सलाह अनुसार)"],
    urgentRedFlagEn:
      "Seek urgent medical care if there is very low urine output, facial/leg swelling, breathlessness, or extreme drowsiness.",
    urgentRedFlagHi:
      "यदि पेशाब बहुत कम आ रहा हो, चेहरे/पैरों में सूजन, सांस फूलना या अत्यधिक सुस्ती हो तो तुरंत अस्पताल जाएं।",
  },
  {
    matchTerms: ["glucose", "fbs", "rbs", "ppbs", "hba1c", "sugar"],
    clinicalLabel: "General Medicine / Endocrinology (Blood Sugar)",
    hospitalSpecialty: "General Medicine",
    meaningEn:
      "Above-range blood glucose or HbA1c suggests average sugar levels may be running high; fasting status and repeat confirmation help clarify this.",
    meaningHi:
      "बढ़ी हुई शुगर या HbA1c का मतलब हो सकता है कि रक्त शर्करा का स्तर अधिक चल रहा है; खाली पेट व खाना खाने के बाद दोबारा जांच से स्पष्टता मिलती है।",
    questionsEn: [
      "Was this sample truly fasting, and should HbA1c / PPBS be repeated to confirm?",
      "What daily food portion and walking targets fit my age and routine?",
    ],
    questionsHi: [
      "क्या यह जांच सही खाली पेट स्थिति में थी, और क्या पुष्टि के लिए दोबारा HbA1c कराना चाहिए?",
      "मेरी उम्र और दिनचर्या के हिसाब से भोजन और व्यायाम के क्या सुरक्षित लक्ष्य हैं?",
    ],
    nextTestsEn: ["HbA1c (3-month average)", "Fasting & Post-Meal Glucose", "Urine Microalbumin & Eye Check (if confirmed)"],
    nextTestsHi: ["HbA1c जांच", "फास्टिंग व खाने के बाद शुगर", "यूरिन व आंख की जांच (जरूरत पड़ने पर)"],
    urgentRedFlagEn:
      "Seek urgent care if extreme thirst, confusion, rapid breathing, vomiting, or severe weakness occurs alongside very high sugar.",
    urgentRedFlagHi:
      "तेज प्यास, भ्रम, तेज सांस, उल्टी या अत्यधिक कमजोरी के साथ बहुत हाई शुगर होने पर तुरंत आपातकालीन देखभाल लें।",
  },
  {
    matchTerms: ["tsh", "t4", "t3", "thyroid"],
    clinicalLabel: "General Medicine / Endocrinology (Thyroid)",
    hospitalSpecialty: "General Medicine",
    meaningEn:
      "TSH or thyroid hormone values outside the range can be associated with an underactive or overactive thyroid pattern, often confirmed alongside symptoms.",
    meaningHi:
      "TSH या T3/T4 का असामान्य स्तर थायरॉइड के कम या ज्यादा सक्रिय होने से जुड़ा हो सकता है, जिसे डॉक्टर लक्षणों के साथ जांचते हैं।",
    questionsEn: [
      "Do my TSH and Free T4 readings suggest subclinical changes or need regular treatment?",
      "After how many weeks should thyroid levels be rechecked?",
    ],
    questionsHi: [
      "क्या मेरे TSH व FT4 मान शुरुआती बदलाव दिखाते हैं या नियमित देखभाल की जरूरत है?",
      "थायरॉइड जांच कितने सप्ताह बाद दोहरानी चाहिए?",
    ],
    nextTestsEn: ["Repeat Morning Fasting TSH + Free T4", "Thyroid Antibody Panel (if advised)"],
    nextTestsHi: ["सुबह खाली पेट दोबारा TSH व Free T4", "थायरॉइड एंटीबॉडी जांच (सलाह अनुसार)"],
  },
  {
    matchTerms: ["sgpt", "sgot", "alt", "ast", "bilirubin"],
    clinicalLabel: "General Surgery / Gastroenterology & Hepatology (Liver)",
    hospitalSpecialty: "General Surgery",
    meaningEn:
      "Elevated liver enzymes or bilirubin can be seen with fatty liver, viral infections, gallbladder stress, or certain medicines.",
    meaningHi:
      "बढ़े हुए लिवर एंजाइम या बिलीरुबिन फैटी लिवर, वायरल संक्रमण, पित्ताशय की समस्या या दवाइयों के असर से दिख सकते हैं।",
    questionsEn: [
      "Should I avoid alcohol, painkillers, or herbal supplements until we review these liver readings?",
      "Do I need an abdominal ultrasound or viral hepatitis screening?",
    ],
    questionsHi: [
      "क्या रिपोर्ट की समीक्षा होने तक शराब, दर्द की दवा या किसी सप्लीमेंट से बचना चाहिए?",
      "क्या पेट का अल्ट्रासाउंड या हेपेटाइटिस जांच कराना उचित होगा?",
    ],
    nextTestsEn: ["Complete LFT Panel", "Abdominal Ultrasound", "Viral Hepatitis Screening (if advised)"],
    nextTestsHi: ["पूरा LFT पैनल", "पेट का अल्ट्रासाउंड", "वायरल हेपेटाइटिस जांच (सलाह अनुसार)"],
    urgentRedFlagEn:
      "Seek urgent care if eyes/skin turn visibly yellow (jaundice), with severe right-upper abdominal pain, persistent vomiting, or drowsiness.",
    urgentRedFlagHi:
      "आंख/त्वचा पीली पड़ने, पेट के ऊपरी दाहिने हिस्से में तेज दर्द, लगातार उल्टी या अधिक नींद आने पर तुरंत डॉक्टर को दिखाएं।",
  },
  {
    matchTerms: ["cholesterol", "ldl", "hdl", "triglyceride"],
    clinicalLabel: "Cardiology / General Medicine (Lipid Profile)",
    hospitalSpecialty: "Cardiology",
    meaningEn:
      "High LDL or total cholesterol raises long-term heart and blood-vessel risk; doctors evaluate it together with BP, sugar, age, and family history.",
    meaningHi:
      "बढ़ा हुआ कोलेस्ट्रॉल या LDL लंबे समय में हृदय स्वास्थ्य पर असर डाल सकता है; डॉक्टर इसे BP, शुगर और उम्र के साथ देखते हैं।",
    questionsEn: [
      "Considering my age and BP/sugar, what lipid target should I aim for?",
      "How much improvement can diet and exercise bring before considering long-term medicines?",
    ],
    questionsHi: [
      "मेरी उम्र और BP/शुगर को देखते हुए कोलेस्ट्रॉल का लक्ष्य क्या होना चाहिए?",
      "जीवनशैली और खानपान से पहले कितने सुधार की उम्मीद की जा सकती है?",
    ],
    nextTestsEn: ["Fasting Lipid Profile", "Blood Pressure & Fasting Glucose Check", "ECG (if chest discomfort present)"],
    nextTestsHi: ["फास्टिंग लिपिड प्रोफाइल", "BP व शुगर जांच", "ECG (सीने में लक्षण होने पर)"],
  },
  {
    matchTerms: ["hemoglobin", "hb", "wbc", "platelet"],
    clinicalLabel: "General Medicine / Hematology (Blood Counts)",
    hospitalSpecialty: "General Medicine",
    meaningEn:
      "Low hemoglobin may indicate anemia or iron/vitamin shortfall, while altered WBC or low platelets can occur during infections or viral fevers.",
    meaningHi:
      "कम हीमोग्लोबिन खून की कमी या आयरन/विटामिन कमी से जुड़ा हो सकता है, जबकि WBC या प्लेटलेट्स में बदलाव बुखार/संक्रमण में दिख सकता है।",
    questionsEn: [
      "Do we need iron, ferritin, or vitamin B12 checks to find why hemoglobin is low?",
      "If platelets or WBC are abnormal, how often should a CBC be repeated?",
    ],
    questionsHi: [
      "कम हीमोग्लोबिन का कारण जानने के लिए क्या आयरन/फेरिटिन या B12 जांच जरूरी है?",
      "प्लेटलेट्स या WBC असामान्य होने पर कितने दिन में दोबारा CBC कराना चाहिए?",
    ],
    nextTestsEn: ["Peripheral Blood Smear", "Serum Ferritin, Iron & Vitamin B12", "Repeat CBC (if fever present)"],
    nextTestsHi: ["पेरिफेरल ब्लड स्मीयर", "आयरन, फेरिटिन व B12 जांच", "बुखार होने पर दोबारा CBC"],
    urgentRedFlagEn:
      "Seek immediate emergency care for severe dizziness/fainting, breathlessness, bleeding gums/bruising, or high fever with dropping platelets.",
    urgentRedFlagHi:
      "अत्यधिक चक्कर/बेहोशी, सांस फूलना, मसूड़ों/त्वचा से खून आना या तेज बुखार के साथ प्लेटलेट्स गिरने पर तुरंत 108/आपातकाल जाएं।",
  },
];

const SEVERITY_WEIGHTS: Record<FindingInput["status"], number> = {
  critical: 5,
  high: 3,
  low: 3,
  borderline: 1,
  normal: 0,
};

/**
 * Deterministically ranks medical specialties by severity and count of flagged findings.
 */
export function rankSpecialtiesFromFindings(
  flagged: FindingInput[]
): RankedFindingSpecialty[] {
  const active = flagged.filter((f) => f.status !== "normal");
  const buckets = new Map<
    string,
    { clinicalLabel: string; hospitalSpecialty: string; score: number; triggers: Set<string> }
  >();

  for (const item of active) {
    const lower = item.normalizedName.toLowerCase();
    const w = SEVERITY_WEIGHTS[item.status] || 1;
    let matchedAny = false;

    for (const rule of FINDING_RULES) {
      if (rule.matchTerms.some((t) => lower.includes(t))) {
        matchedAny = true;
        const cur = buckets.get(rule.clinicalLabel) ?? {
          clinicalLabel: rule.clinicalLabel,
          hospitalSpecialty: rule.hospitalSpecialty,
          score: 0,
          triggers: new Set<string>(),
        };
        cur.score += w;
        cur.triggers.add(item.normalizedName);
        buckets.set(rule.clinicalLabel, cur);
      }
    }

    if (!matchedAny) {
      const cur = buckets.get("General Medicine") ?? {
        clinicalLabel: "General Medicine",
        hospitalSpecialty: "General Medicine",
        score: 0,
        triggers: new Set<string>(),
      };
      cur.score += w;
      cur.triggers.add(item.normalizedName);
      buckets.set("General Medicine", cur);
    }
  }

  if (buckets.size === 0) {
    return [
      {
        clinicalLabel: "General Medicine",
        hospitalSpecialty: "General Medicine",
        score: 1,
        triggers: [],
      },
    ];
  }

  return Array.from(buckets.values())
    .map((b) => ({
      clinicalLabel: b.clinicalLabel,
      hospitalSpecialty: b.hospitalSpecialty,
      score: b.score,
      triggers: Array.from(b.triggers),
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Generates an honest, cautious, zero-prescription clinical guidance panel purely from rules.
 */
export function buildFindingsGuidance(params: {
  flagged: FindingInput[];
  rankedSpecialties: RankedFindingSpecialty[];
  hasCritical: boolean;
  lang: Lang;
}): HonestReportGuidance {
  const { flagged, hasCritical, lang } = params;
  const active = flagged.filter((f) => f.status !== "normal");

  const matchedRules: FindingMappingRule[] = [];
  for (const rule of FINDING_RULES) {
    if (
      active.some((f) =>
        rule.matchTerms.some((t) => f.normalizedName.toLowerCase().includes(t))
      )
    ) {
      matchedRules.push(rule);
    }
  }

  const whatItMayMean =
    matchedRules.length > 0
      ? matchedRules.map((r) => (lang === "hi" ? r.meaningHi : r.meaningEn))
      : [
          lang === "hi"
            ? "सभी प्रमुख जांच मान सामान्य सीमा में दिखते हैं; फिर भी डॉक्टर लक्षणों के आधार पर पूरी रिपोर्ट का आकलन करते हैं।"
            : "All reviewed markers appear within listed ranges; clinicians still interpret lab values alongside your symptoms.",
        ];

  const treatmentCategories =
    lang === "hi"
      ? [
          "आहार, पानी की मात्रा, नींद और शारीरिक गतिविधि जैसे जीवनशैली सुधार",
          "संदेह होने पर सटीक स्थिति की पुष्टि के लिए दोहराई जाने वाली या अतिरिक्त लैब जांच",
          "लक्षण और रिपोर्ट की पुष्टि के बाद ही डॉक्टर की देखरेख में उपयुक्त चिकित्सा उपचार (यहाँ कोई दवा या खुराक नहीं बताई जाती)",
        ]
      : [
          "Targeted lifestyle adjustments (balanced nutrition, hydration, sleep, and safe physical activity)",
          "Confirmatory repeat lab tests or imaging before starting any long-term therapy",
          "Doctor-supervised treatment plan tailored to your full exam and medical history (no medicines or doses are suggested here)",
        ];

  const questionsSet = new Set<string>();
  for (const r of matchedRules) {
    const qs = lang === "hi" ? r.questionsHi : r.questionsEn;
    qs.forEach((q) => questionsSet.add(q));
  }
  const baselineQuestions =
    lang === "hi"
      ? [
          "क्या इन मानों को देखते हुए मुझे कोई अतिरिक्त जांच करानी चाहिए?",
          "कितने समय बाद मुझे फॉलो-अप और दोबारा टेस्ट कराना चाहिए?",
          "क्या मेरी वर्तमान दवाइयां या खानपान इन मानों को प्रभावित कर रहे हैं?",
          "कौन-से चेतावनी संकेत दिखने पर मुझे तुरंत अस्पताल जाना चाहिए?",
        ]
      : [
          "Which of these flagged numbers need immediate follow-up versus repeat monitoring?",
          "When should I schedule the next repeat lab check (e.g., in 1 to 3 months)?",
          "Could my current diet, hydration, or existing medicines be influencing these numbers?",
          "What specific warning symptoms mean I should seek urgent care sooner?",
        ];
  for (const q of baselineQuestions) {
    if (questionsSet.size < 7) questionsSet.add(q);
  }

  const nextTestsSet = new Set<string>();
  for (const r of matchedRules) {
    const ts = lang === "hi" ? r.nextTestsHi : r.nextTestsEn;
    ts.forEach((t) => nextTestsSet.add(t));
  }
  if (nextTestsSet.size === 0) {
    nextTestsSet.add(
      lang === "hi"
        ? "डॉक्टर की सलाह पर वार्षिक नियमित जांच (CBC, शुगर, BP)"
        : "Routine annual preventive check-up (CBC, Fasting Glucose, BP)"
    );
  }

  const urgentRedFlags: string[] = [];
  for (const r of matchedRules) {
    const msg = lang === "hi" ? r.urgentRedFlagHi : r.urgentRedFlagEn;
    if (msg) urgentRedFlags.push(msg);
  }
  if (urgentRedFlags.length === 0 || hasCritical) {
    urgentRedFlags.unshift(
      lang === "hi"
        ? "यदि सांस फूलना, सीने में दर्द, बेहोशी, लगातार उल्टी या गंभीर कमजोरी हो तो तुरंत 108/आपातकाल संपर्क करें।"
        : "Seek urgent medical evaluation or call 108 immediately if chest pain, breathing trouble, fainting, persistent vomiting, or severe weakness develops."
    );
  }

  const whatToolCannotKnow =
    lang === "hi"
      ? [
          "आपके वर्तमान लक्षण, शारीरिक जांच (BP, नाड़ी) और दर्द का स्तर",
          "आपकी उम्र, गर्भावस्था की स्थिति, एलर्जी और पुरानी बीमारियां",
          "आप पहले से कौन-सी दवाइयां या सप्लीमेंट ले रहे हैं",
          "अल्ट्रासाउंड, एक्स-रे या अन्य इमेजिंग रिपोर्ट का संदर्भ",
        ]
      : [
          "Your current symptoms, physical exam findings, or blood pressure",
          "Your medical history, pregnancy status, allergies, and age-specific lab norms",
          "Any prescription, OTC, or traditional medicines you are currently taking",
          "Prior imaging (ultrasound, X-ray, ECG) or longitudinal trend comparisons",
        ];

  const genericsNote =
    lang === "hi"
      ? "दवाइयों पर बचत: यदि डॉक्टर कोई दवाई लिखें, तो पूछें कि क्या उसका जेनेरिक विकल्प उपयुक्त है; जन औषधि केंद्रों पर गुणवत्तापूर्ण जेनेरिक दवाइयां कम कीमत पर मिलती हैं।"
      : "Save on medicines: If your doctor prescribes medicines, ask whether generics are suitable; Jan Aushadhi Kendras sell generics at lower prices.";

  return {
    whatItMayMean,
    treatmentCategories,
    questionsToAsk: Array.from(questionsSet).slice(0, 8),
    nextTests: Array.from(nextTestsSet).slice(0, 6),
    whenToSeekUrgentCare: urgentRedFlags.slice(0, 5),
    whatToolCannotKnow,
    genericsNote,
    urgentCareRecommended: hasCritical,
  };
}
