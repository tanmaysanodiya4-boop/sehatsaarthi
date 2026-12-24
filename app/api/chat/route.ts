import { NextRequest, NextResponse } from "next/server";
import type { Lang } from "@/lib/i18n";
import "@/lib/assistant/triageServer"; // switches our own triage model on for this route
import { analyzeConversation } from "@/lib/symptomEngine";
import { planConversationTurn } from "@/lib/assistant/conversationManager";
import { generateCompanionChat, generateStructuredGeminiDraft } from "@/lib/assistant/geminiClient";
import { appKnowledgeForPrompt, companionReply, detectCompanionLang, helpMenu } from "@/lib/assistant/companion";
import {
  containsUnsafeMedicalContent,
  validateFinalResponse,
  validateGeminiDraft,
} from "@/lib/assistant/responseValidator";
import { buildRuleFallbackResponse } from "@/lib/assistant/fallbackResponder";
import { getHospitalIndex } from "@/lib/assistant/hospitalIndex";
import { planTask } from "@/lib/assistant/taskPlanner";
import { trustedPartners } from "@/lib/businessServer";
import { sanitizeTaskContext } from "@/lib/assistant/taskContext";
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
  return { ...candidate, taskContext: sanitizeTaskContext(candidate.taskContext) } as ConversationState;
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
  plan.updatedState.taskContext = priorState?.taskContext;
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

  // 3a. First aid that needs a doctor today, not an ambulance (animal bite, burn, extra dose)
  if (safety.urgentHelp) {
    const lang = safety.urgentHelpLang ?? plan.updatedState.preferredReplyLang;
    return NextResponse.json({
      turnId,
      reply: safety.urgentHelp.reply[lang],
      replyLang: lang,
      intent: "symptom_triage",
      assistantAction: "conversational_reply",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialty: safety.urgentHelp.specialty,
      specialtyReasoning: "",
      urgency: "urgent",
      nextSteps: [],
      redFlags: [],
      source: "rules",
      matchedKeywords: [],
      isSelfHarm: false,
      links: [
        { href: `/find-care?tab=hospitals&specialty=${encodeURIComponent(safety.urgentHelp.specialty)}`, labelEn: "Hospitals near you", labelHi: "पास के अस्पताल" },
        { href: "/emergency", labelEn: "Emergency help", labelHi: "आपातकालीन मदद" },
      ],
      suggestions: [],
      state: { ...plan.updatedState, stage: "casual", lastQuestionTopic: undefined, openPromptKind: undefined },
    } satisfies StructuredAssistantResponse);
  }

  // 3b. Companion layer: small talk + app guide (local, always available; Gemini may rephrase with consent)
  const replyLang = plan.updatedState.preferredReplyLang;
  const hasSymptoms = safety.currentTurnFacts.symptoms.length > 0;
  const midTriage =
    priorState?.stage === "intake_clarify" && Boolean(priorState?.lastQuestionTopic);
  const companion = companionReply(rawMessage, {
    lang: replyLang,
    hasSymptoms,
    midTriage,
    urgency: safety.urgency,
    turnCount: priorState?.turnCount,
  });

  // 3c. Tasks: open a hospital, cost, comparison or page, or answer from the Health Book (local, no cloud AI)
  if (companion?.kind !== "medicine_question" && !companion?.topic?.startsWith("about_")) {
    const task = planTask({
      text: rawMessage,
      lang: replyLang,
      index: getHospitalIndex(),
      prior: priorState?.taskContext,
      hasSymptoms,
      midTriage,
      urgent: safety.urgency === "urgent",
      symptomSpecialty: safety.primarySpecialty,
      partners: safety.urgency === "urgent" ? [] : await trustedPartners(),
    });
    if (task) {
      return NextResponse.json({
        turnId,
        reply: task.reply,
        replyLang: task.lang,
        intent: "ambiguous_navigation",
        assistantAction: "conversational_reply",
        showClinicalCards: false,
        reportedSummary: [],
        unknownsAndAssumptions: [],
        specialty: task.specialty ?? "",
        specialtyReasoning: "",
        urgency: safety.urgency,
        nextSteps: [],
        redFlags: [],
        source: "rules",
        matchedKeywords: [],
        isSelfHarm: false,
        suggestedTreatmentId: task.treatmentId,
        links: task.links,
        suggestions: task.suggestions,
        task: task.task,
        state: {
          ...plan.updatedState,
          stage: "casual",
          lastQuestionTopic: undefined,
          openPromptKind: undefined,
          taskContext: task.context,
        },
      } satisfies StructuredAssistantResponse);
    }
  }

  const isUnclear =
    !hasSymptoms &&
    !midTriage &&
    safety.urgency === "routine" &&
    (plan.intent === "unknown_or_ambiguous" || plan.intent === "ambiguous");

  if (companion || isUnclear) {
    const companionLang = detectCompanionLang(rawMessage, replyLang);
    const local = companion ?? helpMenu(companionLang);
    // Not understood? It may still be urgent, so emergency help is always the first button.
    let links = companion
      ? local.links
      : [{ href: "/emergency", labelEn: "Emergency help (108)", labelHi: "आपातकालीन मदद (108)" }, ...local.links];
    const treatmentId = plan.conditionBrief?.treatmentId ?? safety.suggestedTreatmentId;
    if (local.topic === "cost_estimate" && treatmentId && safety.matchedKeywords.length > 0) {
      links = [
        { href: `/cost?treatment=${encodeURIComponent(treatmentId)}`, labelEn: "Estimate this treatment", labelHi: "इस इलाज का खर्च" },
        { href: `/cost?view=real&treatment=${encodeURIComponent(treatmentId)}`, labelEn: "Asli Kharcha", labelHi: "असली खर्च" },
      ];
    }
    let reply = local.reply;
    let source: "gemini" | "rules" = "rules";
    const mayUseCloud = cloudAiConsent && (companion ? companion.geminiMayRephrase : true);
    if (mayUseCloud) {
      const cloud = await generateCompanionChat({
        message: rawMessage,
        history: sendHistoryToCloudConsent ? history : [],
        targetLang: companionLang,
        appKnowledge: appKnowledgeForPrompt(),
        localDraft: companion ? local.reply : undefined,
      });
      if (cloud && !containsUnsafeMedicalContent(cloud)) {
        reply = cloud;
        source = "gemini";
        if (!companion) links = links.slice(0, 1);
      }
    } else if (!companion) {
      // Unclear message without cloud AI: be honest and offer concrete options instead of a dead-end question.
      reply =
        replyLang === "hi"
          ? "माफ़ कीजिए, मैं ठीक से समझ नहीं पाया। आप मुझसे बात कर सकते हैं, लक्षण बता सकते हैं, या ऐप के बारे में पूछ सकते हैं। नीचे कुछ विकल्प हैं। खुलकर बात करनी हो तो Smart replies चालू कर दीजिए।"
          : replyLang === "hinglish"
            ? "Sorry, main theek se samajh nahi paaya. Aap mujhse normal baat kar sakte ho, apne lakshan bata sakte ho, ya app ke baare mein pooch sakte ho. Neeche kuch options hain. Khul kar baat karni ho to Smart replies on kar dijiye."
            : "Sorry, I didn't quite get that. You can just chat with me, tell me a symptom, or ask how something in the app works. Here are a few ideas. For open conversation, turn on Smart replies.";
    }
    const companionResponse: StructuredAssistantResponse = {
      turnId,
      reply,
      replyLang,
      intent: local.kind === "app_guide" || local.kind === "help_menu" ? "ambiguous_navigation" : "casual_conversation",
      assistantAction: "conversational_reply",
      showClinicalCards: false,
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialty: plan.updatedState.lastSuggestedSpecialty ?? "",
      specialtyReasoning: "",
      urgency: safety.urgency,
      nextSteps: [],
      redFlags: [],
      source,
      matchedKeywords: [],
      isSelfHarm: false,
      links,
      suggestions: source === "gemini" && !companion ? [] : local.suggestions,
      companionKind: local.kind,
      state: { ...plan.updatedState, stage: "casual", lastQuestionTopic: undefined, openPromptKind: undefined },
    };
    return NextResponse.json(companionResponse);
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
