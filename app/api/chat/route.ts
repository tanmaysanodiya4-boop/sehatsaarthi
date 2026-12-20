import { NextRequest, NextResponse } from "next/server";
import type { Lang } from "@/lib/i18n";
import { analyzeConversation } from "@/lib/symptomEngine";
import { planConversationTurn } from "@/lib/assistant/conversationManager";
import { generateStructuredGeminiDraft } from "@/lib/assistant/geminiClient";
import {
  validateFinalResponse,
  validateGeminiDraft,
} from "@/lib/assistant/responseValidator";
import { buildRuleFallbackResponse } from "@/lib/assistant/fallbackResponder";
import type {
  AssistantLang,
  ChatApiRequest,
  ConversationState,
  StructuredAssistantResponse,
} from "@/lib/assistant/types";

const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(ip);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_LIMIT_MAX) {
    return false;
  }
  existing.count += 1;
  return true;
}

function parseReplyLangOverride(raw: unknown): AssistantLang | undefined {
  if (raw === "en" || raw === "hi" || raw === "hinglish") return raw;
  return undefined;
}

function sanitizeHistoryInput(
  raw: unknown
): Array<{ role: "user" | "assistant"; text: string }> {
  if (!Array.isArray(raw)) return [];
  const cleaned: Array<{ role: "user" | "assistant"; text: string }> = [];
  for (const item of raw.slice(-10)) {
    if (
      item &&
      typeof item === "object" &&
      (item.role === "user" || item.role === "assistant") &&
      typeof item.text === "string" &&
      item.text.trim().length > 0
    ) {
      cleaned.push({ role: item.role, text: item.text.trim().slice(0, 600) });
    }
  }
  return cleaned;
}

function sanitizePriorState(raw: unknown): ConversationState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as Partial<ConversationState>;
  if (
    typeof candidate.sessionId !== "string" ||
    !candidate.facts ||
    typeof candidate.turnCount !== "number"
  ) {
    return undefined;
  }
  return candidate as ConversationState;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      {
        error:
          "Too many requests. Please wait a minute before sending another message.",
      },
      { status: 429 }
    );
  }

  let body: Partial<ChatApiRequest> & { lang?: string };
  try {
    body = (await req.json()) as Partial<ChatApiRequest> & { lang?: string };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const rawMessage =
    typeof body.message === "string" ? body.message.trim() : "";
  if (!rawMessage || rawMessage.length > 1200) {
    return NextResponse.json(
      { error: "Message must be between 1 and 1200 characters." },
      { status: 400 }
    );
  }

  const uiLang: Lang =
    body.uiLang === "hi" || body.lang === "hi" ? "hi" : "en";
  const turnId = typeof body.turnId === "string" ? body.turnId : undefined;
  const replyLangOverride = parseReplyLangOverride(body.replyLangOverride);
  const cloudAiConsent = body.cloudAiConsent === true;
  const sendHistoryToCloudConsent =
    cloudAiConsent && body.sendHistoryToCloudConsent === true;

  const history = sanitizeHistoryInput(body.history);
  const priorState = sanitizePriorState(body.state);
  const priorUserMessages = history
    .filter((h) => h.role === "user")
    .map((h) => h.text);

  // 1. Deterministic multi-turn safety, intent cues & Hinglish normalization (always runs first)
  const safety = analyzeConversation(
    priorUserMessages,
    rawMessage,
    uiLang,
    replyLangOverride,
    priorState?.facts,
    {
      preferredReplyLang: priorState?.preferredReplyLang,
      lastQuestionTopic: priorState?.lastQuestionTopic,
      priorStage: priorState?.stage,
      priorOpenPromptKind: priorState?.openPromptKind,
    }
  );

  // 2. Context-isolated Conversation Manager
  const plan = planConversationTurn(safety, priorState);
  const finalize = (resp: StructuredAssistantResponse) =>
    NextResponse.json({
      ...validateFinalResponse(resp, safety, plan),
      turnId,
    });

  // 3. Zero-latency deterministic bypass for self-harm or medical emergencies
  if (safety.isSelfHarm || safety.urgency === "emergency") {
    const emergencyPayload = buildRuleFallbackResponse({
      safety,
      plan,
      fallbackReason: safety.isSelfHarm
        ? "self_harm_bypass"
        : "emergency_bypass",
    });
    return finalize(emergencyPayload);
  }

  // 4. Separate explicit consent gate for external Gemini cloud phrasing
  if (!cloudAiConsent) {
    const localRulesPayload = buildRuleFallbackResponse({
      safety,
      plan,
      fallbackReason: "no_consent",
    });
    return finalize(localRulesPayload);
  }

  // 5. Optional server-side structured Gemini call (PII scrubbed + strict schema)
  const geminiResult = await generateStructuredGeminiDraft({
    rawMessage,
    history,
    cloudAiConsent,
    sendHistoryToCloudConsent,
    safety,
    plan,
  });

  if (!geminiResult.draft) {
    const fallbackPayload = buildRuleFallbackResponse({
      safety,
      plan,
      fallbackReason:
        geminiResult.reason === "missing_key"
          ? "no_api_key"
          : geminiResult.reason === "malformed_json"
          ? "validation_rejected"
          : "timeout_or_error",
    });
    return finalize(fallbackPayload);
  }

  // 6. Deterministic post-LLM validation (never allow diagnosis, meds, prices, or overrides)
  const validation = validateGeminiDraft(geminiResult.draft, safety, plan);
  if (!validation.valid || !validation.sanitizedDraft) {
    const safeFallback = buildRuleFallbackResponse({
      safety,
      plan,
      fallbackReason: "validation_rejected",
    });
    return finalize(safeFallback);
  }

  const draft = validation.sanitizedDraft;
  const authoritativeSpecialty =
    plan.updatedState.lastSuggestedSpecialty ?? safety.primarySpecialty;
  const response: StructuredAssistantResponse = {
    turnId,
    reply: draft.reply,
    replyLang: draft.replyLang,
    intent: plan.intent,
    assistantAction: draft.assistantAction,
    showClinicalCards: plan.showClinicalCards,
    followUpQuestion: draft.followUpQuestion,
    followUpTopic: plan.nextQuestionTopic,
    reportedSummary: draft.reportedSummary,
    unknownsAndAssumptions: draft.unknownsAndAssumptions,
    specialty: authoritativeSpecialty,
    specialtyReasoning: draft.specialtyReasoning,
    urgency: safety.urgency,
    nextSteps: plan.showClinicalCards ? safety.nextSteps : [],
    redFlags: safety.redFlags,
    source: "gemini",
    matchedKeywords: safety.matchedKeywords,
    suggestedTreatmentId:
      plan.conditionBrief?.treatmentId ?? safety.suggestedTreatmentId,
    relatedCondition: plan.relatedCondition,
    isSelfHarm: false,
    state: plan.updatedState,
  };

  return finalize(response);
}
