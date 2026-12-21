import {
  getAllConditions,
  getAllSpecialties,
  getAllTreatments,
  getConditionsBySpecialty,
  getTreatmentById,
} from "../data";
import type {
  AssistantLang,
  ClarificationTopic,
  ExtractedFacts,
  NormalizedMessage,
  RelatedConditionRef,
} from "./types";

export interface SpecialtyMeta {
  specialty: string;
  requiredTopics: ClarificationTopic[];
  whySuggested: Record<AssistantLang, string>;
}

const DEFAULT_META: SpecialtyMeta = {
  specialty: "General Medicine",
  requiredTopics: ["duration", "severity", "associated_symptoms"],
  whySuggested: {
    en: "General Medicine doctors evaluate broad, multi-symptom health concerns and guide you to targeted tests or specialist care if needed.",
    hi: "जनरल मेडिसिन विशेषज्ञ बुखार, कमजोरी या मिले-जुले लक्षणों की शुरुआती जांच करके सही इलाज या विशेषज्ञ की सलाह देते हैं।",
    hinglish:
      "General Medicine doctor bukhar, kamzori ya mile-jule lakshanon ki shuruati jaanch karke sahi test aur specialist guide karte hain.",
  },
};

const SPECIALTY_METADATA: Record<string, SpecialtyMeta> = {
  Cardiology: {
    specialty: "Cardiology",
    requiredTopics: ["red_flag_check", "duration", "severity"],
    whySuggested: {
      en: "Cardiology focuses on blood pressure, chest discomfort, palpitations, and heart circulation checks.",
      hi: "कार्डियोलॉजी विभाग ब्लड प्रेशर, सीने की तकलीफ, धड़कन और हृदय से जुड़ी जांच के लिए उपयुक्त है।",
      hinglish:
        "Cardiology department high BP, seene ke dard, dhadkan aur dil ki jaanch ke liye sahi hota hai.",
    },
  },
  Pulmonology: {
    specialty: "Pulmonology",
    requiredTopics: ["duration", "severity", "red_flag_check"],
    whySuggested: {
      en: "Pulmonology evaluates breathing difficulties, asthma, persistent cough, and lung health.",
      hi: "पल्मोनोलॉजी विभाग सांस की तकलीफ, दमा, पुरानी खांसी और फेफड़ों की जांच करता है।",
      hinglish:
        "Pulmonology saans ki dikkat, asthma, lambi khansi aur fefdon ki jaanch ke liye sahi vibhag hai.",
    },
  },
  Neurology: {
    specialty: "Neurology",
    requiredTopics: ["duration", "severity", "associated_symptoms"],
    whySuggested: {
      en: "Neurology specializes in recurring headaches, dizziness, nerve symptoms, and sudden neurological changes.",
      hi: "न्यूरोलॉजी विभाग सिर दर्द, माइग्रेन, चक्कर और नसों से जुड़े लक्षणों की जांच करता है।",
      hinglish:
        "Neurology department sir dard, migraine, chakkar aur nason se jude lakshanon ke liye sahi hai.",
    },
  },
  "General Surgery": {
    specialty: "General Surgery",
    requiredTopics: ["body_location", "duration", "associated_symptoms"],
    whySuggested: {
      en: "General Surgery evaluates localized abdominal pain (such as right-sided pain), lumps, hernia, or gallbladder concerns.",
      hi: "जनरल सर्जरी विभाग पेट के किसी एक हिस्से के दर्द, हर्निया, पथरी या गांठ जैसी समस्याओं की जांच करता है।",
      hinglish:
        "General Surgery pet ke kisi ek hisse ke dard (jaise right side), hernia, ya gallbladder ki samasya ki jaanch karta hai.",
    },
  },
  Orthopedics: {
    specialty: "Orthopedics",
    requiredTopics: ["body_location", "duration", "severity"],
    whySuggested: {
      en: "Orthopedics cares for knee and joint pain, back or spine discomfort, sprains, and bone injuries.",
      hi: "ऑर्थोपेडिक्स विभाग घुटनों, जोड़ों, कमर दर्द और हड्डी या मोच की चोट का इलाज करता है।",
      hinglish:
        "Orthopedics department ghutne, jodon ke dard, kamar dard aur haddi ya moch ke liye sahi hai.",
    },
  },
  "Gynecology & Obstetrics": {
    specialty: "Gynecology & Obstetrics",
    requiredTopics: ["duration", "severity", "red_flag_check"],
    whySuggested: {
      en: "Gynecology & Obstetrics handles pregnancy check-ups, menstrual concerns, and women's reproductive health.",
      hi: "स्त्री एवं प्रसूति रोग विभाग गर्भावस्था देखभाल, माहवारी संबंधी समस्याओं और महिला स्वास्थ्य के लिए है।",
      hinglish:
        "Gynecology & Obstetrics pregnancy care, periods se judi dikkat aur mahila swasthya ke liye sahi vibhag hai.",
    },
  },
  Ophthalmology: {
    specialty: "Ophthalmology",
    requiredTopics: ["duration", "severity"],
    whySuggested: {
      en: "Ophthalmology examines blurred vision, eye pain, redness, and cataract concerns.",
      hi: "नेत्र रोग (ऑफ्थैल्मोलॉजी) विभाग धुंधला दिखना, आंख दर्द और मोतियाबिंद की जांच करता है।",
      hinglish:
        "Ophthalmology aankh dard, dhundhla dikhna aur motiyabind (cataract) ki jaanch ke liye sahi hai.",
    },
  },
  Pediatrics: {
    specialty: "Pediatrics",
    requiredTopics: ["duration", "severity", "associated_symptoms"],
    whySuggested: {
      en: "Pediatrics specializes in safe assessment and care for infants, children, and adolescents.",
      hi: "बाल रोग (पीडियाट्रिक्स) विभाग बच्चों और शिशुओं के बुखार व स्वास्थ्य समस्याओं की देखभाल करता है।",
      hinglish:
        "Pediatrics chhote bachon ke bukhar aur swasthya samasyaon ke liye sahi visheshagya vibhag hai.",
    },
  },
  Nephrology: {
    specialty: "Nephrology",
    requiredTopics: ["duration", "associated_symptoms"],
    whySuggested: {
      en: "Nephrology manages kidney function, creatinine changes, and dialysis care.",
      hi: "नेफ्रोलॉजी विभाग गुर्दे (किडनी) की कार्यक्षमता और डायलिसिस देखभाल के लिए है।",
      hinglish:
        "Nephrology kidney function, creatinine aur dialysis care ke liye sahi department hai.",
    },
  },
  Urology: {
    specialty: "Urology",
    requiredTopics: ["duration", "severity", "red_flag_check"],
    whySuggested: {
      en: "Urology treats kidney stones, urinary tract burning, and urine flow concerns.",
      hi: "यूरोलॉजी विभाग गुर्दे की पथरी और पेशाब में जलन या संक्रमण की जांच करता है।",
      hinglish:
        "Urology pathri (kidney stone) aur peshab mein jalan ya infection ki jaanch ke liye sahi hai.",
    },
  },
  ENT: {
    specialty: "ENT",
    requiredTopics: ["duration", "severity"],
    whySuggested: {
      en: "ENT evaluates ear pain, throat infections, tonsils, sinus pressure, and allergies.",
      hi: "ईएनटी (कान-नाक-गला) विभाग कान दर्द, गले की खराश, टॉन्सिल और साइनस के लिए है।",
      hinglish:
        "ENT kaan dard, gale ki kharash, tonsils aur sinus ki samasya ke liye sahi vibhag hai.",
    },
  },
  Dental: {
    specialty: "Dental",
    requiredTopics: ["duration", "severity"],
    whySuggested: {
      en: "Dental specialists handle toothache, gum swelling, cavities, and root canal care.",
      hi: "दंत चिकित्सा (डेंटल) विभाग दांत दर्द, मसूड़ों की सूजन और रूट कैनाल के लिए है।",
      hinglish:
        "Dental vibhag daant dard, masoodon ki sujan aur root canal jaise ilaj ke liye sahi hai.",
    },
  },
  "Radiology & Diagnostics": {
    specialty: "Radiology & Diagnostics",
    requiredTopics: ["chief_complaint"],
    whySuggested: {
      en: "Radiology & Diagnostics centres perform doctor-recommended scans like MRI, CT, X-ray, and ultrasound.",
      hi: "रेडियोलॉजी एवं डायग्नोस्टिक्स केंद्र डॉक्टर की सलाह पर MRI, CT स्कैन, एक्स-रे और अल्ट्रासाउंड करते हैं।",
      hinglish:
        "Radiology & Diagnostics center doctor ke kehne par MRI, CT scan, X-ray aur ultrasound jaanch karte hain.",
    },
  },
  Psychiatry: {
    specialty: "Psychiatry",
    requiredTopics: ["duration", "severity", "red_flag_check"],
    whySuggested: {
      en: "Psychiatry offers confidential medical evaluation and care for depression, severe anxiety, sleep issues, and emotional distress. For 24x7 helpline support call Tele-MANAS at 14416.",
      hi: "मनोरोग (साइकियाट्री) विभाग अवसाद, गंभीर चिंता, नींद की समस्या और मानसिक तनाव के लिए गोपनीय देखभाल देता है। 24x7 निःशुल्क मदद के लिए Tele-MANAS 14416 उपलब्ध है।",
      hinglish:
        "Psychiatry department depression, ghabrahat, neend na aane aur mansik pareshani ke liye confidential care deta hai. 24x7 madad ke liye Tele-MANAS 14416 par bhi baat ki ja sakti hai.",
    },
  },
  "Clinical Psychology/Counselling": {
    specialty: "Clinical Psychology/Counselling",
    requiredTopics: ["duration", "severity", "red_flag_check"],
    whySuggested: {
      en: "Clinical psychologists and counsellors provide structured talk therapy, stress support, and behavioral assessments in a private setting.",
      hi: "क्लिनिकल साइकोलॉजिस्ट और काउंसलर गोपनीय बातचीत थेरेपी, तनाव प्रबंधन और मनोवैज्ञानिक मूल्यांकन में मदद करते हैं।",
      hinglish:
        "Clinical Psychology / Counselling mein baat-cheet therapy, stress support aur psychological assessment ki jaati hai.",
    },
  },
  Dermatology: {
    specialty: "Dermatology",
    requiredTopics: ["body_location", "duration"],
    whySuggested: {
      en: "Dermatology diagnoses and treats skin rashes, itching, fungal infections, allergies, and scalp concerns.",
      hi: "त्वचा रोग (डर्मेटोलॉजी) विभाग चकत्ते, खुजली, फंगल संक्रमण और एलर्जी की जांच करता है।",
      hinglish:
        "Dermatology twacha par daane, khujli, allergy aur fungal infection ki jaanch karta hai.",
    },
  },
  Gastroenterology: {
    specialty: "Gastroenterology",
    requiredTopics: ["duration", "severity", "associated_symptoms"],
    whySuggested: {
      en: "Gastroenterology evaluates persistent acidity, reflux, liver enzymes, jaundice, and digestive endoscopy needs.",
      hi: "गैस्ट्रोएंटरोलॉजी विभाग लगातार एसिडिटी, पीलिया, लिवर और पाचन तंत्र से जुड़ी जांच करता है।",
      hinglish:
        "Gastroenterology lagatar acidity, liver, piliya aur pachan se judi samasyaon ki jaanch karta hai.",
    },
  },
  Endocrinology: {
    specialty: "Endocrinology",
    requiredTopics: ["duration", "associated_symptoms"],
    whySuggested: {
      en: "Endocrinology specializes in thyroid balance, diabetes control, PCOS, and hormone-related evaluations.",
      hi: "एंडोक्रिनोलॉजी विभाग थायरॉइड, डायबिटीज, पीसीओएस और हार्मोन संतुलन की विशेषज्ञ देखभाल करता है।",
      hinglish:
        "Endocrinology thyroid, diabetes aur hormone balance se judi jaanch aur dekhbhal ke liye hai.",
    },
  },
  Oncology: {
    specialty: "Oncology",
    requiredTopics: ["duration", "associated_symptoms"],
    whySuggested: {
      en: "Oncology evaluates suspicious lumps, biopsy needs, cancer screening, chemotherapy, and radiotherapy care.",
      hi: "ऑन्कोलॉजी विभाग कैंसर स्क्रीनिंग, बायोप्सी, कीमोथेरेपी और रेडियोथेरेपी से जुड़ी देखभाल करता है।",
      hinglish:
        "Oncology screening, biopsy report aur cancer care options ke mulyankan ke liye sahi vibhag hai.",
    },
  },
  Physiotherapy: {
    specialty: "Physiotherapy",
    requiredTopics: ["body_location", "duration"],
    whySuggested: {
      en: "Physiotherapy supports post-fracture mobility recovery, joint stiffness, back pain rehab, and guided exercises.",
      hi: "फिजियोथेरेपी फ्रैक्चर के बाद रिकवरी, जोड़ों की जकड़न और कमर दर्द के पुनर्वास में मदद करती है।",
      hinglish:
        "Physiotherapy haddi tootne ke baad recovery, kamar ya jodon ki jakdan kam karne mein madad karti hai.",
    },
  },
  "Plastic & Burns": {
    specialty: "Plastic & Burns",
    requiredTopics: ["severity", "red_flag_check"],
    whySuggested: {
      en: "Plastic & Burns units handle burn dressing, reconstructive wound care, and contracture release.",
      hi: "प्लास्टिक एवं बर्न्स विभाग जलने के घाव, ड्रेसिंग और पुनर्निर्माण सर्जरी की देखभाल करता है।",
      hinglish:
        "Plastic & Burns unit jalne ke ghav ki dressing aur reconstructive dekhbhal karta hai.",
    },
  },
  "Neonatology (NICU)": {
    specialty: "Neonatology (NICU)",
    requiredTopics: ["severity", "red_flag_check"],
    whySuggested: {
      en: "Neonatology (NICU) provides specialized intensive monitoring for premature babies and unwell newborns.",
      hi: "नियोनेटोलॉजी (NICU) समय से पहले जन्मे और बीमार नवजात शिशुओं की गहन देखभाल करता है।",
      hinglish:
        "Neonatology (NICU) kamzor ya bimar navjat shishuon ki special intensive care ke liye hai.",
    },
  },
  Pathology: {
    specialty: "Pathology",
    requiredTopics: ["chief_complaint"],
    whySuggested: {
      en: "Pathology labs run blood panels (CBC, Sugar/HbA1c, Lipid, LFT, KFT, Thyroid) advised by your clinician.",
      hi: "पैथोलॉजी लैब डॉक्टर द्वारा बताई गई खून व यूरिन की जांच (CBC, शुगर, थायरॉइड, LFT/KFT) करती है।",
      hinglish:
        "Pathology labs doctor ki salah par CBC, sugar/HbA1c, thyroid, LFT aur KFT blood tests karti hain.",
    },
  },
  "Emergency/Trauma": {
    specialty: "Emergency/Trauma",
    requiredTopics: ["red_flag_check"],
    whySuggested: {
      en: "Emergency/Trauma bays handle urgent injuries, fractures, chest discomfort, and acute stabilization 24x7.",
      hi: "इमरजेंसी/ट्रॉमा विभाग चोट, दुर्घटना और तुरंत स्थिर करने वाली आपातकालीन देखभाल 24x7 देता है।",
      hinglish:
        "Emergency/Trauma bay chot, accident aur turant stabilization ke liye 24x7 khula rehta hai.",
    },
  },
  "General Medicine": DEFAULT_META,
};

/**
 * Maps Symptom Concepts directly to specific Health Library condition slugs
 * when multiple conditions share the same hospital specialty.
 */
const CONCEPT_CONDITION_HINTS: Array<{
  symptom: string;
  slug: string;
}> = [
  { symptom: "high_bp", slug: "hypertension" },
  { symptom: "chest_pain", slug: "heart-disease" },
  { symptom: "high_sugar", slug: "diabetes" },
  { symptom: "headache", slug: "migraine" },
  { symptom: "acidity_gerd", slug: "acidity-gerd" },
  { symptom: "abdominal_pain", slug: "appendicitis" },
  { symptom: "diarrhea", slug: "diarrhoea-dehydration" },
  { symptom: "joint_knee_pain", slug: "arthritis" },
  { symptom: "back_spine_pain", slug: "back-pain" },
  { symptom: "fracture_trauma", slug: "fracture-injury" },
  { symptom: "kidney_stone_pain", slug: "kidney-stones" },
  { symptom: "urinary_symptoms", slug: "urinary-tract-infection" },
  { symptom: "eye_vision", slug: "cataract-eye-health" },
  { symptom: "ear_throat_pain", slug: "ear-throat-sinus" },
  { symptom: "cough", slug: "cold-flu-cough" },
  { symptom: "pregnancy_concern", slug: "pregnancy-care" },
  { symptom: "period_concern", slug: "pcos" },
  { symptom: "tooth_gum_pain", slug: "oral-care" },
  { symptom: "skin_rash_itching", slug: "skin-problems" },
  { symptom: "fever", slug: "dengue" },
];

export function getSpecialtyMeta(specialty: string): SpecialtyMeta {
  return SPECIALTY_METADATA[specialty] ?? DEFAULT_META;
}

/**
 * Selects the most relevant Health Library condition using /lib/data.ts getters only.
 */
export function findRelatedConditionForContext(
  normalizedMsg: NormalizedMessage,
  facts: ExtractedFacts,
  primarySpecialty: string
): RelatedConditionRef | undefined {
  const allConditions = getAllConditions();
  const combined = `${normalizedMsg.normalizedText} ${normalizedMsg.canonicalRomanText}`;

  // 1. Direct condition slug/name keyword match
  for (const cond of allConditions) {
    const enName = cond.name.en.toLowerCase();
    const firstWord = enName.split(/\s+/)[0] ?? "";
    if (
      combined.includes(enName) ||
      (firstWord.length >= 4 && combined.includes(firstWord))
    ) {
      return { slug: cond.slug, name: cond.name };
    }
  }

  // 2. Symptom concept hint match
  for (const hint of CONCEPT_CONDITION_HINTS) {
    if (facts.symptoms.includes(hint.symptom)) {
      const found = allConditions.find((c) => c.slug === hint.slug);
      if (found) {
        return { slug: found.slug, name: found.name };
      }
    }
  }

  // 3. Fallback to first condition in primarySpecialty
  const bySpec = getConditionsBySpecialty(primarySpecialty);
  if (bySpec[0]) {
    return { slug: bySpec[0].slug, name: bySpec[0].name };
  }

  return undefined;
}

/**
 * Exposes curated specialties and treatment metadata strictly via /lib/data.ts
 * so downstream reasoning and prompt context never invent entities.
 */
export function getCuratedCatalogSummary(): {
  specialties: string[];
  treatments: Array<{ id: string; name: string; specialty: string }>;
} {
  return {
    specialties: getAllSpecialties(),
    treatments: getAllTreatments().map((t) => ({
      id: t.id,
      name: t.name,
      specialty: t.specialty,
    })),
  };
}

export function getTreatmentSummaryById(
  treatmentId?: string
): { id: string; name: string; specialty: string } | undefined {
  if (!treatmentId) return undefined;
  const trt = getTreatmentById(treatmentId);
  if (!trt) return undefined;
  return { id: trt.id, name: trt.name, specialty: trt.specialty };
}

export interface ConditionBrief {
  slug: string;
  name: { en: string; hi: string };
  specialty: string;
  summary: { en: string; hi: string };
  causesTop: { en: string[]; hi: string[] };
  symptomsTop: { en: string[]; hi: string[] };
  treatmentId?: string;
}

const CONDITION_HINDI_ALIASES: Array<{ keywords: string[]; slug: string }> = [
  { keywords: ["cataract", "motiyabind", "मोतियाबिंद"], slug: "cataract-eye-health" },
  { keywords: ["acidity", "gerd", "gas", "heartburn", "एसिडिटी"], slug: "acidity-gerd" },
  { keywords: ["diabetes", "sugar", "madhumeh", "मधुमेह", "शुगर"], slug: "diabetes" },
  { keywords: ["hypertension", "blood pressure", "high bp", "उच्च रक्तचाप"], slug: "hypertension" },
  { keywords: ["dengue", "डेंगू"], slug: "dengue" },
  { keywords: ["malaria", "मलेरिया"], slug: "malaria" },
  { keywords: ["typhoid", "टाइफाइड"], slug: "typhoid" },
  { keywords: ["asthma", "dama", "दमा", "अस्थमा"], slug: "asthma" },
  { keywords: ["thyroid", "थायराइड"], slug: "thyroid-disorders" },
  { keywords: ["migraine", "माइग्रेन"], slug: "migraine" },
  { keywords: ["kidney stone", "pathri", "पथरी"], slug: "kidney-stones" },
  { keywords: ["uti", "urinary tract", "urine infection"], slug: "urinary-tract-infection" },
  { keywords: ["anemia", "anaemia", "khoon ki kami", "एनीमिया"], slug: "anaemia" },
  { keywords: ["pcos", "pcod"], slug: "pcos" },
  { keywords: ["arthritis", "gathiya", "गठिया"], slug: "arthritis" },
  { keywords: ["appendicitis", "अपेन्डिक्स"], slug: "appendicitis" },
  { keywords: ["jaundice", "piliya", "पीलिया", "hepatitis"], slug: "jaundice-hepatitis" },
  { keywords: ["tuberculosis", "tb", "टीबी"], slug: "tuberculosis" },
];

/**
 * Looks up a concise, non-diagnostic condition brief strictly from /lib/data.ts
 * for general health info questions ("What is cataract?", "Acidity kyon hoti hai?").
 */
export function findConditionBriefForQuestion(
  normalizedMsg: NormalizedMessage,
  facts: ExtractedFacts
): ConditionBrief | undefined {
  const allConditions = getAllConditions();
  const combined = `${normalizedMsg.normalizedText} ${normalizedMsg.canonicalRomanText}`;

  for (const alias of CONDITION_HINDI_ALIASES) {
    if (alias.keywords.some((kw) => combined.includes(kw))) {
      const cond = allConditions.find((c) => c.slug === alias.slug);
      if (cond) {
        return {
          slug: cond.slug,
          name: cond.name,
          specialty: cond.specialty,
          summary: cond.summary,
          causesTop: {
            en: cond.causes.en.slice(0, 2),
            hi: cond.causes.hi.slice(0, 2),
          },
          symptomsTop: {
            en: cond.symptoms.en.slice(0, 3),
            hi: cond.symptoms.hi.slice(0, 3),
          },
          treatmentId: cond.treatmentIds[0],
        };
      }
    }
  }

  for (const cond of allConditions) {
    const enName = cond.name.en.toLowerCase();
    const firstWord = enName.split(/\s+/)[0] ?? "";
    if (
      combined.includes(enName) ||
      (firstWord.length >= 4 && combined.includes(firstWord))
    ) {
      return {
        slug: cond.slug,
        name: cond.name,
        specialty: cond.specialty,
        summary: cond.summary,
        causesTop: {
          en: cond.causes.en.slice(0, 2),
          hi: cond.causes.hi.slice(0, 2),
        },
        symptomsTop: {
          en: cond.symptoms.en.slice(0, 3),
          hi: cond.symptoms.hi.slice(0, 3),
        },
        treatmentId: cond.treatmentIds[0],
      };
    }
  }

  for (const hint of CONCEPT_CONDITION_HINTS) {
    if (facts.symptoms.includes(hint.symptom)) {
      const cond = allConditions.find((c) => c.slug === hint.slug);
      if (cond) {
        return {
          slug: cond.slug,
          name: cond.name,
          specialty: cond.specialty,
          summary: cond.summary,
          causesTop: {
            en: cond.causes.en.slice(0, 2),
            hi: cond.causes.hi.slice(0, 2),
          },
          symptomsTop: {
            en: cond.symptoms.hi.length > 0 ? cond.symptoms.en.slice(0, 3) : [],
            hi: cond.symptoms.hi.slice(0, 3),
          },
          treatmentId: cond.treatmentIds[0],
        };
      }
    }
  }

  return undefined;
}
