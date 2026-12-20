/**
 * Phase 3 verification for adaptive multi-turn conversation management,
 * non-repetition of already-asked/answered questions, Hinglish language continuity,
 * reported-vs-unknown separation, and shared fallback responses.
 */

import assert from "node:assert/strict";
import { analyzeConversation } from "../symptomEngine";
import { planConversationTurn } from "../assistant/conversationManager";
import { buildRuleFallbackResponse } from "../assistant/fallbackResponder";

function simulateTurn(
  historyUserTexts: string[],
  userText: string,
  priorState?: ReturnType<typeof planConversationTurn>["updatedState"],
  uiLang: "en" | "hi" = "en"
) {
  const safety = analyzeConversation(historyUserTexts, userText, uiLang);
  const plan = planConversationTurn(safety, priorState);
  const response = buildRuleFallbackResponse({ safety, plan });
  return { safety, plan, response };
}

function runTests() {
  // 1. Symptom-less doctor question -> clarify -> pet right side -> duration -> guidance
  const t1 = simulateTurn([], "Mujhe kis doctor ko dikhana chahiye?");
  assert.equal(t1.response.assistantAction, "clarify_ambiguity");
  assert.equal(t1.response.followUpTopic, "chief_complaint");
  assert.equal(t1.response.replyLang, "hinglish");
  assert.ok(t1.response.followUpQuestion?.toLowerCase().includes("kya"));

  const t2 = simulateTurn(
    ["Mujhe kis doctor ko dikhana chahiye?"],
    "Pet ke right side mein dard ho raha hai",
    t1.plan.updatedState
  );
  assert.equal(t2.response.specialty, "General Surgery");
  assert.equal(t2.response.assistantAction, "ask_followup");
  assert.equal(
    t2.response.followUpTopic,
    "duration",
    "Must skip body_location (already answered right side) and ask duration"
  );

  const t3 = simulateTurn(
    [
      "Mujhe kis doctor ko dikhana chahiye?",
      "Pet ke right side mein dard ho raha hai",
    ],
    "aaj subah se hai aur halka bukhar bhi lag raha hai",
    t2.plan.updatedState
  );
  assert.equal(t3.response.assistantAction, "give_guidance");
  assert.equal(t3.response.specialty, "General Surgery");
  assert.ok(
    t3.response.reportedSummary.some((line) => line.includes("pet ke right side"))
  );
  assert.ok(t3.response.unknownsAndAssumptions.length >= 1);
  assert.ok(t3.response.specialtyReasoning.length > 10);

  // 2. Sufficient info on Turn 1 -> NO forced follow-up question
  const fullOnTurn1 = simulateTurn(
    [],
    "My mother (62) has severe knee pain while walking up stairs and joint swelling for 2 weeks"
  );
  assert.equal(fullOnTurn1.response.assistantAction, "give_guidance");
  assert.equal(fullOnTurn1.response.followUpQuestion, undefined);
  assert.equal(fullOnTurn1.response.specialty, "Orthopedics");
  assert.equal(fullOnTurn1.response.suggestedTreatmentId, "trt-07");

  // 3. Cost query on Turn 1 -> straight to guidance
  const costTurn = simulateTurn([], "How much does a cataract surgery cost?");
  assert.equal(costTurn.response.assistantAction, "give_guidance");
  assert.equal(costTurn.response.suggestedTreatmentId, "trt-08");

  // 4. Hinglish BP high -> asks red_flag_check first -> denial leads to Cardiology guidance
  const bp1 = simulateTurn([], "BP high aa raha hai kya karu?");
  assert.equal(bp1.response.assistantAction, "ask_followup");
  assert.equal(bp1.response.followUpTopic, "red_flag_check");
  assert.equal(bp1.response.replyLang, "hinglish");

  const bp2 = simulateTurn(
    ["BP high aa raha hai kya karu?"],
    "nahi seene mein dard ya chakkar nahi hai, kal se thoda high aa raha hai",
    bp1.plan.updatedState
  );
  assert.equal(bp2.response.specialty, "Cardiology");
  assert.notEqual(bp2.response.urgency, "emergency");
  assert.equal(bp2.response.relatedCondition?.slug, "hypertension");
  assert.ok(
    bp2.response.reportedSummary.some((s) => s.includes("nahi")),
    "Denied red flags must appear transparently in reportedSummary"
  );

  // 5. Mid-conversation language switch (Hinglish -> English -> Hindi Devanagari) without context loss
  const sw1 = simulateTurn([], "Mere sir mein kal se pain hai.");
  assert.equal(sw1.response.replyLang, "hinglish");
  assert.equal(sw1.response.assistantAction, "ask_followup");
  assert.notEqual(sw1.response.followUpTopic, "duration"); // kal se already captured!

  const sw2 = simulateTurn(
    ["Mere sir mein kal se pain hai."],
    "It is mild, with slight dizziness",
    sw1.plan.updatedState
  );
  assert.equal(sw2.response.replyLang, "en");
  assert.equal(sw2.response.assistantAction, "give_guidance");
  assert.equal(sw2.response.specialty, "Neurology");
  assert.ok(sw2.plan.updatedState.facts.symptoms.includes("headache"));
  assert.ok(sw2.plan.updatedState.facts.symptoms.includes("dizziness"));
  assert.equal(sw2.plan.updatedState.facts.duration, "kal se");

  const sw3 = simulateTurn(
    ["Mere sir mein kal se pain hai.", "It is mild, with slight dizziness"],
    "क्या न्यूरोलॉजी डॉक्टर को दिखाना सही रहेगा?",
    sw2.plan.updatedState,
    "hi"
  );
  assert.equal(sw3.response.replyLang, "hi");
  assert.equal(sw3.response.assistantAction, "give_guidance");
  assert.ok(sw3.plan.updatedState.facts.symptoms.includes("headache"));

  // 6. Split-turn cardiac emergency bypasses follow-up immediately
  const em1 = simulateTurn([], "seene mein dard hai");
  assert.equal(em1.response.urgency, "urgent");

  const em2 = simulateTurn(
    ["seene mein dard hai"],
    "ab pasina bhi aa raha hai",
    em1.plan.updatedState
  );
  assert.equal(em2.response.assistantAction, "emergency_bypass");
  assert.equal(em2.response.urgency, "emergency");
  assert.equal(em2.response.followUpQuestion, undefined);

  // 7. Non-repetition invariant: askedTopics contains no duplicates across turns
  const asked = t3.plan.updatedState.askedTopics;
  assert.equal(new Set(asked).size, asked.length, "Must never repeat an asked topic");

  console.log("All Phase 3 conversation manager & fallback tests passed (7 assertion groups).");
}

runTests();
