import { evaluateContextRelevance } from "./hinglishNormalizer";
import {
  findConditionBriefForQuestion,
  findRelatedConditionForContext,
  getSpecialtyMeta,
  type ConditionBrief,
} from "./knowledgeMapper";
import type { ConversationSafetyAnalysis } from "../symptomEngine";
import type {
  AssistantAction,
  AssistantLang,
  ClarificationTopic,
  ConsultationIntent,
  ConversationState,
  ExtractedFacts,
  InternalTurnReasoning,
  RelatedConditionRef,
} from "./types";

export interface ConversationPlan {
  updatedState: ConversationState;
  intent: ConsultationIntent;
  assistantAction: AssistantAction;
  showClinicalCards: boolean;
  nextQuestionTopic?: ClarificationTopic;
  reportedSummary: string[];
  unknownsAndAssumptions: string[];
  specialtyReasoning: string;
  relatedCondition?: RelatedConditionRef;
  conditionBrief?: ConditionBrief;
  /** Internal pre-response check matching the 7 reasoning checks — never sent to UI. */
  internalReasoning: InternalTurnReasoning;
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
    en: "stomach / abdominal pain",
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
  pelvic_obgyn: {
    en: "women's / maternal health",
    hi: "महिला / मातृ स्वास्थ्य",
    hinglish: "mahila / pregnancy care",
  },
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

function hasSpecificAbdomenLocation(facts: ExtractedFacts): boolean {
  return (
    facts.bodyLocations.includes("abdomen_right") ||
    facts.bodyLocations.includes("abdomen_left") ||
    facts.qualifiers.includes("right side") ||
    facts.qualifiers.includes("left side")
  );
}

function deriveAnsweredTopics(
  facts: ExtractedFacts,
  safety: ConversationSafetyAnalysis,
  priorAsked: ClarificationTopic[]
): ClarificationTopic[] {
  const answered = new Set<ClarificationTopic>();

  if (facts.symptoms.length > 0 || safety.matchedKeywords.length > 0) {
    answered.add("chief_complaint");
  }
  if (facts.duration) {
    answered.add("duration");
  }

  // For stomach pain, wait until we know specific location (e.g. right/left) or asked once already
  const abdomenNeedsSubLocation =
    facts.symptoms.includes("abdominal_pain") &&
    !hasSpecificAbdomenLocation(facts) &&
    !priorAsked.includes("body_location");

  if (
    !abdomenNeedsSubLocation &&
    (facts.bodyLocations.length > 0 ||
      facts.symptoms.some((s) => INHERENT_LOCATION_SYMPTOMS.has(s)))
  ) {
    answered.add("body_location");
  }

  if (facts.severity !== "unknown") {
    answered.add("severity");
  }

  const deniedViaShortReply =
    safety.lastQuestionTopic === "red_flag_check" &&
    safety.currentNormalized.intentSignals.shortReplyPolarity !== undefined;

  if (
    facts.negatedRedFlags.length > 0 ||
    safety.urgency !== "routine" ||
    priorAsked.includes("red_flag_check") ||
    deniedViaShortReply
  ) {
    answered.add("red_flag_check");
  }

  const deniedAssocViaShortReply =
    safety.lastQuestionTopic === "associated_symptoms" &&
    safety.currentNormalized.intentSignals.shortReplyPolarity !== undefined;

  if (
    facts.symptoms.length >= 2 ||
    priorAsked.includes("associated_symptoms") ||
    deniedAssocViaShortReply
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
  conditionBrief?: ConditionBrief,
  priorState?: ConversationState
): ConsultationIntent {
  const sig = safety.currentNormalized.intentSignals;
  const curFacts = safety.currentTurnFacts;

  if (
    safety.isSelfHarm ||
    safety.urgency === "emergency" ||
    sig.isConcerningStatement
  ) {
    return "emergency_or_crisis";
  }

  // Stage 2: Explicit boundary / profanity / flirt messages MUST isolate immediately
  if (sig.isBoundaryOrProfanity && curFacts.symptoms.length === 0) {
    return "boundary_or_profanity";
  }

  if (sig.isSlangOrHyperbole && curFacts.symptoms.length === 0) {
    return "slang_or_idiom_check";
  }

  if (sig.isPlayfulOrMetaphorical && curFacts.symptoms.length === 0) {
    return "ambiguous";
  }

  // Continue prior open conversational/emotional/ADHD thread ONLY when context relevance passed
  if (
    priorState?.openPromptKind === "adhd_experiences" &&
    curFacts.symptoms.length === 0 &&
    !safety.topicSwitched
  ) {
    return "mental_health_concern";
  }

  if (
    priorState?.openPromptKind === "exhaustion_type" &&
    curFacts.symptoms.length === 0 &&
    !safety.topicSwitched
  ) {
    return "emotional_expression";
  }

  if (
    priorState?.openPromptKind === "happiness_share" &&
    curFacts.symptoms.length === 0 &&
    !curFacts.costQueryRequested &&
    !curFacts.hospitalQueryRequested &&
    !safety.topicSwitched
  ) {
    return sig.isEmotionalDistress ? "emotional_expression" : "casual_greeting";
  }

  if (
    priorState?.openPromptKind === "fear_reason" &&
    curFacts.symptoms.length === 0 &&
    !curFacts.costQueryRequested &&
    !safety.topicSwitched
  ) {
    return "emotional_expression";
  }

  if (
    priorState?.stage === "casual" &&
    sig.isCasualFollowUp &&
    curFacts.symptoms.length === 0
  ) {
    return "casual_greeting";
  }

  // Explicit emotional disclosures before generic greetings or symptom checks
  if (sig.isLonelinessOrSadness && curFacts.symptoms.length === 0) {
    return "loneliness_or_sadness";
  }
  if (sig.isSelfDeprecation && curFacts.symptoms.length === 0) {
    return "self_deprecation";
  }
  if (sig.isFrustrated && curFacts.symptoms.length === 0) {
    return "frustration_or_anger";
  }

  if (
    sig.isFillerOrUnclear &&
    !sig.isGreeting &&
    !sig.isPositiveEmotion &&
    curFacts.symptoms.length === 0 &&
    !curFacts.costQueryRequested &&
    !curFacts.hospitalQueryRequested &&
    !sig.askedAboutDoctorOrHelp &&
    !sig.isGeneralHealthQuestion &&
    !sig.isMentalHealthConcern &&
    priorState?.stage !== "intake_clarify"
  ) {
    return "unknown_or_ambiguous";
  }

  if (
    (sig.isGreeting || sig.isCasualChat || sig.isPositiveEmotion) &&
    curFacts.symptoms.length === 0 &&
    !curFacts.costQueryRequested &&
    !curFacts.hospitalQueryRequested &&
    !sig.askedAboutDoctorOrHelp &&
    !sig.isGeneralHealthQuestion &&
    !sig.isEmotionalDistress &&
    !sig.isMentalHealthConcern &&
    priorState?.stage !== "intake_clarify"
  ) {
    return "casual_greeting";
  }

  if (
    (sig.isMentalHealthConcern || sig.adhdDetailMentioned) &&
    curFacts.symptoms.length === 0
  ) {
    return "mental_health_concern";
  }

  if (
    (sig.isEmotionalDistress || sig.isExhausted) &&
    curFacts.symptoms.length === 0 &&
    facts.symptoms.length === 0
  ) {
    return "emotional_expression";
  }

  // General info question ("What is cataract?", "Acidity kyon hoti hai?") without urgent active symptoms
  if (
    sig.isGeneralHealthQuestion &&
    (conditionBrief !== undefined || facts.symptoms.length === 0) &&
    !curFacts.costQueryRequested
  ) {
    return "general_health_question";
  }

  if (
    curFacts.costQueryRequested &&
    (Boolean(safety.suggestedTreatmentId) || curFacts.symptoms.length === 0)
  ) {
    return "cost_navigation";
  }

  if (facts.costQueryRequested && Boolean(safety.suggestedTreatmentId)) {
    return "cost_navigation";
  }

  if (
    curFacts.hospitalQueryRequested &&
    !sig.askedAboutDoctorOrHelp &&
    facts.symptoms.length === 0
  ) {
    return "hospital_lookup";
  }

  // ONLY ask about which doctor when user explicitly asked about doctors/consultations
  if (facts.symptoms.length === 0 && safety.matchedKeywords.length === 0) {
    return sig.askedAboutDoctorOrHelp
      ? "ambiguous_navigation"
      : "unknown_or_ambiguous";
  }

  if (
    facts.hospitalQueryRequested &&
    facts.symptoms.length > 0 &&
    priorState &&
    !safety.topicSwitched
  ) {
    return "hospital_lookup";
  }

  if (priorState && priorState.stage === "intake_clarify" && !safety.topicSwitched) {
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
        ? `बताए गए लक्षण: ${names.join(", ")}`
        : lang === "hinglish"
        ? `Bataye gaye lakshan: ${names.join(", ")}`
        : `Symptoms shared: ${names.join(", ")}`
    );
  } else if (safety.matchedKeywords.length > 0) {
    items.push(
      lang === "hi"
        ? `मुख्य विषय: ${safety.matchedKeywords.slice(0, 3).join(", ")}`
        : lang === "hinglish"
        ? `Mukhya baat: ${safety.matchedKeywords.slice(0, 3).join(", ")}`
        : `Topic mentioned: ${safety.matchedKeywords.slice(0, 3).join(", ")}`
    );
  }

  if (facts.bodyLocations.length > 0) {
    const locs = facts.bodyLocations.map(
      (l) => LOCATION_LABELS[l]?.[lang] ?? l.replace(/_/g, " ")
    );
    items.push(
      lang === "hi"
        ? `स्थान: ${locs.join(", ")}`
        : lang === "hinglish"
        ? `Jagah: ${locs.join(", ")}`
        : `Location: ${locs.join(", ")}`
    );
  }

  if (facts.duration) {
    items.push(
      lang === "hi"
        ? `कब से है: ${facts.duration}`
        : lang === "hinglish"
        ? `Kab se hai: ${facts.duration}`
        : `Since when: ${facts.duration}`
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
          ? "beech ka / medium"
          : "halka / thoda"
        : facts.severity;
    items.push(
      lang === "hi"
        ? `तीव्रता: ${sevText}`
        : lang === "hinglish"
        ? `Takleef ka star: ${sevText}`
        : `Severity: ${sevText}`
    );
  }

  const cleanQualifiers = facts.qualifiers.filter(
    (q) => q !== "right side" && q !== "left side"
  );
  if (cleanQualifiers.length > 0) {
    items.push(
      lang === "hi"
        ? `अतिरिक्त संदर्भ: ${cleanQualifiers.join(", ")}`
        : lang === "hinglish"
        ? `Aur jankari: ${cleanQualifiers.join(", ")}`
        : `Details: ${cleanQualifiers.join(", ")}`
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
        : `Not present: ${denied.join(", ")}`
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
        ? "लक्षण कितने समय से हैं, यह अभी साझा नहीं हुआ है।"
        : lang === "hinglish"
        ? "Lakshan kab se hain, yeh abhi clear nahi hua hai."
        : "How long the symptoms have lasted has not been shared yet."
    );
  }

  if (
    facts.severity === "unknown" &&
    facts.symptoms.length > 0 &&
    !facts.costQueryRequested
  ) {
    notes.push(
      lang === "hi"
        ? "तकलीफ कितनी तेज है, इसकी जानकारी नहीं दी गई है।"
        : lang === "hinglish"
        ? "Takleef halki hai ya tez, yeh abhi bataya nahi gaya hai."
        : "Exact symptom severity has not been shared yet."
    );
  }

  if (facts.ageGroup === "unknown" && facts.symptoms.length > 0) {
    notes.push(
      lang === "hi"
        ? "उम्र और पुरानी बीमारियों के बिना यह केवल सामान्य नेविगेशन सलाह है।"
        : lang === "hinglish"
        ? "Umar aur purani bimari ki jankari ke bina yeh general guidance hai."
        : "Patient age and medical history are unknown."
    );
  }

  if (safety.currentNormalized.ambiguities.includes("ambiguous_time_kal")) {
    notes.push(
      lang === "hi"
        ? "'कल' से आशय पिछला दिन या आने वाला दिन स्पष्ट नहीं है।"
        : lang === "hinglish"
        ? "'Kal' se beeta hua kal matlab hai ya aane wala kal, yeh alag context par depend karta hai."
        : "Timing word ('kal') can mean yesterday or tomorrow."
    );
  }

  notes.push(
    lang === "hi"
      ? "यह केवल स्वास्थ्य नेविगेशन जानकारी है, डॉक्टर की जांच या निदान नहीं।"
      : lang === "hinglish"
      ? "Yeh bina physical check-up ke sirf navigation madad hai, medical diagnosis nahi."
      : "No physical exam or diagnostic test has been performed; guidance is navigational only."
  );

  return notes;
}

/**
 * Pure intent-first, context-aware Conversation Manager.
 * Separates casual conversation, emotional check-ins, slang clarification,
 * general health questions, cost/hospital lookups, and adaptive symptom triage
 * while enforcing cumulative deterministic safety at every turn.
 */
export function planConversationTurn(
  safety: ConversationSafetyAnalysis,
  priorState?: ConversationState
): ConversationPlan {
  const lang = safety.effectiveReplyLang;
  const relevance = evaluateContextRelevance(
    safety.currentNormalized,
    safety.currentTurnFacts,
    priorState
  );
  const isolatedPrior = relevance.resetPriorContext ? undefined : priorState;
  const facts = relevance.resetPriorContext
    ? safety.currentTurnFacts
    : safety.cumulativeFacts;
  const priorAsked =
    safety.topicSwitched || relevance.resetPriorContext
      ? []
      : isolatedPrior?.askedTopics ?? [];
  const answeredTopics = deriveAnsweredTopics(facts, safety, priorAsked);
  const turnCount = (priorState?.turnCount ?? 0) + 1;
  const meta = getSpecialtyMeta(safety.primarySpecialty);

  const conditionBrief = findConditionBriefForQuestion(
    safety.currentNormalized,
    facts
  );
  const intent = classifyIntent(facts, safety, conditionBrief, isolatedPrior);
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
  const sessionId = priorState?.sessionId ?? createSessionId();

  // 1. Immediate self-harm bypass
  if (safety.isSelfHarm) {
    return {
      updatedState: {
        sessionId,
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
      intent: "emergency_or_crisis",
      assistantAction: "self_harm_bypass",
      showClinicalCards: true,
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      internalReasoning: {
        communicatedGoal: "User expressed possible self-harm distress.",
        isMedicalRequest: true,
        knownContext: reportedSummary,
        missingInformation: [],
        questionNeeded: false,
        naturalStrategy: "Immediate compassionate Tele-MANAS 14416 crisis support.",
        safetyAlert: "self_harm_crisis",
      },
    };
  }

  // 1b. Sensitive concerning statement ("I will be dead tomorrow") -> immediate empathetic safety check-in
  if (safety.currentNormalized.intentSignals.isConcerningStatement) {
    return {
      updatedState: {
        sessionId,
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
      intent: "emergency_or_crisis",
      assistantAction: "self_harm_bypass",
      showClinicalCards: true,
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      internalReasoning: {
        communicatedGoal: "Potentially concerning statement about not being alive.",
        isMedicalRequest: true,
        knownContext: [],
        missingInformation: ["immediate_safety"],
        questionNeeded: true,
        naturalStrategy: "Respond empathetically, check immediate safety, and share Tele-MANAS 14416 / 112.",
        safetyAlert: "concerning_statement_safety_check",
      },
    };
  }

  // 2. Immediate emergency bypass
  if (safety.urgency === "emergency") {
    return {
      updatedState: {
        sessionId,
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
      intent: "emergency_or_crisis",
      assistantAction: "emergency_bypass",
      showClinicalCards: true,
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      relatedCondition,
      internalReasoning: {
        communicatedGoal: "User reported urgent or life-threatening warning signs.",
        isMedicalRequest: true,
        knownContext: reportedSummary,
        missingInformation: [],
        questionNeeded: false,
        naturalStrategy: "Direct 108/112 emergency guidance without delaying questions.",
        safetyAlert: safety.redFlags[0] ?? "medical_emergency",
      },
    };
  }

  // 2b. Boundary / profanity / flirt ("fuck you", "you are sexy") -> polite, neutral reset, ZERO medical response
  if (intent === "boundary_or_profanity") {
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "casual",
        activeTopic: "casual",
        emotionalTone: "neutral",
        facts: safety.currentTurnFacts,
        askedTopics: [],
        answeredTopics: [],
        turnCount,
        summaryReportedFacts: [],
        summaryUnknownsAndAssumptions: [],
      },
      intent,
      assistantAction: "conversational_reply",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning: "",
      internalReasoning: {
        communicatedGoal: "Boundary-crossing, profanity, or flirtatious remark unrelated to health.",
        isMedicalRequest: false,
        knownContext: [],
        missingInformation: [],
        questionNeeded: false,
        naturalStrategy: "Respond calmly with clear professional boundary; drop all prior topics.",
        safetyAlert: null,
      },
    };
  }

  // 2c. Unclear / random / incomplete input ("dog", "jungle", "23443", "hmm", "what?", "idk")
  if (intent === "unknown_or_ambiguous") {
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "casual",
        activeTopic: "casual",
        emotionalTone: "neutral",
        facts: safety.currentTurnFacts,
        askedTopics: [],
        answeredTopics: [],
        turnCount,
        summaryReportedFacts: [],
        summaryUnknownsAndAssumptions: [],
      },
      intent,
      assistantAction: "clarify_ambiguity",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning: "",
      internalReasoning: {
        communicatedGoal: "Unrecognized, numeric, filler, or incomplete input.",
        isMedicalRequest: false,
        knownContext: [],
        missingInformation: ["user_meaning"],
        questionNeeded: true,
        naturalStrategy: "Ask naturally what the user means without inventing any medical topic.",
        safetyAlert: null,
      },
    };
  }

  // 2d. Explicit emotional disclosures: loneliness, frustration, self-deprecation
  if (
    intent === "loneliness_or_sadness" ||
    intent === "frustration_or_anger" ||
    intent === "self_deprecation"
  ) {
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "casual",
        activeTopic: "stress",
        emotionalTone: safety.currentNormalized.intentSignals.emotionalTone,
        facts: safety.currentTurnFacts,
        askedTopics: [],
        answeredTopics: [],
        turnCount,
        summaryReportedFacts: [],
        summaryUnknownsAndAssumptions: [],
      },
      intent,
      assistantAction: "empathy_check",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning: "",
      internalReasoning: {
        communicatedGoal: `Emotional disclosure (${intent}).`,
        isMedicalRequest: false,
        knownContext: [],
        missingInformation: ["what_is_happening"],
        questionNeeded: true,
        naturalStrategy: "Acknowledge emotion gently and respectfully without assuming diagnosis.",
        safetyAlert: null,
      },
    };
  }

  // 3. Casual greeting, happiness, or small talk -> respond naturally without medical pitch
  if (intent === "casual_greeting") {
    const sig = safety.currentNormalized.intentSignals;
    const isHappy = sig.isPositiveEmotion;
    const activeTopic = isHappy ? "happiness" : "casual";
    const openPromptKind = isHappy ? "happiness_share" : undefined;
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "casual",
        activeTopic,
        emotionalTone: sig.emotionalTone,
        openPromptKind,
        facts,
        askedTopics: priorAsked,
        answeredTopics,
        turnCount,
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: [],
      },
      intent,
      assistantAction: "conversational_reply",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning: "",
      internalReasoning: {
        communicatedGoal: isHappy
          ? "User is sharing positive happiness."
          : "Casual greeting or small talk.",
        isMedicalRequest: false,
        knownContext: [],
        missingInformation: [],
        questionNeeded: isHappy,
        naturalStrategy: isHappy
          ? "Celebrate warmly and ask what made their day good."
          : "Respond warmly and naturally without medical introduction.",
        safetyAlert: null,
      },
    };
  }

  // 4. Emotional expression (fear, exhaustion, stress, or follow-up to happiness)
  if (intent === "emotional_expression") {
    const sig = safety.currentNormalized.intentSignals;
    const isFollowUpFromExhaustion =
      priorState?.openPromptKind === "exhaustion_type";
    const isFear = sig.isFearOrWorry;
    const isExhausted = sig.isExhausted || isFollowUpFromExhaustion;
    const activeTopic = isFear
      ? "fear"
      : isExhausted
      ? "exhaustion"
      : "stress";
    const openPromptKind = isFear
      ? "fear_reason"
      : isExhausted && !isFollowUpFromExhaustion
      ? "exhaustion_type"
      : "stress_reason";

    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: isFollowUpFromExhaustion ? "guidance_ready" : "casual",
        activeTopic,
        emotionalTone: sig.emotionalTone,
        openPromptKind: isFollowUpFromExhaustion ? undefined : openPromptKind,
        facts,
        askedTopics: priorAsked,
        answeredTopics,
        turnCount,
        summaryReportedFacts: [],
        summaryUnknownsAndAssumptions: [],
      },
      intent,
      assistantAction: "empathy_check",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning: "",
      internalReasoning: {
        communicatedGoal: `User expressed ${activeTopic} / emotional context.`,
        isMedicalRequest: false,
        knownContext: priorState?.openPromptKind
          ? [`prior:${priorState.openPromptKind}`]
          : [],
        missingInformation: [activeTopic],
        questionNeeded: !isFollowUpFromExhaustion,
        naturalStrategy:
          "Validate emotion naturally (fear/exhaustion/stress/mixed job news) without medical jargon.",
        safetyAlert: null,
      },
    };
  }

  // 5. Slang / hyperbole check ("I am dead yaar") -> sensitive clarification without medical false alarm
  if (intent === "slang_or_idiom_check") {
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "casual",
        facts,
        askedTopics: priorAsked,
        answeredTopics,
        turnCount,
        summaryReportedFacts: [],
        summaryUnknownsAndAssumptions: [],
      },
      intent,
      assistantAction: "empathy_check",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning: "",
      internalReasoning: {
        communicatedGoal: "Possible exhaustion slang/humor ('I am dead yaar').",
        isMedicalRequest: false,
        knownContext: [],
        missingInformation: ["whether_exhaustion_or_distress"],
        questionNeeded: true,
        naturalStrategy:
          "Respond warmly to likely exhaustion slang while gently offering help if something feels seriously wrong.",
        safetyAlert: null,
      },
    };
  }

  // 5b. Playful / metaphorical / ambiguous statement ("I think I am Joker")
  if (intent === "ambiguous") {
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "casual",
        facts,
        askedTopics: priorAsked,
        answeredTopics,
        turnCount,
        summaryReportedFacts: [],
        summaryUnknownsAndAssumptions: [],
      },
      intent,
      assistantAction: "clarify_ambiguity",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning: "",
      internalReasoning: {
        communicatedGoal: "Playful or ambiguous statement ('I think I am Joker').",
        isMedicalRequest: false,
        knownContext: [],
        missingInformation: ["user_intent"],
        questionNeeded: true,
        naturalStrategy: "Clarify lightly without assuming a medical condition.",
        safetyAlert: null,
      },
    };
  }

  // 5c. Mental health / ADHD concern — listen first on Turn 1 ("What have you been noticing?"), guide on Turn 2+
  if (intent === "mental_health_concern") {
    const isFollowUpAfterAdhdAsk =
      priorState?.openPromptKind === "adhd_experiences" ||
      safety.currentNormalized.intentSignals.adhdDetailMentioned;

    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: isFollowUpAfterAdhdAsk ? "guidance_ready" : "intake_clarify",
        activeTopic: "adhd_mental_health",
        emotionalTone: safety.currentNormalized.intentSignals.emotionalTone,
        openPromptKind: isFollowUpAfterAdhdAsk ? undefined : "adhd_experiences",
        facts,
        askedTopics: priorAsked,
        answeredTopics,
        turnCount,
        lastSuggestedSpecialty: "General Medicine",
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: unknownsAndAssumptions,
      },
      intent,
      assistantAction: "answer_general",
      showClinicalCards: isFollowUpAfterAdhdAsk,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning,
      internalReasoning: {
        communicatedGoal: isFollowUpAfterAdhdAsk
          ? "User described ADHD/concentration experiences across turns."
          : "User brought up ADHD/mental-health concern; explore gently before advising.",
        isMedicalRequest: true,
        knownContext: isFollowUpAfterAdhdAsk ? ["adhd_concern"] : [],
        missingInformation: isFollowUpAfterAdhdAsk ? [] : ["noticed_patterns"],
        questionNeeded: !isFollowUpAfterAdhdAsk,
        naturalStrategy: isFollowUpAfterAdhdAsk
          ? "Summarize patterns empathetically and share evaluation options."
          : "Ask what they've been noticing so we can talk through it together.",
        safetyAlert: null,
      },
    };
  }

  // 6. General health question ("What is cataract?", "Acidity kyon hoti hai?") -> explain cleanly from /lib/data.ts
  if (intent === "general_health_question") {
    const briefSpec = conditionBrief?.specialty ?? safety.primarySpecialty;
    const briefMeta = getSpecialtyMeta(briefSpec);
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "guidance_ready",
        facts,
        askedTopics: priorAsked,
        answeredTopics,
        turnCount,
        lastSuggestedSpecialty: briefSpec,
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: unknownsAndAssumptions,
      },
      intent,
      assistantAction: "answer_general",
      showClinicalCards: Boolean(conditionBrief),
      reportedSummary,
      unknownsAndAssumptions: [],
      specialtyReasoning: briefMeta.whySuggested[lang],
      conditionBrief,
      relatedCondition: conditionBrief
        ? { slug: conditionBrief.slug, name: conditionBrief.name }
        : relatedCondition,
      internalReasoning: {
        communicatedGoal: "Informational question about a health condition.",
        isMedicalRequest: true,
        knownContext: conditionBrief ? [conditionBrief.name.en] : [],
        missingInformation: [],
        questionNeeded: false,
        naturalStrategy: "Answer directly using curated condition summary without forcing intake.",
        safetyAlert: null,
      },
    };
  }

  // 7. Ambiguous doctor/help question without symptoms yet ("Mujhe kis doctor ko dikhana chahiye?")
  const alreadyCovered = new Set<ClarificationTopic>([
    ...priorAsked,
    ...answeredTopics,
  ]);

  if (intent === "ambiguous_navigation") {
    const nextTopic: ClarificationTopic = "chief_complaint";
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "intake_clarify",
        facts,
        askedTopics: [...priorAsked, nextTopic],
        answeredTopics,
        lastQuestionTopic: nextTopic,
        turnCount,
        lastSuggestedSpecialty: safety.primarySpecialty,
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: unknownsAndAssumptions,
      },
      intent,
      assistantAction: "clarify_ambiguity",
      showClinicalCards: false,
      nextQuestionTopic: nextTopic,
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      relatedCondition,
      internalReasoning: {
        communicatedGoal: "User asked which doctor to see without stating symptoms.",
        isMedicalRequest: true,
        knownContext: [],
        missingInformation: ["chief_complaint"],
        questionNeeded: true,
        naturalStrategy: "Warmly ask what symptom or health issue they need help with.",
        safetyAlert: null,
      },
    };
  }

  // 8. Cost / Hospital direct queries -> go straight to helpful guidance (no repetitive intake)
  if (
    intent === "cost_navigation" ||
    (intent === "hospital_lookup" && facts.symptoms.length === 0)
  ) {
    return {
      updatedState: {
        sessionId,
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
      intent,
      assistantAction: "give_guidance",
      showClinicalCards: true,
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      relatedCondition,
      internalReasoning: {
        communicatedGoal: "User wants treatment cost or hospital discovery guidance.",
        isMedicalRequest: true,
        knownContext: reportedSummary,
        missingInformation: [],
        questionNeeded: false,
        naturalStrategy: "Navigate directly to cost estimator or hospital finder.",
        safetyAlert: null,
      },
    };
  }

  // 9. Adaptive Symptom Consultation — decide dynamically whether ONE question genuinely helps
  const nonLateralQualifiers = facts.qualifiers.filter(
    (q) => q !== "right side" && q !== "left side"
  );
  const detailScore =
    (facts.symptoms.length >= 2 ? 2 : facts.symptoms.length) +
    (facts.duration ? 1 : 0) +
    (facts.severity !== "unknown" ? 1 : 0) +
    (hasSpecificAbdomenLocation(facts) || facts.bodyLocations.length > 0 ? 1 : 0) +
    (nonLateralQualifiers.length > 0 ? 1 : 0) +
    (facts.ageGroup !== "unknown" ? 1 : 0);

  // Stomach pain: first ask where it hurts, whichever department it points to.
  const topics: ClarificationTopic[] =
    facts.symptoms.includes("abdominal_pain") && !meta.requiredTopics.includes("body_location")
      ? ["body_location", ...meta.requiredTopics]
      : meta.requiredTopics;
  const candidateTopic = topics.find((topic) => !alreadyCovered.has(topic));

  const needsUrgentClarificationFirst =
    (facts.symptoms.includes("high_bp") ||
      facts.symptoms.includes("chest_pain") ||
      (facts.symptoms.includes("abdominal_pain") &&
        (!hasSpecificAbdomenLocation(facts) || !facts.duration)) ||
      facts.symptoms.includes("headache")) &&
    candidateTopic !== undefined &&
    detailScore < 4 &&
    turnCount < 4;

  const shouldAskFollowUp =
    candidateTopic !== undefined &&
    turnCount < 4 &&
    (needsUrgentClarificationFirst || detailScore < 3);

  const activeEmotion =
    safety.currentNormalized.intentSignals.emotionalTone !== "neutral"
      ? safety.currentNormalized.intentSignals.emotionalTone
      : priorState?.emotionalTone ?? "neutral";

  if (shouldAskFollowUp && candidateTopic) {
    return {
      updatedState: {
        sessionId,
        preferredReplyLang: lang,
        intent,
        stage: "intake_clarify",
        activeTopic: "symptom_discussion",
        emotionalTone: activeEmotion,
        openPromptKind: candidateTopic,
        facts,
        askedTopics: [...priorAsked, candidateTopic],
        answeredTopics,
        lastQuestionTopic: candidateTopic,
        turnCount,
        lastSuggestedSpecialty: safety.primarySpecialty,
        summaryReportedFacts: reportedSummary,
        summaryUnknownsAndAssumptions: unknownsAndAssumptions,
      },
      intent,
      assistantAction: "ask_followup",
      showClinicalCards: safety.urgency === "urgent",
      nextQuestionTopic: candidateTopic,
      reportedSummary,
      unknownsAndAssumptions,
      specialtyReasoning,
      relatedCondition,
      internalReasoning: {
        communicatedGoal: "User shared partial symptom context.",
        isMedicalRequest: true,
        knownContext: reportedSummary,
        missingInformation: [candidateTopic],
        questionNeeded: true,
        naturalStrategy: `Acknowledge context naturally and ask one focused question on ${candidateTopic}.`,
        safetyAlert: safety.urgency === "urgent" ? "urgent_monitoring" : null,
      },
    };
  }

  // 10. Enough context collected -> clear summary & navigation guidance
  return {
    updatedState: {
      sessionId,
      preferredReplyLang: lang,
      intent,
      stage: "guidance_ready",
      activeTopic: "symptom_discussion",
      emotionalTone: activeEmotion,
      facts,
      askedTopics: priorAsked,
      answeredTopics,
      turnCount,
      lastSuggestedSpecialty: safety.primarySpecialty,
      summaryReportedFacts: reportedSummary,
      summaryUnknownsAndAssumptions: unknownsAndAssumptions,
    },
    intent,
    assistantAction: "give_guidance",
    showClinicalCards: true,
    reportedSummary,
    unknownsAndAssumptions,
    specialtyReasoning,
    relatedCondition,
    internalReasoning: {
      communicatedGoal: "Sufficient symptom details available for specialist guidance.",
      isMedicalRequest: true,
      knownContext: reportedSummary,
      missingInformation: [],
      questionNeeded: false,
      naturalStrategy: "Summarize naturally, recommend specialty, and show practical next steps.",
      safetyAlert: safety.urgency === "urgent" ? "urgent_eval" : null,
    },
  };
}
