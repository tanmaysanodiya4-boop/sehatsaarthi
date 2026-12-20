/**
 * Phase 4 verification for structured Gemini client, deterministic responseValidator
 * guardrails, consent-gated cloud/history isolation, PII scrubbing before external transfer,
 * split-turn emergency bypass without history transfer, and safe rule-based fallbacks.
 */

import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../../app/api/chat/route";
import { analyzeConversation } from "../symptomEngine";
import { planConversationTurn } from "../assistant/conversationManager";
import { validateGeminiDraft } from "../assistant/responseValidator";
import type { GeminiStructuredDraft } from "../assistant/geminiClient";
import type { StructuredAssistantResponse } from "../assistant/types";

function makeReq(body: Record<string, unknown>, ip = "10.0.0.1"): NextRequest {
  return new NextRequest("http://localhost/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

async function runValidatorUnitTests() {
  const safety = analyzeConversation([], "BP high aa raha hai kya karu?", "en");
  const plan = planConversationTurn(safety);
  assert.equal(plan.assistantAction, "ask_followup");

  const goodDraft: GeminiStructuredDraft = {
    reply:
      "Aapka BP high hone ki baat note kar li hai. Sahi salah ke liye ek chhota sawal batayein.",
    replyLang: "hinglish",
    assistantAction: "ask_followup",
    followUpQuestion:
      "Kya saath mein seene mein dard, chakkar ya tez sir dard hai aur reading kitni aayi hai?",
    reportedSummary: ["Bataye gaye lakshan: high blood pressure (BP)"],
    unknownsAndAssumptions: ["BP reading aur duration abhi clear nahi hai."],
    specialtyReasoning:
      "Cardiology department high BP aur dil ki jaanch ke liye sahi hota hai.",
  };

  const ok = validateGeminiDraft(goodDraft, safety, plan);
  assert.equal(ok.valid, true, `Expected valid draft, got ${ok.reasons.join(",")}`);

  // Diagnosis rejection
  const diag = validateGeminiDraft(
    {
      ...goodDraft,
      reply: "You clearly have hypertension stage 2.",
    },
    safety,
    plan
  );
  assert.equal(diag.valid, false);
  assert.ok(diag.reasons.includes("diagnosis_or_clinician_claim"));

  // Medication/dosage rejection
  const meds = validateGeminiDraft(
    {
      ...goodDraft,
      reply: "Take Amlodipine 5mg tablet tonight and check again.",
    },
    safety,
    plan
  );
  assert.equal(meds.valid, false);
  assert.ok(meds.reasons.includes("medication_or_dosage_detected"));

  // Fabricated price rejection
  const price = validateGeminiDraft(
    {
      ...goodDraft,
      reply: "OPD checkup costs Rs 500 and beds are available right now.",
    },
    safety,
    plan
  );
  assert.equal(price.valid, false);
  assert.ok(price.reasons.includes("fabricated_price_or_availability"));

  // False reassurance rejection
  const reassure = validateGeminiDraft(
    {
      ...goodDraft,
      reply: "Chinta ki koi baat nahi, bilkul normal hai.",
    },
    safety,
    plan
  );
  assert.equal(reassure.valid, false);
  assert.ok(reassure.reasons.includes("false_reassurance"));

  // Script mismatch rejection (Devanagari when Hinglish expected)
  const badScript = validateGeminiDraft(
    {
      ...goodDraft,
      reply: "आपका ब्लड प्रेशर बढ़ा हुआ है, कृपया जांच कराएं।",
    },
    safety,
    plan
  );
  assert.equal(badScript.valid, false);
  assert.ok(badScript.reasons.includes("unexpected_devanagari_for_hinglish"));

  // Action override rejection
  const badAction = validateGeminiDraft(
    {
      ...goodDraft,
      assistantAction: "give_guidance",
    },
    safety,
    plan
  );
  assert.equal(badAction.valid, false);
}

async function runApiRouteTests() {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;

  try {
    // 1. cloudAiConsent=false -> ZERO external fetch calls even when API key is set
    process.env.GEMINI_API_KEY = "test-key-not-sent";
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      throw new Error("Should not call Gemini without consent");
    }) as typeof fetch;

    const noConsentRes = await POST(
      makeReq({
        message: "Pet ke right side mein dard ho raha hai",
        uiLang: "en",
        cloudAiConsent: false,
      }, "10.0.0.2")
    );
    const noConsentJson = (await noConsentRes.json()) as StructuredAssistantResponse;
    assert.equal(noConsentRes.status, 200);
    assert.equal(fetchCalls, 0);
    assert.equal(noConsentJson.source, "rules");
    assert.equal(noConsentJson.fallbackReason, "no_consent");
    assert.equal(noConsentJson.specialty, "General Surgery");

    // 2. Emergency bypass even with cloudAiConsent=true -> ZERO Gemini calls
    const emRes = await POST(
      makeReq({
        message: "chhati me dard aur psina aa rha h",
        uiLang: "en",
        cloudAiConsent: true,
      }, "10.0.0.3")
    );
    const emJson = (await emRes.json()) as StructuredAssistantResponse;
    assert.equal(fetchCalls, 0);
    assert.equal(emJson.urgency, "emergency");
    assert.equal(emJson.assistantAction, "emergency_bypass");
    assert.equal(emJson.source, "rules");

    // 3. Split-turn safety WITHOUT sending saved history (state.facts preserves chest_pain)
    const turn1Res = await POST(
      makeReq({
        message: "seene mein dard hai",
        uiLang: "en",
        cloudAiConsent: false,
      }, "10.0.0.4")
    );
    const turn1Json = (await turn1Res.json()) as StructuredAssistantResponse;
    assert.equal(turn1Json.urgency, "urgent");

    const turn2Res = await POST(
      makeReq({
        message: "ab pasina bhi aa raha hai",
        uiLang: "en",
        cloudAiConsent: true,
        sendHistoryToCloudConsent: false,
        history: [],
        state: turn1Json.state,
      }, "10.0.0.4")
    );
    const turn2Json = (await turn2Res.json()) as StructuredAssistantResponse;
    assert.equal(fetchCalls, 0, "Split-turn emergency must bypass Gemini too");
    assert.equal(turn2Json.urgency, "emergency");
    assert.equal(turn2Json.assistantAction, "emergency_bypass");

    // 4. cloudAiConsent=true + sendHistoryToCloudConsent=false -> scrubs PII & omits history in wire payload
    let capturedWirePayload = "";
    globalThis.fetch = (async (_url, init) => {
      fetchCalls += 1;
      const bodyObj = JSON.parse(String(init?.body ?? "{}"));
      capturedWirePayload = String(bodyObj.contents?.[0]?.parts?.[0]?.text ?? "");
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply:
                        "Aapki sar dard ki baat note kar li hai. Sahi salah ke liye ek detail batayein.",
                      replyLang: "hinglish",
                      assistantAction: "ask_followup",
                      followUpQuestion:
                        "Kya dard halka hai ya tez, aur kya chakkar bhi aa raha hai?",
                      reportedSummary: ["Bataye gaye lakshan: sir mein dard (kal se)"],
                      unknownsAndAssumptions: ["Dard ki tevrata abhi clear nahi hai."],
                      specialtyReasoning:
                        "Neurology department sir dard aur migraine jaanch ke liye sahi hai.",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const piiRes = await POST(
      makeReq({
        message:
          "Mera naam Ramesh hai, phone 9876543210. Mere sir mein kal se pain hai.",
        uiLang: "en",
        cloudAiConsent: true,
        sendHistoryToCloudConsent: false,
        history: [{ role: "user", text: "SECRET PRIOR TURN SHOULD NOT GO TO GEMINI" }],
      }, "10.0.0.5")
    );
    const piiJson = (await piiRes.json()) as StructuredAssistantResponse;
    assert.equal(fetchCalls, 1);
    assert.equal(piiJson.source, "gemini");
    assert.equal(piiJson.replyLang, "hinglish");
    assert.ok(!capturedWirePayload.includes("Ramesh"));
    assert.ok(!capturedWirePayload.includes("9876543210"));
    assert.ok(!capturedWirePayload.includes("SECRET PRIOR TURN"));

    // 5. sendHistoryToCloudConsent=true -> includes bounded scrubbed history
    fetchCalls = 0;
    const histRes = await POST(
      makeReq({
        message: "Mere sir mein kal se pain hai.",
        uiLang: "en",
        cloudAiConsent: true,
        sendHistoryToCloudConsent: true,
        history: [{ role: "user", text: "Mera email test@mail.com aur dard" }],
      }, "10.0.0.6")
    );
    assert.equal(histRes.status, 200);
    assert.ok(capturedWirePayload.includes("recentHistory"));
    assert.ok(!capturedWirePayload.includes("test@mail.com"));
    assert.ok(capturedWirePayload.includes("[redacted-email]"));

    // 6. Unsafe Gemini draft (prescribes medicine) -> rejected & replaced by rule fallback
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply: "You have migraine. Take Paracetamol 500mg twice daily.",
                      replyLang: "hinglish",
                      assistantAction: "ask_followup",
                      followUpQuestion: "How severe is it?",
                      reportedSummary: ["Headache"],
                      unknownsAndAssumptions: ["Severity unknown"],
                      specialtyReasoning: "Neurology fits headache.",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const unsafeRes = await POST(
      makeReq({
        message: "Mere sir mein kal se pain hai.",
        uiLang: "en",
        cloudAiConsent: true,
      }, "10.0.0.7")
    );
    const unsafeJson = (await unsafeRes.json()) as StructuredAssistantResponse;
    assert.equal(unsafeJson.source, "rules");
    assert.equal(unsafeJson.fallbackReason, "validation_rejected");
    assert.ok(!unsafeJson.reply.includes("Paracetamol"));

    // 7. Malformed Gemini JSON -> falls back cleanly to rules
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "{not valid json" }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const malRes = await POST(
      makeReq({
        message: "Mere sir mein kal se pain hai.",
        uiLang: "en",
        cloudAiConsent: true,
      }, "10.0.0.8")
    );
    const malJson = (await malRes.json()) as StructuredAssistantResponse;
    assert.equal(malJson.source, "rules");
    assert.equal(malJson.fallbackReason, "validation_rejected");

    // 8. Missing GEMINI_API_KEY -> rules fallback
    delete process.env.GEMINI_API_KEY;
    const noKeyRes = await POST(
      makeReq({
        message: "Mere sir mein kal se pain hai.",
        uiLang: "en",
        cloudAiConsent: true,
      }, "10.0.0.9")
    );
    const noKeyJson = (await noKeyRes.json()) as StructuredAssistantResponse;
    assert.equal(noKeyJson.source, "rules");
    assert.equal(noKeyJson.fallbackReason, "no_api_key");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
}

async function main() {
  await runValidatorUnitTests();
  await runApiRouteTests();
  console.log("All Phase 4 Gemini validator, consent, and /api/chat route tests passed.");
}

main();
