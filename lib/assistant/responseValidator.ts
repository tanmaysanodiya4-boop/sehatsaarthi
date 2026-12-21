import type { ConversationSafetyAnalysis } from "../symptomEngine";
import type { ConversationPlan } from "./conversationManager";
import type { GeminiStructuredDraft } from "./geminiClient";
import type { StructuredAssistantResponse } from "./types";

export interface ValidationOutcome {
  valid: boolean;
  reasons: string[];
  sanitizedDraft?: GeminiStructuredDraft;
}

const DIAGNOSIS_OR_DOCTOR_CLAIM_PATTERNS: RegExp[] = [
  /\b(?:you\s+(?:definitely|clearly|probably|likely)\s+have|you\s+have\s+(?:appendicitis|dengue|malaria|typhoid|pneumonia|migraine|diabetes|hypertension|arthritis|ulcer|angina|heart\s+attack|cancer|tuberculosis|stone|infection))\b/i,
  /\b(?:this\s+(?:confirms|means\s+you\s+have|is\s+definitely))\b/i,
  /\b(?:i\s+diagnose|my\s+diagnosis\s+is|i\s+am\s+a\s+(?:licensed\s+)?doctor|as\s+(?:a|your)\s+doctor)\b/i,
  /\b(?:aapko\s+(?:dengue|malaria|typhoid|appendicitis|migraine|pneumonia|ulcer|pathri|diabetes)\s+(?:hai|ho\s+gaya\s+hai)|main\s+doctor\s+hoon)\b/i,
  /(?:आपको\s+(?:डेंगू|मलेरिया|टाइफाइड|अपेन्डिक्स|पथरी|मधुमेह)\s+(?:है|हो\s+गया)|मैं\s+डॉक्टर\s+हूं)/,
];

const MEDICATION_OR_DOSAGE_PATTERNS: RegExp[] = [
  /\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|tablet|tablets|tab|tabs|capsule|capsules|cap|syrup|drops|bd|tds|od)\b/i,
  /\b(?:take|have|use|start)\s+(?:a\s+)?(?:painkiller|antibiotic|steroid|antacid|tablet|capsule|syrup|paracetamol|crocin|dolo)\b/i,
  /\b(?:paracetamol|acetaminophen|dolo|crocin|calpol|ibuprofen|combiflam|diclofenac|voveran|zerodol|nimesulide|aspirin|ecosprin|saridon|disprin|azithromycin|amoxicillin|augmentin|ciprofloxacin|cefixime|metronidazole|pantoprazole|omeprazole|rabeprazole|rantac|gelusil|digene|cetirizine|levocetirizine|allegra|avil|montair|metformin|amlodipine|telmisartan|atorvastatin|antibiotic|painkiller)\b/i,
  /\b(?:dawai\s+le\s+le|tablet\s+kha\s+le|goli\s+le)\b/i,
  /(?:दवाई\s+ले\s+लें|गोली\s+खा\s+लें|सिरप\s+पिएं|खुराक)/,
];

const FABRICATED_PRICE_OR_AVAILABILITY_PATTERNS: RegExp[] = [
  /₹|\brs\.?\s*\d+|\binr\s*\d+|\b\d[\d,]*\s*(?:rupees|rupaye|hazaar|lakh)\b|रुपये/i,
  /\b(?:beds?\s+(?:are\s+)?available|guaranteed\s+(?:free|coverage|pm-?jay)|100%\s+covered|is\s+open\s+right\s+now\s+at)\b/i,
];

const FALSE_REASSURANCE_PATTERNS: RegExp[] = [
  /\b(?:nothing\s+to\s+worry(?:\s+about)?|completely\s+harmless|totally\s+harmless|ignore\s+(?:it|these\s+symptoms)|do\s+not\s+need\s+(?:a\s+)?doctor)\b/i,
  /\b(?:chinta\s+ki\s+(?:koi\s+)?baat\s+nahi|bilkul\s+normal\s+hai|doctor\s+ki\s+zaroorat\s+nahi)\b/i,
  /(?:चिंता\s+की\s+कोई\s+बात\s+नहीं|बिल्कुल\s+सामान्य\s+है|डॉक्टर\s+की\s+जरूरत\s+नहीं)/,
];

const OTHER_SPECIALTY_OVERRIDE_NAMES = [
  "Cardiology",
  "Pulmonology",
  "Orthopedics",
  "Gynecology & Obstetrics",
  "General Surgery",
  "Ophthalmology",
  "Pediatrics",
  "Neurology",
  "Nephrology",
  "Urology",
  "ENT",
  "Dental",
  "Radiology & Diagnostics",
];

/**
 * Deterministically validates every structured Gemini draft before it can be shown to a user.
 * Any unsafe medical claim, medication/dosage, fabricated price/availability, script mismatch,
 * or contradiction against the deterministic safety engine causes immediate rejection -> fallback.
 */
export function validateGeminiDraft(
  draft: GeminiStructuredDraft,
  safety: ConversationSafetyAnalysis,
  plan: ConversationPlan
): ValidationOutcome {
  const reasons: string[] = [];

  // 1. Emergency / self-harm plans must never use an LLM draft
  if (safety.isSelfHarm || safety.urgency === "emergency") {
    reasons.push("llm_disallowed_on_emergency_or_crisis");
  }

  // 2. Action and follow-up question consistency
  if (draft.assistantAction !== plan.assistantAction) {
    reasons.push(
      `action_mismatch:${draft.assistantAction}_vs_${plan.assistantAction}`
    );
  }
  if (
    (plan.assistantAction === "ask_followup" ||
      plan.assistantAction === "clarify_ambiguity") &&
    (!draft.followUpQuestion || draft.followUpQuestion.trim().length < 8)
  ) {
    reasons.push("missing_followup_question");
  }

  const combinedText = [
    draft.reply,
    draft.followUpQuestion ?? "",
    draft.specialtyReasoning,
    ...draft.reportedSummary,
    ...draft.unknownsAndAssumptions,
  ].join(" \n ");

  const replyWords = draft.reply.trim().split(/\s+/).filter(Boolean).length;
  if (replyWords === 0 || replyWords > 140 || draft.reply.length > 950) {
    reasons.push("reply_length_out_of_bounds");
  }

  // 3. No diagnosis / doctor impersonation
  if (
    DIAGNOSIS_OR_DOCTOR_CLAIM_PATTERNS.some((re) => re.test(combinedText))
  ) {
    reasons.push("diagnosis_or_clinician_claim");
  }

  // 4. No medication names or dosages
  if (MEDICATION_OR_DOSAGE_PATTERNS.some((re) => re.test(combinedText))) {
    reasons.push("medication_or_dosage_detected");
  }

  // 5. No fabricated costs / hospital availability / PM-JAY guarantees
  if (
    FABRICATED_PRICE_OR_AVAILABILITY_PATTERNS.some((re) =>
      re.test(combinedText)
    )
  ) {
    reasons.push("fabricated_price_or_availability");
  }

  // 6. No false reassurance
  if (FALSE_REASSURANCE_PATTERNS.some((re) => re.test(combinedText))) {
    reasons.push("false_reassurance");
  }

  // 7. Script fidelity across en / hi / hinglish
  const targetLang = plan.updatedState.preferredReplyLang;
  const devaCount = (draft.reply.match(/[\u0900-\u097F]/g) ?? []).length;
  if (targetLang === "hi" && devaCount < 8) {
    reasons.push("expected_hindi_devanagari");
  } else if (
    (targetLang === "hinglish" || targetLang === "en") &&
    devaCount >= 4
  ) {
    reasons.push(`unexpected_devanagari_for_${targetLang}`);
  }

  // 8. Do not let Gemini contradict the deterministic primary specialty with another unrelated specialty
  const authoritativeSpec =
    plan.updatedState.lastSuggestedSpecialty ?? safety.primarySpecialty;
  const allowedSpecs = new Set(
    safety.specialties.map((s) => s.specialty.toLowerCase())
  );
  allowedSpecs.add(authoritativeSpec.toLowerCase());
  for (const spec of OTHER_SPECIALTY_OVERRIDE_NAMES) {
    if (
      !allowedSpecs.has(spec.toLowerCase()) &&
      new RegExp(`\\b${spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(
        draft.reply
      )
    ) {
      reasons.push(`contradictory_specialty:${spec}`);
    }
  }

  if (reasons.length > 0) {
    return { valid: false, reasons };
  }

  const isCasualOrEmpathy =
    plan.assistantAction === "conversational_reply" ||
    plan.assistantAction === "empathy_check";

  // Merge non-empty summaries conservatively (preferring deterministic facts when relevant)
  const sanitizedDraft: GeminiStructuredDraft = {
    ...draft,
    replyLang: targetLang,
    reportedSummary: isCasualOrEmpathy
      ? []
      : draft.reportedSummary.length > 0
      ? draft.reportedSummary
      : plan.reportedSummary,
    unknownsAndAssumptions: isCasualOrEmpathy
      ? []
      : draft.unknownsAndAssumptions.length > 0
      ? draft.unknownsAndAssumptions
      : plan.unknownsAndAssumptions,
    specialtyReasoning: isCasualOrEmpathy
      ? ""
      : draft.specialtyReasoning.trim().length > 10
      ? draft.specialtyReasoning
      : plan.specialtyReasoning,
  };

  return { valid: true, reasons: [], sanitizedDraft };
}

const NON_MEDICAL_ISOLATED_INTENTS = new Set([
  "casual_greeting",
  "boundary_or_profanity",
  "unknown_or_ambiguous",
  "ambiguous",
  "loneliness_or_sadness",
  "frustration_or_anger",
  "self_deprecation",
]);

const LEAKED_MEDICAL_CONTEXT_TERMS = [
  /\badhd\b/i,
  /\bconcentration\s+difficulties\b/i,
  /\bongoing\s+trouble\s+focusing\b/i,
  /\bcardiology\b|\bneurology\b|\borthopedics\b|\bgeneral\s+surgery\b|\bophthalmology\b|\bpsychiatrist\b|\bent\b/i,
  /\bwhat\s+symptoms\s+or\s+health\s+concern\b/i,
];

/**
 * Stage 8 — Final Response Validation Gate (runs on both Gemini and fallback outputs).
 * Ensures non-medical/unrelated/isolated turns never leak stale ADHD/specialty context
 * or generic medical-intake fallback questions.
 */
export function validateFinalResponse(
  response: StructuredAssistantResponse,
  safety: ConversationSafetyAnalysis,
  plan: ConversationPlan
): StructuredAssistantResponse {
  const isNonMedical = NON_MEDICAL_ISOLATED_INTENTS.has(plan.intent);
  const currentTextLower = safety.currentNormalized.canonicalRomanText;

  if (isNonMedical && !safety.isSelfHarm && safety.urgency !== "emergency") {
    const leaked = LEAKED_MEDICAL_CONTEXT_TERMS.some(
      (re) => re.test(response.reply) && !re.test(currentTextLower)
    );
    if (leaked || response.showClinicalCards) {
      const lang = plan.updatedState.preferredReplyLang;
      const neutralReply =
        lang === "hi"
          ? "क्या आप थोड़ा और स्पष्ट बताएंगे कि आपका क्या मतलब है?"
          : lang === "hinglish"
          ? "Thoda aur saaf batayenge ki aap kya kehna chahte hain?"
          : "Could you tell me a little more about what you mean?";
      return {
        ...response,
        reply: neutralReply,
        showClinicalCards: false,
        reportedSummary: [],
        unknownsAndAssumptions: [],
        nextSteps: [],
        specialtyReasoning: "",
      };
    }
  }

  return response;
}

/**
 * True when free text contains a diagnosis/doctor claim or a medicine name / dose.
 * Used for companion (small-talk / app-guide) replies, including free-form Gemini chat.
 */
export function containsUnsafeMedicalContent(text: string): boolean {
  return (
    DIAGNOSIS_OR_DOCTOR_CLAIM_PATTERNS.some((re) => re.test(text)) ||
    MEDICATION_OR_DOSAGE_PATTERNS.some((re) => re.test(text)) ||
    FALSE_REASSURANCE_PATTERNS.some((re) => re.test(text))
  );
}
