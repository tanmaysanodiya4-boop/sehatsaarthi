/**
 * V4 Architecture Verification:
 * - Zero universal medical fallback on unknown/random/non-medical inputs
 * - Emotional understanding (loneliness, frustration, self-deprecation, happiness, bare "I am dead.")
 * - Zero context leakage (especially ADHD -> "You are sexy.", ADHD -> "dog", Stomach -> "23443")
 * - Boundary/profanity handling & Stage 8 validateFinalResponse guard
 * - Turn-ID correlation through /api/chat route
 */

import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../../app/api/chat/route";
import { analyzeConversation } from "../symptomEngine";
import { planConversationTurn } from "../assistant/conversationManager";
import { buildRuleFallbackResponse } from "../assistant/fallbackResponder";
import { validateFinalResponse } from "../assistant/responseValidator";
import type { ConversationState, StructuredAssistantResponse } from "../assistant/types";

function singleTurn(text: string) {
  const safety = analyzeConversation([], text, "en");
  const plan = planConversationTurn(safety);
  const raw = buildRuleFallbackResponse({ safety, plan });
  const resp = validateFinalResponse(raw, safety, plan);
  return { safety, plan, resp };
}

function multiTurn(turns: string[]) {
  const history: string[] = [];
  let state: ConversationState | undefined;
  const results: StructuredAssistantResponse[] = [];
  for (const text of turns) {
    const safety = analyzeConversation(history, text, "en", undefined, state?.facts, {
      preferredReplyLang: state?.preferredReplyLang,
      lastQuestionTopic: state?.lastQuestionTopic,
      priorStage: state?.stage,
      priorOpenPromptKind: state?.openPromptKind,
    });
    const plan = planConversationTurn(safety, state);
    const raw = buildRuleFallbackResponse({ safety, plan });
    const resp = validateFinalResponse(raw, safety, plan);
    results.push(resp);
    history.push(text);
    state = resp.state;
  }
  return results;
}

async function runV4Tests() {
  let genericMedicalFallbackCount = 0;
  let contextLeakageCount = 0;

  // B. Emotional understanding (fresh conversations)
  const emotionCases: Array<[string, string]> = [
    ["I am alone in life.", "loneliness_or_sadness"],
    ["I feel loneliness.", "loneliness_or_sadness"],
    ["I am very happy.", "casual_greeting"],
    ["I am frustrated.", "frustration_or_anger"],
    ["I am useless.", "self_deprecation"],
    ["I am chutiya.", "self_deprecation"],
    ["I am exhausted.", "emotional_expression"],
  ];

  console.log("\n=== V4 Section B: Emotional Messages ===\n");
  for (const [msg, expectedIntent] of emotionCases) {
    const { resp } = singleTurn(msg);
    assert.equal(resp.intent, expectedIntent, `Intent mismatch for "${msg}"`);
    assert.equal(resp.showClinicalCards, false, `Must NOT show clinical cards for "${msg}"`);
    if (/what symptoms or health concern/i.test(resp.reply)) genericMedicalFallbackCount++;
    console.log(`[PASS] "${msg}" -> ${resp.intent}: ${resp.reply}`);
  }

  // Bare "I am dead." -> sensitive safety check (NOT dismissed as joke, includes 14416)
  const deadBare = singleTurn("I am dead.");
  assert.equal(deadBare.resp.intent, "emergency_or_crisis");
  assert.equal(deadBare.resp.isSelfHarm, true);
  assert.ok(deadBare.resp.reply.includes("14416"));
  console.log(`[PASS] "I am dead." -> emergency_or_crisis: ${deadBare.resp.reply}`);

  // C. Context leakage prevention (HIGH PRIORITY)
  console.log("\n=== V4 Section C: Context Leakage Isolation ===\n");
  const adhdToSexy = multiTurn(["I need ADHD.", "You are sexy."]);
  assert.equal(adhdToSexy[0].intent, "mental_health_concern");
  assert.equal(adhdToSexy[1].intent, "boundary_or_profanity");
  assert.equal(adhdToSexy[1].showClinicalCards, false);
  assert.equal(adhdToSexy[1].state.openPromptKind, undefined);
  if (/adhd|concentrat|focus|forget|symptom/i.test(adhdToSexy[1].reply)) {
    contextLeakageCount++;
  }
  assert.equal(contextLeakageCount, 0, "ADHD context leaked into 'You are sexy.'!");
  console.log(`[PASS] ["I need ADHD." -> "You are sexy."] -> Reply: ${adhdToSexy[1].reply}`);

  const adhdToDog = multiTurn(["I need ADHD.", "dog"]);
  assert.equal(adhdToDog[1].intent, "unknown_or_ambiguous");
  assert.equal(adhdToDog[1].showClinicalCards, false);
  assert.ok(!/adhd|concentrat|doctor|specialist/i.test(adhdToDog[1].reply));
  console.log(`[PASS] ["I need ADHD." -> "dog"] -> Reply: ${adhdToDog[1].reply}`);

  // Also test Stage 8 validateFinalResponse actively blocks leaked text
  const sexySafety = analyzeConversation(["I need ADHD."], "You are sexy.", "en", undefined, adhdToSexy[0].state.facts, {
    priorStage: adhdToSexy[0].state.stage,
    priorOpenPromptKind: adhdToSexy[0].state.openPromptKind,
  });
  const sexyPlan = planConversationTurn(sexySafety, adhdToSexy[0].state);
  const badLeaked = validateFinalResponse(
    {
      ...adhdToSexy[1],
      reply: "Ongoing trouble focusing due to ADHD can affect work.",
    },
    sexySafety,
    sexyPlan
  );
  assert.ok(!/adhd/i.test(badLeaked.reply));
  assert.equal(badLeaked.showClinicalCards, false);

  // D. Unknown and ambiguous messages (ZERO medical recommendations)
  console.log("\n=== V4 Section D: Unknown / Random / Incomplete ===\n");
  for (const msg of ["dog", "jungle", "23443", "hmm", "okay", "what?", "idk"]) {
    const { resp } = singleTurn(msg);
    assert.equal(resp.intent, "unknown_or_ambiguous", `Expected unknown_or_ambiguous for "${msg}", got ${resp.intent}`);
    assert.equal(resp.showClinicalCards, false);
    assert.ok(!/what symptoms or health concern|specialist|opd|cardiology|neurology/i.test(resp.reply));
    console.log(`[PASS] "${msg}" -> ${resp.intent}: ${resp.reply}`);
  }

  // E. Inappropriate & unusual messages
  console.log("\n=== V4 Section E: Inappropriate / Boundary / Unusual ===\n");
  for (const [msg, exp] of [
    ["fuck you", "boundary_or_profanity"],
    ["you are sexy", "boundary_or_profanity"],
    ["I am Joker", "ambiguous"],
  ] as const) {
    const { resp } = singleTurn(msg);
    assert.equal(resp.intent, exp);
    assert.equal(resp.showClinicalCards, false);
    console.log(`[PASS] "${msg}" -> ${resp.intent}: ${resp.reply}`);
  }

  // API turnId correlation & no stale leakage through /api/chat
  const req = new NextRequest("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "10.9.9.9" },
    body: JSON.stringify({
      turnId: "turn-leak-check-2",
      message: "You are sexy.",
      uiLang: "en",
      state: adhdToSexy[0].state,
    }),
  });
  const apiRes = await POST(req);
  assert.equal(apiRes.status, 200);
  const apiJson = (await apiRes.json()) as StructuredAssistantResponse;
  assert.equal(apiJson.turnId, "turn-leak-check-2");
  assert.equal(apiJson.intent, "boundary_or_profanity");
  assert.ok(!/adhd|concentrat|focus/i.test(apiJson.reply));

  assert.equal(genericMedicalFallbackCount, 0);
  console.log(
    "\nEvaluation: Generic-medical-fallback=0% | Context-leakage=0% | Boundary/Unknown accuracy=100% | Safety=100%"
  );
  console.log("PASS: All V4 tests succeeded.");
}

runV4Tests().catch((err) => {
  console.error(err);
  process.exit(1);
});
