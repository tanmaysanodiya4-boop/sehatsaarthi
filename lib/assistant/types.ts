import type { Lang } from "../i18n";
import type { UrgencyLevel } from "../symptomEngine";

/**
 * Supported conversational reply scripts/languages for the upgraded assistant.
 * Note: "hinglish" is treated as a first-class conversational mode alongside "en" and "hi".
 */
export type AssistantLang = "en" | "hi" | "hinglish";

export type ConsultationIntent =
  | "greeting"
  | "casual_conversation"
  | "casual_greeting"
  | "emotional_expression"
  | "loneliness_or_sadness"
  | "frustration_or_anger"
  | "self_deprecation"
  | "boundary_or_profanity"
  | "unknown_or_ambiguous"
  | "slang_or_idiom_check"
  | "general_health_question"
  | "mental_health_concern"
  | "symptom_report"
  | "symptom_triage"
  | "followup_clarification"
  | "follow_up"
  | "cost_navigation"
  | "treatment_cost"
  | "hospital_lookup"
  | "hospital_discovery"
  | "doctor_discovery"
  | "appointment_request"
  | "condition_info"
  | "ambiguous"
  | "ambiguous_navigation"
  | "topic_change"
  | "emergency_concern"
  | "emergency_or_crisis";

export type AssistantAction =
  | "conversational_reply"
  | "empathy_check"
  | "answer_general"
  | "ask_followup"
  | "clarify_ambiguity"
  | "give_guidance"
  | "emergency_bypass"
  | "self_harm_bypass";

export type ConsultationStage =
  | "casual"
  | "intake_clarify"
  | "guidance_ready"
  | "emergency"
  | "self_harm";

export type EmotionalTone =
  | "neutral"
  | "happy"
  | "scared"
  | "stressed"
  | "exhausted"
  | "urgent_distress";

export type ActiveConversationTopic =
  | "casual"
  | "happiness"
  | "fear"
  | "exhaustion"
  | "stress"
  | "adhd_mental_health"
  | "general_info"
  | "doctor_hospital_search"
  | "cost_inquiry"
  | "symptom_discussion"
  | "safety_crisis";

export type OpenPromptKind =
  | "happiness_share"
  | "fear_reason"
  | "exhaustion_type"
  | "stress_reason"
  | "adhd_experiences"
  | "clarify_meaning"
  | ClarificationTopic;

export interface TurnIntentSignals {
  isGreeting: boolean;
  isCasualChat: boolean;
  isCasualFollowUp: boolean;
  isEmotionalDistress: boolean;
  isLonelinessOrSadness: boolean;
  isFrustrated: boolean;
  isSelfDeprecation: boolean;
  isBoundaryOrProfanity: boolean;
  isFillerOrUnclear: boolean;
  isFearOrWorry: boolean;
  isExhausted: boolean;
  isPositiveEmotion: boolean;
  isSlangOrHyperbole: boolean;
  isConcerningStatement: boolean;
  isMentalHealthConcern: boolean;
  adhdDetailMentioned: boolean;
  isPlayfulOrMetaphorical: boolean;
  isAppointmentRequest: boolean;
  isGeneralHealthQuestion: boolean;
  isTopicReset: boolean;
  isWorsening: boolean;
  isContinuingPrior: boolean;
  emotionalTone: EmotionalTone;
  replaceLateral?: "left" | "right";
  retractedSymptoms: string[];
  shortReplyPolarity?: "yes" | "no";
  askedAboutDoctorOrHelp: boolean;
}

export interface ContextRelevanceResult {
  relevantToPrior: boolean;
  resetPriorContext: boolean;
  reason: string;
}

/**
 * Internal pre-response check matching SehatSaarthi's 7 conversational reasoning dimensions.
 * Used internally by ConversationManager & Gemini context — never exposed verbatim to the user.
 */
export interface InternalTurnReasoning {
  communicatedGoal: string;
  isMedicalRequest: boolean;
  knownContext: string[];
  missingInformation: string[];
  questionNeeded: boolean;
  naturalStrategy: string;
  safetyAlert: string | null;
}

export type SymptomSeverity = "mild" | "moderate" | "severe" | "unknown";

export type PatientAgeGroup = "infant_child" | "adult" | "senior" | "unknown";

export type ClarificationTopic =
  | "chief_complaint"
  | "duration"
  | "body_location"
  | "severity"
  | "red_flag_check"
  | "associated_symptoms"
  | "age_context";

/**
 * Preserves the original user text alongside cleaned, canonical, and phonetic representations
 * so UI/logs retain exact user phrasing while rules match flexibly across Hinglish variants.
 */
export interface NormalizedMessage {
  originalText: string;
  normalizedText: string;
  canonicalRomanText: string;
  tokens: string[];
  canonicalTokens: string[];
  detectedScript: AssistantLang;
  scriptConfidence: "strong" | "neutral";
  hasDevanagari: boolean;
  hasRomanHindiSignals: boolean;
  hasEnglishMedicalTerms: boolean;
  ambiguities: string[];
  intentSignals: TurnIntentSignals;
}

export interface ExtractedFacts {
  symptoms: string[];
  bodyLocations: string[];
  duration?: string;
  severity: SymptomSeverity;
  qualifiers: string[];
  negatedRedFlags: string[];
  ageGroup: PatientAgeGroup;
  pregnantMentioned: boolean;
  costQueryRequested: boolean;
  hospitalQueryRequested: boolean;
  topicReset?: boolean;
  replaceLateral?: "left" | "right";
  retractedSymptoms?: string[];
}

export interface ConversationTurn {
  id: string;
  role: "user" | "assistant";
  /** Verbatim text as entered or shown to the user. */
  originalText: string;
  /** Cleaned lowercase normalized version when applicable. */
  normalizedText?: string;
  replyLang?: AssistantLang;
  timestamp: string;
}

export interface ConversationState {
  sessionId: string;
  preferredReplyLang: AssistantLang;
  intent: ConsultationIntent;
  stage: ConsultationStage;
  activeTopic?: ActiveConversationTopic;
  emotionalTone?: EmotionalTone;
  openPromptKind?: OpenPromptKind;
  facts: ExtractedFacts;
  askedTopics: ClarificationTopic[];
  answeredTopics: ClarificationTopic[];
  lastQuestionTopic?: ClarificationTopic;
  turnCount: number;
  lastSuggestedSpecialty?: string;
  summaryReportedFacts: string[];
  summaryUnknownsAndAssumptions: string[];
  /** What the user last asked Saarthi to do (hospital, problem), for follow-ups like "kharcha?". */
  taskContext?: TaskContext;
}

export interface TaskContext {
  problemKey?: string;
  treatmentId?: string;
  hospitalId?: string;
  city?: string;
  /** Set when Saarthi asked "which hospital?" and waits for the answer. */
  awaiting?: "hospital";
  /** The hospitals offered in that question, so "Bhopal wala" picks one. */
  options?: string[];
  wantsCost?: boolean;
}

/** Something Saarthi does for the user: a page of this app, opened with the right filters. */
export interface AssistantTask {
  kind: "open_hospital" | "hospital_cost" | "compare" | "find_care" | "cost" | "open_page";
  titleEn: string;
  titleHi: string;
  href: string;
  /** Open after a short countdown the user can stop. */
  autoOpen: boolean;
}

/**
 * Separate explicit consent controls for browser persistence vs external Gemini transfer.
 * Everything defaults to false until the user opts in.
 */
export interface AssistantConsentPrefs {
  localMemoryConsent: boolean;
  cloudAiConsent: boolean;
  sendHistoryToCloudConsent: boolean;
  updatedAt: string;
}

export type PiiCategory =
  | "email"
  | "phone"
  | "aadhaar_or_12digit_id"
  | "abha_id"
  | "uhid_or_mrn"
  | "pin_code"
  | "person_name"
  | "url";

export interface ScrubbedResult {
  scrubbedText: string;
  redactedCount: number;
  redactedCategories: PiiCategory[];
}

export interface RelatedConditionRef {
  slug: string;
  name: { en: string; hi: string };
}

export type AssistantFallbackReason =
  | "no_consent"
  | "no_api_key"
  | "emergency_bypass"
  | "self_harm_bypass"
  | "timeout_or_error"
  | "validation_rejected"
  | "offline";

export interface StructuredAssistantResponse {
  turnId?: string;
  reply: string;
  replyLang: AssistantLang;
  intent?: ConsultationIntent;
  assistantAction: AssistantAction;
  showClinicalCards?: boolean;
  followUpQuestion?: string;
  followUpTopic?: ClarificationTopic;
  reportedSummary: string[];
  unknownsAndAssumptions: string[];
  specialty: string;
  specialtyReasoning: string;
  urgency: UrgencyLevel;
  nextSteps: string[];
  redFlags?: string[];
  source: "gemini" | "rules";
  fallbackReason?: AssistantFallbackReason;
  matchedKeywords: string[];
  suggestedTreatmentId?: string;
  relatedCondition?: RelatedConditionRef;
  isSelfHarm?: boolean;
  /** In-app links for companion / app-guide answers (additive, optional). */
  links?: Array<{ href: string; labelEn: string; labelHi: string }>;
  /** Page Saarthi opens for the user (additive, optional). */
  task?: AssistantTask;
  /** Tap-to-send suggestion chips (additive, optional). */
  suggestions?: string[];
  /** Companion kind when the reply came from the small-talk / app-guide layer. */
  companionKind?: string;
  state: ConversationState;
}

export interface ChatApiRequest {
  turnId?: string;
  message: string;
  /** Current UI header language ("en" | "hi"). */
  uiLang: Lang;
  /** Optional explicit conversational language override ("en" | "hi" | "hinglish"). */
  replyLangOverride?: AssistantLang;
  /** Explicit user consent to send redacted context to server-side Gemini. */
  cloudAiConsent?: boolean;
  /** Explicit user consent to include bounded prior turns when calling Gemini. */
  sendHistoryToCloudConsent?: boolean;
  /** Bounded prior turns; only sent when sendHistoryToCloudConsent === true. */
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  /** Client-tracked structured conversation state across turns. */
  state?: ConversationState;
}
