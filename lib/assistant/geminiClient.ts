import { getCuratedCatalogSummary } from "./knowledgeMapper";
import type { ConversationPlan } from "./conversationManager";
import { scrubHistoryForCloud, scrubPii } from "./piiScrubber";
import type { ConversationSafetyAnalysis } from "../symptomEngine";
import type { AssistantAction, AssistantLang } from "./types";

const GEMINI_TIMEOUT_MS = 6_500;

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
      enum: ["ask_followup", "clarify_ambiguity", "give_guidance"],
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
      ? "Write strictly in natural, empathetic Indian Hinglish (Hindi written in Roman script mixed naturally with everyday English medical terms like BP, sugar, knee pain, MRI). Do NOT switch to Devanagari script."
      : targetLang === "hi"
      ? "Write strictly in simple, respectful Hindi (Devanagari script) suitable for Tier 2/3 Indian patients. Standard medical abbreviations like BP or MRI are acceptable."
      : "Write strictly in clear, warm, grade-8 English suitable for Tier 2/3 Indian patients.";

  return [
    "You are SehatSaarthi's healthcare navigation assistant for Tier 2/3 India.",
    languageDirective,
    "ABSOLUTE SAFETY RULES:",
    "1. NEVER diagnose any disease or condition. NEVER claim 'you have X'.",
    "2. NEVER recommend, name, or dose any medicines, tablets, syrups, or drugs.",
    "3. NEVER pretend to be a doctor or say 'as a doctor'.",
    "4. NEVER invent rupee prices, hospital bed availability, or Ayushman eligibility.",
    "5. NEVER give false reassurance (e.g. 'nothing to worry', 'completely harmless').",
    "6. Respect the deterministic engine's chosen specialty, urgency, and assistantAction.",
    "7. If assistantAction is 'ask_followup' or 'clarify_ambiguity', acknowledge reported facts briefly and ask ONLY ONE concise, empathetic follow-up question in followUpQuestion matching the required topic.",
    "8. If assistantAction is 'give_guidance', summarize reported facts clearly before advising why the suggested specialty fits and what to prepare for the doctor visit. Keep reply under 95 words.",
    "9. Separate facts the user explicitly reported (reportedSummary) from missing details/assumptions (unknownsAndAssumptions).",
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
    deterministicConstraints: {
      assistantAction: params.plan.assistantAction,
      nextQuestionTopic: params.plan.nextQuestionTopic ?? null,
      authoritativeSpecialty: params.safety.primarySpecialty,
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
    if (
      !parsed ||
      typeof parsed.reply !== "string" ||
      !parsed.reply.trim() ||
      (parsed.replyLang !== "en" &&
        parsed.replyLang !== "hi" &&
        parsed.replyLang !== "hinglish") ||
      (parsed.assistantAction !== "ask_followup" &&
        parsed.assistantAction !== "clarify_ambiguity" &&
        parsed.assistantAction !== "give_guidance") ||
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
            maxOutputTokens: 320,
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

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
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

  const first = await callGeminiOnce({
    apiKey,
    model,
    targetLang,
    contextJson,
  });
  if (first.status === "ok") {
    return { draft: first.draft, redactedPiiCount: totalRedacted };
  }

  // Single retry on transient error/timeout
  const second = await callGeminiOnce({
    apiKey,
    model,
    targetLang,
    contextJson,
  });
  if (second.status === "ok") {
    return { draft: second.draft, redactedPiiCount: totalRedacted };
  }

  return {
    draft: null,
    reason:
      second.status === "malformed" ? "malformed_json" : "timeout_or_http",
    redactedPiiCount: totalRedacted,
  };
}
