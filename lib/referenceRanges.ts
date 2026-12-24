/**
 * Built-in general adult laboratory reference ranges.
 * NOTE: Values are general and indicative only — always compare against
 * the exact lab-specific reference range printed on your report and consult a doctor.
 */

export interface ReferenceTestDefinition {
  canonicalName: string;
  unit: string;
  rangeLow: number;
  rangeHigh: number;
  criticalLow?: number;
  criticalHigh?: number;
  synonyms: string[];
  symptomCue: string; // fed into /lib/symptomEngine.ts to suggest specialty
  explanations: {
    low: { en: string; hi: string };
    high: { en: string; hi: string };
    borderline: { en: string; hi: string };
    critical: { en: string; hi: string };
  };
}

export const ADULT_REFERENCE_RANGES: ReferenceTestDefinition[] = [
  {
    canonicalName: "Hemoglobin (Hb)",
    unit: "g/dL",
    rangeLow: 12.0,
    rangeHigh: 16.5,
    criticalLow: 7.0,
    criticalHigh: 20.0,
    synonyms: ["hb", "hemoglobin", "haemoglobin", "hgb"],
    symptomCue: "weakness fatigue anemia",
    explanations: {
      low: {
        en: "Hemoglobin is below the general adult range, which can be linked with fatigue or low iron/nutrition. Please review with a doctor.",
        hi: "हीमोग्लोबिन सामान्य वयस्क सीमा से कम है, जो कमजोरी या आयरन/पोषण की कमी से जुड़ा हो सकता है। डॉक्टर से सलाह लें।",
      },
      high: {
        en: "Hemoglobin is above the general adult range. Hydration status or other factors can affect it — consult a physician.",
        hi: "हीमोग्लोबिन सामान्य सीमा से अधिक है। शरीर में पानी की कमी या अन्य कारण हो सकते हैं — डॉक्टर को दिखाएं।",
      },
      borderline: {
        en: "Hemoglobin is slightly outside the general adult range. Share this reading with your doctor at your next visit.",
        hi: "हीमोग्लोबिन सामान्य सीमा के बिल्कुल किनारे पर है। अगली जांच में डॉक्टर को अवश्य दिखाएं।",
      },
      critical: {
        en: "Hemoglobin is in a critical range and needs prompt medical evaluation — please see a doctor soon.",
        hi: "हीमोग्लोबिन गंभीर स्तर पर है और तुरंत चिकित्सकीय मूल्यांकन आवश्यक है — कृपया जल्द डॉक्टर से मिलें।",
      },
    },
  },
  {
    canonicalName: "WBC Count (TLC)",
    unit: "/µL",
    rangeLow: 4000,
    rangeHigh: 11000,
    criticalLow: 1500,
    criticalHigh: 25000,
    synonyms: ["wbc", "tlc", "total leucocyte count", "white blood cell", "leukocytes"],
    symptomCue: "fever infection",
    explanations: {
      low: {
        en: "White blood cell count is below the typical range. A doctor can interpret this alongside your symptoms.",
        hi: "श्वेत रक्त कोशिका (WBC) सामान्य सीमा से कम है। लक्षणों के साथ डॉक्टर इसकी सही व्याख्या कर सकते हैं।",
      },
      high: {
        en: "White blood cell count is above the typical range, often seen when the body responds to infection or inflammation.",
        hi: "WBC सामान्य सीमा से अधिक है, जो अक्सर संक्रमण या सूजन के प्रति शरीर की प्रतिक्रिया में देखा जाता है।",
      },
      borderline: {
        en: "WBC count is mildly near the edge of the typical adult range.",
        hi: "WBC संख्या सामान्य वयस्क सीमा के हल्के से बाहर है।",
      },
      critical: {
        en: "WBC count is significantly outside safe thresholds — please consult a doctor promptly.",
        hi: "WBC संख्या काफी असामान्य स्तर पर है — कृपया जल्द डॉक्टर से संपर्क करें।",
      },
    },
  },
  {
    canonicalName: "Platelet Count",
    unit: "lakh/µL",
    rangeLow: 1.5,
    rangeHigh: 4.5,
    criticalLow: 0.5,
    criticalHigh: 8.0,
    synonyms: ["platelet", "platelets", "plt", "platelet count"],
    symptomCue: "dengue fever bleeding",
    explanations: {
      low: {
        en: "Platelet count is below the general adult range; monitoring and medical review are important, especially if you have fever.",
        hi: "प्लेटलेट्स सामान्य सीमा से कम हैं; विशेषकर बुखार होने पर डॉक्टर की निगरानी आवश्यक है।",
      },
      high: {
        en: "Platelet count is above the general adult range. Discuss with a physician to confirm if repeat testing is needed.",
        hi: "प्लेटलेट्स सामान्य सीमा से अधिक हैं। दोबारा जांच के लिए डॉक्टर से परामर्श लें।",
      },
      borderline: {
        en: "Platelet count is slightly near the boundary of the typical range.",
        hi: "प्लेटलेट्स सामान्य सीमा के किनारे पर हैं।",
      },
      critical: {
        en: "Platelet count is critically abnormal and requires urgent medical attention — see a doctor right away.",
        hi: "प्लेटलेट्स गंभीर स्तर पर हैं — कृपया तुरंत डॉक्टर से मिलें।",
      },
    },
  },
  {
    canonicalName: "Fasting Blood Glucose (FBS)",
    unit: "mg/dL",
    rangeLow: 70,
    rangeHigh: 99,
    criticalLow: 50,
    criticalHigh: 250,
    synonyms: ["fbs", "fasting blood glucose", "fasting plasma glucose", "fasting glucose", "fasting blood sugar", "blood sugar fasting", "glucose fasting"],
    symptomCue: "fatigue thirst weakness",
    explanations: {
      low: {
        en: "Fasting blood sugar is lower than typical. Discuss meal timing and readings with your doctor.",
        hi: "फास्टिंग ब्लड शुगर सामान्य से कम है। भोजन व जांच समय के साथ डॉक्टर से सलाह लें।",
      },
      high: {
        en: "Fasting blood sugar is above the general range. A doctor can review diet, lifestyle, and repeat confirmatory tests.",
        hi: "फास्टिंग ब्लड शुगर सामान्य सीमा से अधिक है। डॉक्टर आहार, जीवनशैली और अगली जांच की सलाह दे सकते हैं।",
      },
      borderline: {
        en: "Fasting blood sugar is in the borderline range above 99 mg/dL. Early lifestyle review with a doctor is helpful.",
        hi: "फास्टिंग ब्लड शुगर बॉर्डरलाइन स्तर पर है। समय रहते डॉक्टर से परामर्श लेना लाभकारी रहेगा।",
      },
      critical: {
        en: "Blood sugar is in a critical range — please seek medical evaluation without delay.",
        hi: "ब्लड शुगर गंभीर स्तर पर है — कृपया बिना देरी किए डॉक्टर को दिखाएं।",
      },
    },
  },
  {
    canonicalName: "HbA1c",
    unit: "%",
    rangeLow: 4.0,
    rangeHigh: 5.6,
    criticalHigh: 10.0,
    synonyms: ["hba1c", "glycated hemoglobin", "a1c"],
    symptomCue: "fatigue weakness",
    explanations: {
      low: {
        en: "HbA1c is below the typical range; discuss with your clinician.",
        hi: "HbA1c सामान्य सीमा से कम है; डॉक्टर से चर्चा करें।",
      },
      high: {
        en: "HbA1c is elevated, reflecting higher average blood sugar over the past 2–3 months. Follow up with a physician.",
        hi: "HbA1c बढ़ा हुआ है, जो पिछले 2–3 महीनों के औसत शुगर स्तर को दर्शाता है। डॉक्टर से फॉलो-अप करें।",
      },
      borderline: {
        en: "HbA1c is in the borderline zone (5.7–6.4%). Discuss preventive steps with your doctor.",
        hi: "HbA1c बॉर्डरलाइन स्तर पर है। डॉक्टर से बचाव के उपाय पूछें।",
      },
      critical: {
        en: "HbA1c is markedly elevated — please consult a doctor promptly for a structured care plan.",
        hi: "HbA1c काफी अधिक है — कृपया जल्द डॉक्टर से सलाह लें।",
      },
    },
  },
  {
    canonicalName: "Total Cholesterol",
    unit: "mg/dL",
    rangeLow: 120,
    rangeHigh: 200,
    criticalHigh: 320,
    synonyms: ["total cholesterol", "cholesterol total", "cholesterol"],
    symptomCue: "heart blood pressure",
    explanations: {
      low: {
        en: "Total cholesterol is slightly below 120 mg/dL; review with your doctor in context of nutrition.",
        hi: "कुल कोलेस्ट्रॉल 120 mg/dL से थोड़ा कम है; डॉक्टर से सामान्य समीक्षा करें।",
      },
      high: {
        en: "Total cholesterol is above 200 mg/dL. Reviewing diet, exercise, and heart health risk with a doctor is recommended.",
        hi: "कुल कोलेस्ट्रॉल 200 mg/dL से अधिक है। आहार, व्यायाम और हृदय स्वास्थ्य के लिए डॉक्टर से सलाह लें।",
      },
      borderline: {
        en: "Total cholesterol is mildly near the upper limit; a balanced diet and follow-up check help.",
        hi: "कुल कोलेस्ट्रॉल ऊपरी सीमा के पास है; संतुलित आहार और नियमित जांच उपयोगी है।",
      },
      critical: {
        en: "Cholesterol is markedly elevated — please consult a doctor or cardiologist soon.",
        hi: "कोलेस्ट्रॉल बहुत अधिक है — कृपया जल्द डॉक्टर या हृदय रोग विशेषज्ञ से मिलें।",
      },
    },
  },
  {
    canonicalName: "LDL Cholesterol",
    unit: "mg/dL",
    rangeLow: 50,
    rangeHigh: 100,
    criticalHigh: 190,
    synonyms: ["ldl", "ldl cholesterol", "low density lipoprotein"],
    symptomCue: "heart blood pressure",
    explanations: {
      low: {
        en: "LDL cholesterol is below 50 mg/dL, generally favorable unless advised otherwise by your doctor.",
        hi: "LDL कोलेस्ट्रॉल कम है, जो सामान्यतः चिंताजनक नहीं माना जाता फिर भी डॉक्टर से पूछें।",
      },
      high: {
        en: "LDL cholesterol is above the optimal threshold. Discuss heart-healthy diet and follow-up with a doctor.",
        hi: "LDL कोलेस्ट्रॉल सामान्य स्तर से अधिक है। हृदय स्वास्थ्य के लिए डॉक्टर से परामर्श लें।",
      },
      borderline: {
        en: "LDL cholesterol is mildly above the optimal 100 mg/dL range.",
        hi: "LDL कोलेस्ट्रॉल हल्का सा बॉर्डरलाइन स्तर पर है।",
      },
      critical: {
        en: "LDL cholesterol is very high — please consult a doctor promptly.",
        hi: "LDL कोलेस्ट्रॉल काफी अधिक है — कृपया जल्द डॉक्टर से सलाह लें।",
      },
    },
  },
  {
    canonicalName: "TSH (Thyroid Stimulating Hormone)",
    unit: "µIU/mL",
    rangeLow: 0.4,
    rangeHigh: 4.2,
    criticalLow: 0.05,
    criticalHigh: 20.0,
    synonyms: ["tsh", "thyroid stimulating hormone", "s.tsh", "serum tsh"],
    symptomCue: "fatigue weakness thyroid",
    explanations: {
      low: {
        en: "TSH is below the general adult range, which can occur when thyroid hormone levels are higher. Consult a physician.",
        hi: "TSH सामान्य सीमा से कम है, जो थायरॉइड हार्मोन के बढ़ने पर हो सकता है। डॉक्टर से मिलें।",
      },
      high: {
        en: "TSH is above the general adult range, commonly evaluated when thyroid activity is slower. Review with a doctor.",
        hi: "TSH सामान्य सीमा से अधिक है, जिसकी जांच थायरॉइड गतिविधि धीमी होने पर की जाती है। डॉक्टर से सलाह लें।",
      },
      borderline: {
        en: "TSH is mildly outside the typical range; doctors often recommend repeating it to confirm.",
        hi: "TSH सामान्य सीमा के थोड़ा बाहर है; डॉक्टर अक्सर पुष्टि के लिए दोबारा जांच की सलाह देते हैं।",
      },
      critical: {
        en: "TSH is significantly outside normal limits — please see a doctor soon.",
        hi: "TSH सामान्य सीमा से काफी बाहर है — कृपया जल्द डॉक्टर से मिलें।",
      },
    },
  },
  {
    canonicalName: "Free T4 (FT4)",
    unit: "ng/dL",
    rangeLow: 0.8,
    rangeHigh: 1.8,
    criticalLow: 0.4,
    criticalHigh: 4.0,
    synonyms: ["ft4", "free t4", "t4 free", "thyroxine free"],
    symptomCue: "fatigue weakness",
    explanations: {
      low: {
        en: "Free T4 is below the general range; evaluate together with TSH with your doctor.",
        hi: "Free T4 सामान्य सीमा से कम है; डॉक्टर से TSH के साथ इसकी समीक्षा कराएं।",
      },
      high: {
        en: "Free T4 is above the general range; evaluate together with TSH with your doctor.",
        hi: "Free T4 सामान्य सीमा से अधिक है; डॉक्टर से TSH के साथ इसकी समीक्षा कराएं।",
      },
      borderline: {
        en: "Free T4 is near the edge of the typical adult range.",
        hi: "Free T4 सामान्य वयस्क सीमा के किनारे पर है।",
      },
      critical: {
        en: "Free T4 is in a markedly abnormal range — please consult a doctor promptly.",
        hi: "Free T4 काफी असामान्य स्तर पर है — कृपया जल्द डॉक्टर से मिलें।",
      },
    },
  },
  {
    canonicalName: "Free T3 (FT3)",
    unit: "pg/mL",
    rangeLow: 2.3,
    rangeHigh: 4.2,
    synonyms: ["ft3", "free t3", "t3 free", "triiodothyronine free"],
    symptomCue: "fatigue weakness",
    explanations: {
      low: {
        en: "Free T3 is slightly below the general adult range; review alongside TSH and FT4.",
        hi: "Free T3 सामान्य से कम है; TSH और FT4 के साथ डॉक्टर को दिखाएं।",
      },
      high: {
        en: "Free T3 is above the general adult range; review alongside TSH and FT4.",
        hi: "Free T3 सामान्य से अधिक है; TSH और FT4 के साथ डॉक्टर को दिखाएं।",
      },
      borderline: {
        en: "Free T3 is near the boundary of the typical range.",
        hi: "Free T3 सामान्य सीमा के किनारे पर है।",
      },
      critical: {
        en: "Free T3 is markedly abnormal — consult a physician promptly.",
        hi: "Free T3 काफी असामान्य है — जल्द डॉक्टर से मिलें।",
      },
    },
  },
  {
    canonicalName: "Serum Creatinine",
    unit: "mg/dL",
    rangeLow: 0.6,
    rangeHigh: 1.3,
    criticalHigh: 3.0,
    synonyms: ["creatinine", "serum creatinine", "s.creatinine", "creat"],
    symptomCue: "kidney failure creatinine dialysis",
    explanations: {
      low: {
        en: "Creatinine is slightly below 0.6 mg/dL, often related to lower muscle mass or hydration.",
        hi: "क्रिएटिनिन 0.6 mg/dL से थोड़ा कम है, जो सामान्य शारीरिक बनावट से भी हो सकता है।",
      },
      high: {
        en: "Serum creatinine is above the general adult range, which warrants checking kidney function with a doctor.",
        hi: "सीरम क्रिएटिनिन सामान्य सीमा से अधिक है — किडनी फंक्शन की समीक्षा के लिए डॉक्टर से मिलें।",
      },
      borderline: {
        en: "Serum creatinine is slightly above the typical adult range; hydration and repeat checks may be advised.",
        hi: "सीरम क्रिएटिनिन हल्का सा ऊपरी सीमा पर है; डॉक्टर दोबारा जांच की सलाह दे सकते हैं।",
      },
      critical: {
        en: "Serum creatinine is critically elevated — please see a doctor or kidney specialist (Nephrologist) soon.",
        hi: "सीरम क्रिएटिनिन गंभीर रूप से बढ़ा हुआ है — कृपया जल्द डॉक्टर या किडनी विशेषज्ञ से मिलें।",
      },
    },
  },
  {
    canonicalName: "Blood Urea",
    unit: "mg/dL",
    rangeLow: 15,
    rangeHigh: 45,
    criticalHigh: 100,
    synonyms: ["urea", "blood urea", "bun", "serum urea"],
    symptomCue: "kidney failure creatinine",
    explanations: {
      low: {
        en: "Blood urea is mildly below the general range; usually interpreted alongside diet and liver/kidney markers.",
        hi: "ब्लड यूरिया सामान्य से थोड़ा कम है; डॉक्टर इसे अन्य रिपोर्ट के साथ देखते हैं।",
      },
      high: {
        en: "Blood urea is above the general range. Hydration and kidney markers should be reviewed by a physician.",
        hi: "ब्लड यूरिया सामान्य सीमा से अधिक है। डॉक्टर से किडनी जांच की समीक्षा कराएं।",
      },
      borderline: {
        en: "Blood urea is mildly near the upper boundary.",
        hi: "ब्लड यूरिया ऊपरी सीमा के पास है।",
      },
      critical: {
        en: "Blood urea is markedly elevated — please consult a doctor promptly.",
        hi: "ब्लड यूरिया काफी अधिक है — कृपया जल्द डॉक्टर को दिखाएं।",
      },
    },
  },
  {
    canonicalName: "SGPT (ALT)",
    unit: "U/L",
    rangeLow: 7,
    rangeHigh: 45,
    criticalHigh: 200,
    synonyms: ["sgpt", "alt", "alanine aminotransferase", "sgpt/alt"],
    symptomCue: "stomach pain vomiting",
    explanations: {
      low: {
        en: "SGPT (ALT) is within low-normal range and rarely clinically concerning.",
        hi: "SGPT (ALT) कम है, जो सामान्यतः चिंताजनक नहीं होता।",
      },
      high: {
        en: "SGPT (ALT) is elevated above the typical liver enzyme range. Avoid self-medication and review with a doctor.",
        hi: "SGPT (ALT) लिवर एंजाइम सामान्य सीमा से अधिक है। बिना सलाह कोई दवा न लें और डॉक्टर को दिखाएं।",
      },
      borderline: {
        en: "SGPT (ALT) is mildly elevated near the upper reference edge.",
        hi: "SGPT (ALT) हल्का सा बढ़ा हुआ है।",
      },
      critical: {
        en: "SGPT (ALT) is significantly elevated — please consult a doctor soon.",
        hi: "SGPT (ALT) बहुत अधिक बढ़ा हुआ है — कृपया जल्द डॉक्टर से मिलें।",
      },
    },
  },
  {
    canonicalName: "SGOT (AST)",
    unit: "U/L",
    rangeLow: 8,
    rangeHigh: 40,
    criticalHigh: 200,
    synonyms: ["sgot", "ast", "aspartate aminotransferase", "sgot/ast"],
    symptomCue: "stomach pain vomiting",
    explanations: {
      low: {
        en: "SGOT (AST) is below 8 U/L, generally not concerning.",
        hi: "SGOT (AST) सामान्यतः चिंताजनक नहीं है।",
      },
      high: {
        en: "SGOT (AST) is above the typical range. Discuss liver and muscle markers with a doctor.",
        hi: "SGOT (AST) सामान्य सीमा से अधिक है। डॉक्टर से परामर्श लें।",
      },
      borderline: {
        en: "SGOT (AST) is mildly near the upper limit.",
        hi: "SGOT (AST) ऊपरी सीमा के पास है।",
      },
      critical: {
        en: "SGOT (AST) is significantly elevated — please consult a doctor soon.",
        hi: "SGOT (AST) काफी बढ़ा हुआ है — कृपया जल्द डॉक्टर से मिलें।",
      },
    },
  },
  {
    canonicalName: "Total Bilirubin",
    unit: "mg/dL",
    rangeLow: 0.2,
    rangeHigh: 1.2,
    criticalHigh: 4.0,
    synonyms: ["bilirubin", "total bilirubin", "serum bilirubin"],
    symptomCue: "stomach pain vomiting",
    explanations: {
      low: {
        en: "Bilirubin is low and typically not concerning.",
        hi: "बिलिरुबिन कम है और सामान्यतः चिंता का विषय नहीं है।",
      },
      high: {
        en: "Total bilirubin is above the typical range; a physician should review liver and bile-duct health.",
        hi: "टोटल बिलिरुबिन सामान्य से अधिक है; डॉक्टर से लिवर जांच की सलाह लें।",
      },
      borderline: {
        en: "Total bilirubin is mildly above 1.2 mg/dL.",
        hi: "टोटल बिलिरुबिन हल्का सा 1.2 mg/dL से अधिक है।",
      },
      critical: {
        en: "Total bilirubin is critically high — please consult a doctor promptly.",
        hi: "टोटल बिलिरुबिन बहुत अधिक है — कृपया जल्द डॉक्टर को दिखाएं।",
      },
    },
  },
];

/**
 * Matches a parsed test name to our built-in adult reference table using exact
 * or normalized synonym lookup.
 */
const OTHER_TEST = /\b(hdl|vldl|ratio|direct|indirect|conjugated|unconjugated|mean|mch|mchc|mpv|pdw|clearance|urine|urinary|prandial|pp|ppbs|random)\b/;

export function findReferenceDefinition(
  rawName: string
): ReferenceTestDefinition | undefined {
  const clean = rawName
    .toLowerCase()
    .replace(/[()[\]:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // First try exact synonym match
  for (const def of ADULT_REFERENCE_RANGES) {
    if (def.canonicalName.toLowerCase() === clean) return def;
    if (def.synonyms.some((s) => s === clean)) return def;
  }

  // A relative of a test we know is not that test: HDL is not total cholesterol, MCH is not hemoglobin.
  if (OTHER_TEST.test(clean)) return undefined;

  // Fallback substring match (longest synonym first)
  const candidates: Array<{ def: ReferenceTestDefinition; len: number }> = [];
  for (const def of ADULT_REFERENCE_RANGES) {
    for (const syn of def.synonyms) {
      // Whole words only: "fasting blood glucose" contains the letters "ast", but it is not the AST test.
      const at = clean.indexOf(syn);
      if (at >= 0 && !/[a-z0-9]$/.test(clean.slice(0, at)) && /^s?([^a-z0-9]|$)/.test(clean.slice(at + syn.length))) {
        candidates.push({ def, len: syn.length });
      }
    }
  }
  candidates.sort((a, b) => b.len - a.len);
  return candidates[0]?.def;
}
