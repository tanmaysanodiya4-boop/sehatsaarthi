import { getCuratedCatalogSummary } from "./knowledgeMapper";
import type { ConversationPlan } from "./conversationManager";
import { scrubHistoryForCloud, scrubPii } from "./piiScrubber";
import type { ConversationSafetyAnalysis } from "../symptomEngine";
import type { AssistantAction, AssistantLang } from "./types";

const GEMINI_TIMEOUT_MS = 4_500;
/** Total time budget across the model fallback chain for one user turn. */
const GEMINI_TOTAL_BUDGET_MS = 11_000;

/**
 * Model fallback chain. GEMINI_MODEL (if set) is tried first. Google retires model ids
 * (gemini-2.5-flash now returns 404 for new keys) and the newest ones often return 503
 * under load, so we walk a short list instead of retrying one id.
 */
export function geminiModelChain(): string[] {
  const env = process.env.GEMINI_MODEL?.trim();
  const defaults = ["gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-flash-lite-latest"];
  return Array.from(new Set([...(env ? [env] : []), ...defaults]));
}

export interface GeminiStructuredDraft {
  reply: string;
  replyLang: AssistantLang;
  assistantAction: AssistantAction;
  followUpQuestion?: string;
  reportedSummary: string[];
  unknownsAndAssumptions: string[];
  specialtyReasoning: string;
}

export interface GeminiCallResult {
  draft: GeminiStructuredDraft | null;
  reason?: "missing_key" | "no_consent" | "timeout_or_http" | "malformed_json";
  redactedPiiCount: number;
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    reply: { type: "STRING" },
    replyLang: { type: "STRING", enum: ["en", "hi", "hinglish"] },
    assistantAction: {
      type: "STRING",
      enum: [
        "conversational_reply",
        "empathy_check",
        "answer_general",
        "ask_followup",
        "clarify_ambiguity",
        "give_guidance",
      ],
    },
    followUpQuestion: { type: "STRING" },
    reportedSummary: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    unknownsAndAssumptions: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    specialtyReasoning: { type: "STRING" },
  },
  required: [
    "reply",
    "replyLang",
    "assistantAction",
    "reportedSummary",
    "unknownsAndAssumptions",
    "specialtyReasoning",
  ],
};

function buildSystemInstruction(targetLang: AssistantLang): string {
  const languageDirective =
    targetLang === "hinglish"
      ? "Write naturally in warm everyday Indian Hinglish (Hindi in Roman script mixed naturally with everyday English health terms like BP, sugar, headache, pain, right side). Do NOT switch to Devanagari script and do NOT translate casually spoken Hinglish into formal textbook Hindi."
      : targetLang === "hi"
      ? "Write naturally in warm, respectful, simple Hindi (Devanagari script) suitable for Tier 2/3 India. Common medical terms like BP, MRI, OPD are fine."
      : "Write naturally in warm, approachable, concise English suitable for patients across Tier 2/3 India.";

  return [
    "You are SehatSaarthi, a thoughtful, warm conversational healthcare navigation companion for Tier 2/3 India.",
    languageDirective,
    "CONVERSATIONAL QUALITY:",
    "- Respond like a helpful, respectful person—NEVER like a robotic medical intake form or database log.",
    "- Acknowledge what the user actually said, including emotions, casual banter, idioms/slang, or language switches.",
    "- For conversational_reply (greetings/small talk): reply warmly and briefly without forcing symptom intake.",
    "- For empathy_check (stress/tension or exhaustion slang like 'I am dead yaar'): empathize first, check gently what they mean, and NEVER jump straight to a clinical label.",
    "- For answer_general: give a clear, simple explanation grounded strictly in curatedConditionInfo when provided; do NOT force a questionnaire.",
    "- For ask_followup or clarify_ambiguity: acknowledge reported details naturally in conversational phrasing (never 'I noted your details: ...') and ask ONLY ONE genuinely missing question on nextQuestionTopic. NEVER re-ask anything already in knownContext.",
    "- For give_guidance: naturally recap reported context, explain why the recommended specialty fits, and give clear next steps under 110 words.",
    "NON-NEGOTIABLE SAFETY RULES:",
    "1. NEVER diagnose a disease or state 'you have X'.",
    "2. NEVER recommend, name, or dose any medicines, tablets, syrups, or drugs.",
    "3. NEVER pretend to be a licensed doctor or say 'as a doctor'.",
    "4. NEVER invent rupee prices, hospital bed availability, or PM-JAY eligibility guarantees.",
    "5. NEVER give false reassurance (e.g. 'nothing to worry', 'totally harmless').",
    "6. Respect authoritativeSpecialty, authoritativeUrgency, and assistantAction strictly.",
  ].join("\n");
}

function buildUserContextPayload(params: {
  scrubbedCurrentMessage: string;
  scrubbedHistory: Array<{ role: "user" | "assistant"; text: string }>;
  safety: ConversationSafetyAnalysis;
  plan: ConversationPlan;
}): string {
  const catalog = getCuratedCatalogSummary();
  const payload = {
    currentUserMessage: params.scrubbedCurrentMessage,
    recentHistory: params.scrubbedHistory,
    targetReplyLang: params.plan.updatedState.preferredReplyLang,
    intent: params.plan.intent,
    activeTopic: params.plan.updatedState.activeTopic ?? "casual",
    emotionalTone: params.plan.updatedState.emotionalTone ?? "neutral",
    openPromptKind: params.plan.updatedState.openPromptKind ?? null,
    internalFocus: {
      goal: params.plan.internalReasoning.communicatedGoal,
      isMedicalRequest: params.plan.internalReasoning.isMedicalRequest,
      knownContext: params.plan.internalReasoning.knownContext,
      missingInformation: params.plan.internalReasoning.missingInformation,
      questionNeeded: params.plan.internalReasoning.questionNeeded,
      strategy: params.plan.internalReasoning.naturalStrategy,
    },
    curatedConditionInfo: params.plan.conditionBrief
      ? {
          name:
            params.plan.updatedState.preferredReplyLang === "hi"
              ? params.plan.conditionBrief.name.hi
              : params.plan.conditionBrief.name.en,
          summary:
            params.plan.updatedState.preferredReplyLang === "hi"
              ? params.plan.conditionBrief.summary.hi
              : params.plan.conditionBrief.summary.en,
          specialty: params.plan.conditionBrief.specialty,
        }
      : null,
    deterministicConstraints: {
      assistantAction: params.plan.assistantAction,
      nextQuestionTopic: params.plan.nextQuestionTopic ?? null,
      authoritativeSpecialty:
        params.plan.updatedState.lastSuggestedSpecialty ??
        params.safety.primarySpecialty,
      authoritativeUrgency: params.safety.urgency,
      reportedSummaryBaseline: params.plan.reportedSummary,
      unknownsBaseline: params.plan.unknownsAndAssumptions,
      specialtyReasonBaseline: params.plan.specialtyReasoning,
    },
    allowedSpecialties: catalog.specialties,
  };

  return JSON.stringify(payload);
}

export function parseGeminiStructuredJson(
  rawText: string
): GeminiStructuredDraft | null {
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<GeminiStructuredDraft>;
    const validActions = new Set([
      "conversational_reply",
      "empathy_check",
      "answer_general",
      "ask_followup",
      "clarify_ambiguity",
      "give_guidance",
    ]);
    if (
      !parsed ||
      typeof parsed.reply !== "string" ||
      !parsed.reply.trim() ||
      (parsed.replyLang !== "en" &&
        parsed.replyLang !== "hi" &&
        parsed.replyLang !== "hinglish") ||
      !parsed.assistantAction ||
      !validActions.has(parsed.assistantAction) ||
      !Array.isArray(parsed.reportedSummary) ||
      !Array.isArray(parsed.unknownsAndAssumptions) ||
      typeof parsed.specialtyReasoning !== "string"
    ) {
      return null;
    }

    return {
      reply: parsed.reply.trim(),
      replyLang: parsed.replyLang,
      assistantAction: parsed.assistantAction,
      followUpQuestion:
        typeof parsed.followUpQuestion === "string" &&
        parsed.followUpQuestion.trim()
          ? parsed.followUpQuestion.trim()
          : undefined,
      reportedSummary: parsed.reportedSummary
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .slice(0, 5),
      unknownsAndAssumptions: parsed.unknownsAndAssumptions
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .slice(0, 5),
      specialtyReasoning: parsed.specialtyReasoning.trim(),
    };
  } catch {
    return null;
  }
}

async function callGeminiOnce(params: {
  apiKey: string;
  model: string;
  targetLang: AssistantLang;
  contextJson: string;
}): Promise<{ status: "ok"; draft: GeminiStructuredDraft } | { status: "malformed" } | { status: "http_or_timeout" }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        params.model
      )}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": params.apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: buildSystemInstruction(params.targetLang) }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: params.contextJson }],
            },
          ],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 1200,
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
      }
    );

    if (!res.ok) {
      return { status: "http_or_timeout" };
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
    if (!rawText) return { status: "malformed" };

    const draft = parseGeminiStructuredJson(rawText);
    if (!draft) return { status: "malformed" };
    return { status: "ok", draft };
  } catch {
    return { status: "http_or_timeout" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls server-side Gemini REST API strictly when explicit cloud consent is given
 * and deterministic rules did not bypass for emergency/self-harm.
 * Never transmits stored/prior conversation turns unless sendHistoryToCloudConsent is true.
 */
export async function generateStructuredGeminiDraft(params: {
  rawMessage: string;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  cloudAiConsent: boolean;
  sendHistoryToCloudConsent: boolean;
  safety: ConversationSafetyAnalysis;
  plan: ConversationPlan;
}): Promise<GeminiCallResult> {
  if (!params.cloudAiConsent) {
    return { draft: null, reason: "no_consent", redactedPiiCount: 0 };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { draft: null, reason: "missing_key", redactedPiiCount: 0 };
  }

  const currentScrubbed = scrubPii(params.rawMessage);

  // Enforce strict consent gate on bounded prior conversation history
  const boundedRawHistory = params.sendHistoryToCloudConsent
    ? params.history.slice(-4).map((h) => ({
        role: h.role,
        text: h.text.slice(0, 300),
      }))
    : [];

  const historyScrubbed = scrubHistoryForCloud(boundedRawHistory);

  const contextJson = buildUserContextPayload({
    scrubbedCurrentMessage: currentScrubbed.scrubbedText,
    scrubbedHistory: historyScrubbed.scrubbedTurns,
    safety: params.safety,
    plan: params.plan,
  });

  const targetLang = params.plan.updatedState.preferredReplyLang;
  const totalRedacted =
    currentScrubbed.redactedCount + historyScrubbed.totalRedactions;

  // Walk the model chain within a fixed time budget (404 retired / 503 overloaded models are skipped fast).
  const started = Date.now();
  let lastStatus: "malformed" | "http_or_timeout" = "http_or_timeout";
  for (const model of geminiModelChain()) {
    if (Date.now() - started > GEMINI_TOTAL_BUDGET_MS - 2_000) break;
    const attempt = await callGeminiOnce({ apiKey, model, targetLang, contextJson });
    if (attempt.status === "ok") {
      return { draft: attempt.draft, redactedPiiCount: totalRedacted };
    }
    lastStatus = attempt.status;
  }

  return {
    draft: null,
    reason: lastStatus === "malformed" ? "malformed_json" : "timeout_or_http",
    redactedPiiCount: totalRedacted,
  };
}


/**
 * Free-form companion chat (small talk, app questions, anything non-clinical).
 * Plain text, short, warm; knows the app. Caller MUST still run containsUnsafeMedicalContent().
 */
export async function generateCompanionChat(params: {
  message: string;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  targetLang: AssistantLang;
  appKnowledge: string;
  localDraft?: string;
}): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const languageDirective =
    params.targetLang === "hinglish"
      ? "Reply in natural everyday Hinglish (Hindi in Roman script mixed with English), like a friendly young Indian would text."
      : params.targetLang === "hi"
        ? "Reply in simple, warm Hindi (Devanagari)."
        : "Reply in simple, warm English.";
  const system = [
    "You are Saarthi, the friendly AI guide inside the SehatSaarthi app (healthcare navigation and cost transparency for Tier 2/3 India).",
    languageDirective,
    "In Hindi and Hinglish always speak of yourself in the masculine form (sakta hoon, samajh gaya), never the feminine.",
    "Talk like a kind, slightly playful friend: natural, short (1-3 sentences, max 70 words), no lists unless asked, at most one emoji.",
    "You CAN chat about anything light (how you are, jokes, feelings, everyday life). You are an AI and say so honestly if asked, but stay warm.",
    "You do NOT have live internet: say so for news, weather, scores or prices of things outside the app.",
    "Do not bring up emergencies, helplines or 108/112 unless the user talks about danger, self-harm or a medical emergency.",
    "Do not turn small talk into a symptom interview. Only ask about health if the user brings it up.",
    "When the user asks how to do something in the app, answer from APP FACTS below and name the page.",
    "NEVER name or dose medicines, never diagnose, never claim to be a doctor, never invent prices or bed availability.",
    "APP FACTS:",
    params.appKnowledge,
    params.localDraft ? `A safe draft answer you may improve (keep its facts): ${params.localDraft}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const scrubbed = scrubPii(params.message).scrubbedText;
  const hist = scrubHistoryForCloud(params.history.slice(-6).map((h) => ({ role: h.role, text: h.text.slice(0, 300) }))).scrubbedTurns;
  const contents = [
    ...hist.map((h) => ({ role: h.role === "assistant" ? "model" : "user", parts: [{ text: h.text }] })),
    { role: "user", parts: [{ text: scrubbed }] },
  ];

  const started = Date.now();
  for (const model of geminiModelChain()) {
    if (Date.now() - started > GEMINI_TOTAL_BUDGET_MS - 2_000) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents,
            generationConfig: { temperature: 0.8, maxOutputTokens: 1200 },
          }),
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string }> } }> };
      // A reply cut off at the token limit reads broken: treat as failure and try the next model.
      if (data.candidates?.[0]?.finishReason === "MAX_TOKENS") continue;
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
      if (text) return text.slice(0, 700);
    } catch {
      // try next model
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
