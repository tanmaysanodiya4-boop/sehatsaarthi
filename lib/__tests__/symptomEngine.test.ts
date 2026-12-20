/**
 * 10-sample verification script across English, Hindi (Devanagari), and Hinglish
 * testing specialty ranking, urgency levels, red flags, and Tele-MANAS safety routing.
 */

import { analyze } from "../symptomEngine";
import type { Lang } from "../i18n";

const SAMPLES: Array<{ text: string; lang: Lang }> = [
  { text: "I have fever and body ache since yesterday", lang: "en" },
  { text: "Severe chest pain with sweating and breathlessness", lang: "en" },
  { text: "सीने में दर्द और सांस फूल रही है", lang: "hi" },
  { text: "Knee pain while walking and stairs", lang: "en" },
  { text: "ghutne mein bahut dard hai chalne mein", lang: "en" },
  { text: "How much does a cataract surgery cost?", lang: "en" },
  { text: "pet mein dard aur ulti ho rahi hai", lang: "en" },
  { text: "मेरा बच्चा 3 साल का है और उसे तेज बुखार है", lang: "hi" },
  { text: "Sudden face drooping and slurred speech", lang: "en" },
  { text: "I feel hopeless and having suicidal thoughts", lang: "en" },
];

function main() {
  console.log("=== SehatSaarthi Symptom Engine (10 Sample Inputs) ===\n");
  SAMPLES.forEach((sample, idx) => {
    const res = analyze(sample.text, sample.lang);
    console.log(
      `${idx + 1}. [${sample.lang.toUpperCase()}] "${sample.text}"`
    );
    console.log(
      `   -> Specialty: ${res.primarySpecialty} | Urgency: ${res.urgency} | Confidence: ${res.confidence}% | TreatmentHint: ${res.suggestedTreatmentId ?? "none"}`
    );
    console.log(
      `   -> Matched Keywords: ${res.matchedKeywords.join(", ") || "(fallback)"}`
    );
    if (res.redFlags.length > 0) {
      console.log(`   -> Red Flags: ${res.redFlags.join(" | ")}`);
    }
    if (res.isSelfHarm) {
      console.log(`   -> Self-Harm Helpline: ${res.compassionateMessage}`);
    }
    console.log("");
  });
}

main();
