import { NextRequest, NextResponse } from "next/server";
import {
  getAllConditions,
  getConditionsBySpecialty,
  getTreatmentById,
} from "@/lib/data";
import type { Lang } from "@/lib/i18n";
import { analyze, type SymptomAnalysis } from "@/lib/symptomEngine";

function pickRelatedCondition(message: string, specialty: string) {
  const lower = message.toLowerCase();
  const all = getAllConditions();
  const direct = all.find(
    (c) =>
      lower.includes(c.slug.replace(/-/g, " ")) ||
      lower.includes(c.name.en.toLowerCase()) ||
      lower.includes(c.name.hi.toLowerCase()) ||
      c.name.en
        .toLowerCase()
        .split(/[\s,/()-]+/)
        .some((word) => word.length >= 4 && lower.includes(word))
  );
  const chosen = direct ?? getConditionsBySpecialty(specialty)[0];
  return chosen ? { slug: chosen.slug, name: chosen.name } : undefined;
}

const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;
const GEMINI_TIMEOUT_MS = 8_000;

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

/**
 * Strips phone numbers and email addresses before any external LLM request.
 */
function stripPii(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, "[redacted-phone]")
    .replace(/\b\d{3,5}[-\s]\d{6,8}\b/g, "[redacted-phone]");
}

function buildTemplatedReply(
  analysis: SymptomAnalysis,
  lang: Lang,
  treatmentName?: string
): string {
  if (analysis.isSelfHarm && analysis.compassionateMessage) {
    return analysis.compassionateMessage;
  }

  if (lang === "hi") {
    if (analysis.urgency === "emergency") {
      return `⚠️ आपातकालीन संकेत मिले हैं। कृपया तुरंत 108 या 112 पर कॉल करें और नज़दीकी 24x7 आपातकालीन अस्पताल (${analysis.primarySpecialty} विभाग) पहुंचें। स्वयं गाड़ी न चलाएं।`;
    }
    const urgencyTxt =
      analysis.urgency === "urgent"
        ? "कृपया अगले 24 घंटों के भीतर डॉक्टर से मिलें।"
        : "आप सामान्य ओपीडी परामर्श बुक कर सकते हैं।";
    const costHint = treatmentName
      ? ` आप "${treatmentName}" का अनुमानित खर्च और नज़दीकी अस्पताल नीचे दिए बटन से देख सकते हैं।`
      : " आप नज़दीकी अस्पताल और खर्च का अनुमान नीचे दिए बटन से देख सकते हैं।";
    return `आपके विवरण के अनुसार **${analysis.primarySpecialty}** विभाग में दिखाना उपयुक्त रहेगा। ${urgencyTxt}${costHint} यह केवल मार्गदर्शन है, चिकित्सकीय निदान नहीं।`;
  }

  if (analysis.urgency === "emergency") {
    return `⚠️ Potential emergency signs detected. Please call 108 (Ambulance) or 112 immediately and go to the nearest 24x7 emergency hospital (${analysis.primarySpecialty}). Do not drive yourself.`;
  }

  const urgencyTxt =
    analysis.urgency === "urgent"
      ? "Please consult a doctor within 24 hours."
      : "You can schedule a routine OPD visit.";
  const costHint = treatmentName
    ? ` You can also check indicative costs for "${treatmentName}" or browse nearby hospitals below.`
    : " You can explore nearby hospitals or estimate treatment costs using the buttons below.";

  return `Based on what you shared, consulting a **${analysis.primarySpecialty}** specialist is recommended. ${urgencyTxt}${costHint} This is navigation guidance only, not a medical diagnosis.`;
}

async function callGeminiOnce(
  sanitizedPrompt: string,
  analysis: SymptomAnalysis,
  lang: Lang,
  apiKey: string,
  model: string,
  treatmentName?: string
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  const systemInstruction = [
    "You are SehatSaarthi's healthcare navigator for Tier 2/3 India.",
    lang === "hi"
      ? "Reply strictly in simple, respectful Hindi (Devanagari)."
      : "Reply in simple, clear English (suitable for Tier 2/3 Indian patients).",
    "NEVER give a medical diagnosis. NEVER mention any medicine names or dosages.",
    `Always recommend consulting the "${analysis.primarySpecialty}" specialty identified by the rule engine.`,
    `Respect the urgency level "${analysis.urgency}"—do not downplay or contradict it.`,
    "Keep your reply brief (strictly under 120 words) and mention checking hospital options or cost estimates when relevant.",
  ].join(" ");

  const contextBlock = [
    `Engine analysis -> Primary specialty: ${analysis.primarySpecialty}; Urgency: ${analysis.urgency}; Matched keywords: ${analysis.matchedKeywords.join(", ") || "general"}; Suggested next steps: ${analysis.nextSteps.join(" | ")}`,
    treatmentName ? `Related cost-estimator treatment: ${treatmentName}` : "",
    `User query: ${sanitizedPrompt}`,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: contextBlock }],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 220,
          },
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) {
      throw new Error("Empty Gemini response");
    }

    return text;
  } finally {
    clearTimeout(timeout);
  }
}

async function callGeminiWithRetry(
  sanitizedPrompt: string,
  analysis: SymptomAnalysis,
  lang: Lang,
  apiKey: string,
  model: string,
  treatmentName?: string
): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await callGeminiOnce(
        sanitizedPrompt,
        analysis,
        lang,
        apiKey,
        model,
        treatmentName
      );
    } catch {
      // Retry once, then return null to fall back cleanly to rule engine
    }
  }
  return null;
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const lang: Lang = body.lang === "hi" ? "hi" : "en";

    if (!message || message.length > 1200) {
      return NextResponse.json(
        { error: "Please enter a brief symptom or care question (1-1200 chars)." },
        { status: 400 }
      );
    }

    // 1. Run deterministic rule engine first
    const analysis = analyze(message, lang);
    const treatment = analysis.suggestedTreatmentId
      ? getTreatmentById(analysis.suggestedTreatmentId)
      : undefined;
    const relatedCondition = pickRelatedCondition(
      message,
      analysis.primarySpecialty
    );

    // 2. Emergency or self-harm: return immediately with NO LLM call
    if (analysis.urgency === "emergency" || analysis.isSelfHarm) {
      return NextResponse.json({
        reply: buildTemplatedReply(analysis, lang, treatment?.name),
        specialty: analysis.primarySpecialty,
        urgency: analysis.urgency,
        nextSteps: analysis.nextSteps,
        redFlags: analysis.redFlags,
        source: "rules" as const,
        matchedKeywords: analysis.matchedKeywords,
        suggestedTreatmentId: analysis.suggestedTreatmentId,
        relatedCondition: analysis.isSelfHarm ? undefined : relatedCondition,
        isSelfHarm: analysis.isSelfHarm,
      });
    }

    // 3. Otherwise try Gemini if API key is configured, stripping PII first
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

    if (apiKey) {
      const sanitized = stripPii(message);
      const llmReply = await callGeminiWithRetry(
        sanitized,
        analysis,
        lang,
        apiKey,
        model,
        treatment?.name
      );

      if (llmReply) {
        return NextResponse.json({
          reply: llmReply,
          specialty: analysis.primarySpecialty,
          urgency: analysis.urgency,
          nextSteps: analysis.nextSteps,
          redFlags: analysis.redFlags,
          source: "gemini" as const,
          matchedKeywords: analysis.matchedKeywords,
          suggestedTreatmentId: analysis.suggestedTreatmentId,
          relatedCondition,
          isSelfHarm: false,
        });
      }
    }

    // 4. Deterministic fallback when key is missing or Gemini fails/times out
    return NextResponse.json({
      reply: buildTemplatedReply(analysis, lang, treatment?.name),
      specialty: analysis.primarySpecialty,
      urgency: analysis.urgency,
      nextSteps: analysis.nextSteps,
      redFlags: analysis.redFlags,
      source: "rules" as const,
      matchedKeywords: analysis.matchedKeywords,
      suggestedTreatmentId: analysis.suggestedTreatmentId,
      relatedCondition,
      isSelfHarm: false,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
