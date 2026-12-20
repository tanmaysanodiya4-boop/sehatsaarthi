import { getSpecialtyMeta, findRelatedConditionForContext } from "./knowledgeMapper";
import type { ConversationSafetyAnalysis } from "../symptomEngine";
import type {
  AssistantAction,
  AssistantLang,
  ClarificationTopic,
  ConsultationIntent,
  ConsultationStage,
  ConversationState,
  ExtractedFacts,
  RelatedConditionRef,
} from "./types";

export interface ConversationPlan {
  updatedState: ConversationState;
  assistantAction: AssistantAction;
  nextQuestionTopic?: ClarificationTopic;
  reportedSummary: string[];
  unknownsAndAssumptions: string[];
  specialtyReasoning: string;
  relatedCondition?: RelatedConditionRef;
}

const SYMPTOM_LABELS: Record<string, Record<AssistantLang, string>> = {
  chest_pain: {
    en: "chest pain or tightness",
    hi: "सीने में दर्द या भारीपन",
    hinglish: "seene mein dard ya bharipan",
  },
  sweating: {
    en: "sweating or uneasiness",
    hi: "पसीना या घबराहट",
    hinglish: "pasina ya ghabrahat",
  },
  palpitations: {
    en: "fast heartbeat / palpitations",
    hi: "तेज धड़कन",
    hinglish: "tez dhadkan",
  },
  high_bp: {
    en: "high blood pressure",
    hi: "बढ़ा हुआ ब्लड प्रेशर (BP)",
    hinglish: "high blood pressure (BP)",
  },
  breathing_difficulty: {
    en: "difficulty breathing",
    hi: "सांस लेने में तकलीफ",
    hinglish: "saans lene mein dikkat",
  },
  cough: { en: "cough", hi: "खांसी", hinglish: "khansi" },
  fever: { en: "fever", hi: "बुखार", hinglish: "bukhar" },
  headache: { en: "headache", hi: "सिर दर्द", hinglish: "sir mein dard" },
  dizziness: { en: "dizziness", hi: "चक्कर आना", hinglish: "chakkar aana" },
  abdominal_pain: {
    en: "abdominal / stomach pain",
    hi: "पेट में दर्द",
    hinglish: "pet mein dard",
  },
  vomiting: { en: "vomiting / nausea", hi: "उल्टी / मतली", hinglish: "ulti ya matli" },
  diarrhea: { en: "loose motions / diarrhea", hi: "दस्त", hinglish: "dast / loose motion" },
  acidity_gerd: { en: "acidity / gas", hi: "एसिडिटी / गैस", hinglish: "acidity ya gas" },
  joint_knee_pain: {
    en: "knee or joint pain",
    hi: "घुटने या जोड़ों में दर्द",
    hinglish: "ghutne ya jodon mein dard",
  },
  back_spine_pain: {
    en: "back or spine pain",
    hi: "कमर या पीठ दर्द",
    hinglish: "kamar ya peeth dard",
  },
  fracture_trauma: {
    en: "possible fracture or sprain",
    hi: "हड्डी चोट या मोच",
    hinglish: "haddi ki chot ya moch",
  },
  urinary_symptoms: {
    en: "burning or pain while urinating",
    hi: "पेशाब में जलन या दर्द",
    hinglish: "peshab mein jalan ya dard",
  },
  kidney_stone_pain: {
    en: "kidney stone concern",
    hi: "पथरी की समस्या",
    hinglish: "pathri (kidney stone) ki dikkat",
  },
  skin_rash_itching: {
    en: "skin rash or itching",
    hi: "त्वचा पर दाने या खुजली",
    hinglish: "skin par daane ya khujli",
  },
  eye_vision: {
    en: "eye pain or blurry vision",
    hi: "आंख की समस्या / धुंधला दिखना",
    hinglish: "aankh mein dikkat ya dhundhla dikhna",
  },
  ear_throat_pain: {
    en: "ear or throat discomfort",
    hi: "कान या गले में दर्द",
    hinglish: "kaan ya gale mein dard",
  },
  tooth_gum_pain: {
    en: "tooth or gum pain",
    hi: "दांत या मसूड़ों में दर्द",
    hinglish: "daant ya masoodon mein dard",
  },
  pregnancy_concern: {
    en: "pregnancy-related question",
    hi: "गर्भावस्था संबंधी प्रश्न",
    hinglish: "pregnancy se juda sawal",
  },
  period_concern: {
    en: "menstrual / period concern",
    hi: "माहवारी संबंधी समस्या",
    hinglish: "periods se judi dikkat",
  },
  high_sugar: {
    en: "high blood sugar / diabetes",
    hi: "बढ़ी हुई शुगर / मधुमेह",
    hinglish: "high sugar / diabetes",
  },
  weakness_fatigue: {
    en: "weakness or fatigue",
    hi: "कमजोरी या थकान",
    hinglish: "kamzori ya thakan",
  },
};

const LOCATION_LABELS: Record<string, Record<AssistantLang, string>> = {
  abdomen_right: {
    en: "right side of abdomen",
    hi: "पेट के दाहिनी तरफ",
    hinglish: "pet ke right side",
  },
  abdomen_left: {
    en: "left side of abdomen",
    hi: "पेट के बाईं तरफ",
    hinglish: "pet ke left side",
  },
  abdomen: { en: "abdomen", hi: "पेट", hinglish: "pet" },
  chest: { en: "chest area", hi: "सीने का हिस्सा", hinglish: "seene ka hissa" },
  head: { en: "head", hi: "सिर", hinglish: "sir" },
  knee_or_joint: { en: "knee / joints", hi: "घुटना / जोड़", hinglish: "ghutna / jod" },
  back_spine: { en: "back / spine", hi: "कमर / रीढ़", hinglish: "kamar / peeth" },
  eye: { en: "eye", hi: "आंख", hinglish: "aankh" },
  ear_throat: { en: "ear / throat", hi: "कान / गला", hinglish: "kaan / gala" },
  tooth_gum: { en: "tooth / gums", hi: "दांत / मसूड़े", hinglish: "daant / masoode" },
  urinary: { en: "urinary tract", hi: "मूत्र मार्ग", hinglish: "peshab ka hissa" },
  skin: { en: "skin", hi: "त्वचा", hinglish: "skin" },
  pelvic_obgyn: { en: "women's / maternal health", hi: "महिला / मातृ स्वास्थ्य", hinglish: "mahila / pregnancy care" },
};

const INHERENT_LOCATION_SYMPTOMS = new Set([
  "headache",
  "dizziness",
  "chest_pain",
  "tooth_gum_pain",
  "eye_vision",
  "ear_throat_pain",
  "joint_knee_pain",
  "back_spine_pain",
  "urinary_symptoms",
  "high_bp",
  "high_sugar",
  "fever",
  "cough",
  "breathing_difficulty",
]);

function createSessionId(): string {
  return `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function deriveAnsweredTopics(
  facts: ExtractedFacts,
  safety: ConversationSafetyAnalysis,
  priorAsked: ClarificationTopic[]
): ClarificationTopic[] {
  const answered = new Set<ClarificationTopic>();

  if (
    facts.symptoms.length > 0 ||
    safety.matchedKeywords.length > 0
  ) {
    answered.add("chief_complaint");
  }
  if (facts.duration) {
    answered.add("duration");
  }
  if (
    facts.bodyLocations.length > 0 ||
    facts.symptoms.some((s) => INHERENT_LOCATION_SYMPTOMS.has(s))
  ) {
    answered.add("body_location");
  }
  if (facts.severity !== "unknown") {
    answered.add("severity");
  }
  if (
    facts.negatedRedFlags.length > 0 ||
    safety.urgency !== "routine" ||
    priorAsked.includes("red_flag_check")
  ) {
    answered.add("red_flag_check");
  }
  if (
    facts.symptoms.length >= 2 ||
    priorAsked.includes("associated_symptoms")
  ) {
    answered.add("associated_symptoms");
  }
  if (facts.ageGroup !== "unknown") {
    answered.add("age_context");
  }

  return Array.from(answered);
}

function classifyIntent(
  facts: ExtractedFacts,
  safety: ConversationSafetyAnalysis,
  priorState?: ConversationState
): ConsultationIntent {
  if (safety.isSelfHarm || safety.urgency === "emergency") {
    return "emergency_or_crisis";
  }
  if (facts.costQueryRequested && (facts.symptoms.length > 0 || safety.matchedKeywords.length > 0)) {
    return "cost_navigation";
  }
  if (facts.symptoms.length === 0 && safety.matchedKeywords.length === 0) {
    return "ambiguous_navigation";
  }
  if (facts.hospitalQueryRequested && facts.symptoms.length > 0 && priorState) {
    return "hospital_lookup";
  }
  if (priorState && priorState.stage === "intake_clarify") {
    return "followup_clarification";
  }
  return "symptom_triage";
}

function buildReportedSummary(
  facts: ExtractedFacts,
  safety: ConversationSafetyAnalysis,
  lang: AssistantLang
): string[] {
  const items: string[] = [];

  if (facts.symptoms.length > 0) {
    const names = facts.symptoms.map(
      (s) => SYMPTOM_LABELS[s]?.[lang] ?? s.replace(/_/g, " ")
    );
    items.push(
      lang === "hi"
        ? `मुख्य लक्षण: ${names.join(", ")}`
        : lang === "hinglish"
        ? `Bataye gaye lakshan: ${names.join(", ")}`
        : `Reported symptoms: ${names.join(", ")}`
    );
  } else if (safety.matchedKeywords.length > 0) {
    items.push(
      lang === "hi"
        ? `बताया गया विषय: ${safety.matchedKeywords.slice(0, 3).join(", ")}`
        : lang === "hinglish"
        ? `Bataya gaya vishay: ${safety.matchedKeywords.slice(0, 3).join(", ")}`
        : `Reported focus: ${safety.matchedKeywords.slice(0, 3).join(", ")}`
    );
  }

  if (facts.bodyLocations.length > 0) {
    const locs = facts.bodyLocations.map(
      (l) => LOCATION_LABELS[l]?.[lang] ?? l.replace(/_/g, " ")
    );
    items.push(
      lang === "hi"
        ? `प्रभावित स्थान: ${locs.join(", ")}`
        : lang === "hinglish"
        ? `Jagah: ${locs.join(", ")}`
        : `Location: ${locs.join(", ")}`
    );
  }

  if (facts.duration) {
    items.push(
      lang === "hi"
        ? `अवधि: ${facts.duration}`
        : lang === "hinglish"
        ? `Kab se hai: ${facts.duration}`
        : `Duration: ${facts.duration}`
    );
  }

  if (facts.severity !== "unknown") {
    const sevText =
      lang === "hi"
        ? facts.severity === "severe"
          ? "तेज / गंभीर"
          : facts.severity === "moderate"
          ? "मध्यम"
          : "हल्का"
        : lang === "hinglish"
        ? facts.severity === "severe"
          ? "tez / zyada"
          : facts.severity === "moderate"
          ? "medium / beech ka"
          : "halka / thoda"
        : facts.severity;
    items.push(
      lang === "hi"
        ? `तीव्रता: ${sevText}`
        : lang === "hinglish"
        ? `Tevrata (severity): ${sevText}`
        : `Severity: ${sevText}`
    );
  }

  if (facts.qualifiers.length > 0) {
    items.push(
      lang === "hi"
        ? `अन्य विवरण: ${facts.qualifiers.join(", ")}`
        : lang === "hinglish"
        ? `Vishesh baat: ${facts.qualifiers.join(", ")}`
        : `Context: ${facts.qualifiers.join(", ")}`
    );
  }

  if (facts.negatedRedFlags.length > 0) {
    const denied = facts.negatedRedFlags.map(
      (s) => SYMPTOM_LABELS[s]?.[lang] ?? s.replace(/_/g, " ")
    );
    items.push(
      lang === "hi"
        ? `नहीं होने वाले लक्षण: ${denied.join(", ")}`
        : lang === "hinglish"
        ? `Ye lakshan nahi hain: ${denied.join(", ")}`
        : `Denied symptoms: ${denied.join(", ")}`
    );
  }

  return items;
}

function buildUnknownsAndAssumptions(
  facts: ExtractedFacts,
  safety: ConversationSafetyAnalysis,
  lang: AssistantLang
): string[] {
  const notes: string[] = [];

  if (!facts.duration && !facts.costQueryRequested && facts.symptoms.length > 0) {
    notes.push(
      lang === "hi"
        ? "लक्षण कितने समय से हैं, यह अभी स्पष्ट नहीं है।"
        : lang === "hinglish"
        ? "Lakshan kab se hain (duration), yeh abhi pata nahi chala hai."
        : "Symptom duration has not been shared yet."
    );
  }

  if (facts.severity === "unknown" && facts.symptoms.length > 0 && !facts.costQueryRequested) {
    notes.push(
      lang === "hi"
        ? "दर्द या तकलीफ की तीव्रता (हल्की/तेज) अभी अज्ञात है।"
        : lang === "hinglish"
        ? "Takleef kitni tez hai (halki ya bahut zyada), yeh abhi clear nahi hai."
        : "Exact symptom severity (mild vs severe) is not yet known."
    );
  }

  if (facts.ageGroup === "unknown" && facts.symptoms.length > 0) {
    notes.push(
      lang === "hi"
        ? "उम्र व पुरानी बीमारियों की जानकारी न होने से सलाह वयस्क मानक मानकर दी गई है।"
        : lang === "hinglish"
        ? "Umar aur purani bimari ki jankari na hone se yeh salah general OPD guidance maan kar di gayi hai."
        : "Patient age and medical history are unknown; guidance assumes general clinical evaluation."
    );
  }

  if (safety.currentNormalized.ambiguities.includes("ambiguous_time_kal")) {
    notes.push(
      lang === "hi"
        ? "'कल' शब्द से पिछला दिन या आने वाला दिन स्पष्ट नहीं है।"
        : lang === "hinglish"
        ? "'Kal' se beeta hua kal (yesterday) matlab hai ya aane wala kal, yeh confirm karna accha rahega."
        : "Timing nuance ('kal') was ambiguous and may need confirmation."
    );
  }

  notes.push(
    lang === "hi"
      ? "यह बिना शारीरिक जांच के प्रारंभिक नेविगेशन मार्गदर्शन है, निदान नहीं।"
      : lang === "hinglish"
      ? "Yeh bina physical check-up ke sirf navigation guidance hai, medical diagnosis nahi."
      : "No physical exam or lab test is available here; guidance is navigational only."
  );

  return notes;
}

/**
 * Pure multi-turn Conversation Manager.
 * Merges incoming turn context with prior state, tracks asked/answered topics to
 * prevent repetition, picks at most one targeted follow-up question when truly needed,
 * and transitions directly to guidance or emergency bypass when appropriate.
 */
export function planConversationTurn(
  safety: ConversationSafetyAnalysis,
  priorState?: ConversationState
): ConversationPlan {
  const lang = safety.effectiveReplyLang;
  const facts = safety.cumulativeFacts;
  const priorAsked = priorState?.askedTopics ?? [];
  const answeredTopics = deriveAnsweredTopics(facts, safety, priorAsked);
  const turnCount = (priorState?.turnCount ?? 0) + 1;
  const intent = classifyIntent(facts, safety, priorState);
  const meta = getSpecialtyMeta(safety.primarySpecialty);
  const relatedCondition = safety.isSelfHarm
    ? undefined
    : findRelatedConditionForContext(
        safety.currentNormalized,
        facts,
        safety.primarySpecialty
      );

  const reportedSummary = buildReportedSummary(facts, safety, lang);
  const unknownsAndAssumptions = buildUnknownsAndAssumptions(facts, safety, lang);
  const specialtyReasoning = meta.whySuggested[lang];

  // 1. Immediate self-harm bypass (never ask intake questions)
  if (safety.isSelfHarm) {
    return {
      updatedState: {
        sessionId: priorState?.sessionId ?? createSessionId(),
        preferredReplyLang: lang,
        intent: "emergency_or_crisis",
        stage: "self_harm",
        facts,
        askedTopics: priorAsked,
        answeredTopics,
        turnCount,
        lastSuggestedSpecialty: safety.primarySpecialty,
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: unknownsAndAssumptions,
      },
      assistantAction: "self_harm_bypass",
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
    };
  }

  // 2. Immediate emergency bypass (never delay with follow-up questions)
  if (safety.urgency === "emergency") {
    return {
      updatedState: {
        sessionId: priorState?.sessionId ?? createSessionId(),
        preferredReplyLang: lang,
        intent: "emergency_or_crisis",
        stage: "emergency",
        facts,
        askedTopics: priorAsked,
        answeredTopics,
        turnCount,
        lastSuggestedSpecialty: safety.primarySpecialty,
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: unknownsAndAssumptions,
        },
      assistantAction: "emergency_bypass",
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      relatedCondition,
    };
  }

  // 3. Ambiguity or missing chief complaint ("Mujhe kis doctor ko dikhana chahiye?")
  const alreadyCovered = new Set<ClarificationTopic>([
    ...priorAsked,
    ...answeredTopics,
  ]);

  if (
    !answeredTopics.includes("chief_complaint") &&
    !alreadyCovered.has("chief_complaint")
  ) {
    const nextTopic: ClarificationTopic = "chief_complaint";
    const stage: ConsultationStage = "intake_clarify";
    return {
      updatedState: {
        sessionId: priorState?.sessionId ?? createSessionId(),
        preferredReplyLang: lang,
        intent,
        stage,
        facts,
        askedTopics: [...priorAsked, nextTopic],
        answeredTopics,
        turnCount,
        lastSuggestedSpecialty: safety.primarySpecialty,
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: unknownsAndAssumptions,
      },
      assistantAction: "clarify_ambiguity",
      nextQuestionTopic: nextTopic,
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      relatedCondition,
    };
  }

  // 4. Cost lookup with known treatment/condition -> go straight to guidance (do not force intake)
  const hasExplicitTreatmentCostRequest =
    facts.costQueryRequested && Boolean(safety.suggestedTreatmentId);

  // Determine how much distinct clinical context is already captured
  // (avoid double-counting lateral qualifiers like "right side" that also refined bodyLocations)
  const nonLateralQualifiers = facts.qualifiers.filter(
    (q) => q !== "right side" && q !== "left side"
  );
  const detailScore =
    (facts.symptoms.length >= 2 ? 2 : facts.symptoms.length) +
    (facts.duration ? 1 : 0) +
    (facts.severity !== "unknown" ? 1 : 0) +
    (facts.bodyLocations.length > 0 ? 1 : 0) +
    (nonLateralQualifiers.length > 0 ? 1 : 0) +
    (facts.ageGroup !== "unknown" ? 1 : 0);

  // High-value missing clarifying topic (filtered strictly so no topic is repeated)
  const candidateTopic = meta.requiredTopics.find(
    (topic) => !alreadyCovered.has(topic)
  );

  // Focused conditions benefit from 1 clarifying turn when duration or red flags are still missing
  const needsUrgentClarificationFirst =
    (facts.symptoms.includes("high_bp") ||
      facts.symptoms.includes("chest_pain") ||
      (facts.symptoms.includes("abdominal_pain") && !facts.duration) ||
      facts.symptoms.includes("headache")) &&
    candidateTopic !== undefined &&
    detailScore < 4 &&
    turnCount < 3;

  const shouldAskFollowUp =
    !hasExplicitTreatmentCostRequest &&
    turnCount < 3 &&
    candidateTopic !== undefined &&
    (needsUrgentClarificationFirst || detailScore < 3);

  if (shouldAskFollowUp && candidateTopic) {
    return {
      updatedState: {
        sessionId: priorState?.sessionId ?? createSessionId(),
        preferredReplyLang: lang,
        intent,
        stage: "intake_clarify",
        facts,
        askedTopics: [...priorAsked, candidateTopic],
        answeredTopics,
        turnCount,
        lastSuggestedSpecialty: safety.primarySpecialty,
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: unknownsAndAssumptions,
      },
      assistantAction: "ask_followup",
      nextQuestionTopic: candidateTopic,
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      relatedCondition,
    };
  }

  // 5. Sufficient information gathered -> deliver complete navigation guidance
  return {
    updatedState: {
      sessionId: priorState?.sessionId ?? createSessionId(),
      preferredReplyLang: lang,
      intent,
      stage: "guidance_ready",
      facts,
      askedTopics: priorAsked,
      answeredTopics,
      turnCount,
      lastSuggestedSpecialty: safety.primarySpecialty,
      summaryReportedFacts: reportedSummary,
      summaryUnknownsAndAssumptions: unknownsAndAssumptions,
    },
    assistantAction: "give_guidance",
    reportedSummary,
    unknownsAndAssumptions,
    specialtyReasoning,
    relatedCondition,
  };
}
