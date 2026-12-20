/**
 * Comprehensive verification for the SehatSaarthi Fundamental AI Conversation Redesign:
 * - Natural intent classification before medical triage (greetings, emotion, slang, general info, cost)
 * - Automatic script & language detection (English, Devanagari Hindi, Roman Hinglish + neutral follow-up continuity)
 * - Multi-turn context retention, lateral refinements, corrections, and topic shifts
 * - Cumulative split-turn emergency safety & genuine vs slang self-harm separation
 * - Concise sample conversation transcripts printed for verification
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { analyzeConversation } from "../symptomEngine";
import { planConversationTurn } from "../assistant/conversationManager";
import { buildRuleFallbackResponse } from "../assistant/fallbackResponder";
import { validateGeminiDraft } from "../assistant/responseValidator";
import type { ConversationState } from "../assistant/types";

function stepConversation(
  historyUserTexts: string[],
  userText: string,
  priorState?: ConversationState
) {
  const safety = analyzeConversation(
    historyUserTexts,
    userText,
    "en",
    undefined,
    priorState?.facts,
    {
      preferredReplyLang: priorState?.preferredReplyLang,
      lastQuestionTopic: priorState?.lastQuestionTopic,
    }
  );
  const plan = planConversationTurn(safety, priorState);
  const response = buildRuleFallbackResponse({ safety, plan });
  return { safety, plan, response };
}

function runAllRedesignTests() {
  // 1. Casual greeting -> NO medical intake, NO clinical cards
  const greet = stepConversation([], "Hey, how are you?");
  assert.equal(greet.response.intent, "casual_greeting");
  assert.equal(greet.response.assistantAction, "conversational_reply");
  assert.equal(greet.response.showClinicalCards, false);
  assert.equal(greet.response.replyLang, "en");

  const greetHi = stepConversation([], "नमस्ते कैसे हैं?");
  assert.equal(greetHi.response.intent, "casual_greeting");
  assert.equal(greetHi.response.replyLang, "hi");
  assert.equal(greetHi.response.showClinicalCards, false);

  // 2. Emotional expression -> empathetic response, NO immediate specialty assignment
  const tension = stepConversation([], "Mere ko bahut tension ho rahi hai.");
  assert.equal(tension.response.intent, "emotional_expression");
  assert.equal(tension.response.assistantAction, "empathy_check");
  assert.equal(tension.response.showClinicalCards, false);
  assert.equal(tension.response.replyLang, "hinglish");

  // 3. Slang / exhaustion idiom ("I am dead yaar") -> sensitive clarification, NO false emergency/self-harm
  const slang = stepConversation([], "I am dead yaar.");
  assert.equal(slang.response.intent, "slang_or_idiom_check");
  assert.equal(slang.response.assistantAction, "empathy_check");
  assert.equal(slang.response.isSelfHarm, false);
  assert.notEqual(slang.response.urgency, "emergency");
  assert.equal(slang.response.showClinicalCards, false);
  assert.equal(slang.response.replyLang, "hinglish");

  // Real crisis must STILL trigger Tele-MANAS 14416 immediately
  const realCrisis = stepConversation([], "I want to die yaar, jeena nahi chahta");
  assert.equal(realCrisis.response.isSelfHarm, true);
  assert.equal(realCrisis.response.assistantAction, "self_harm_bypass");
  assert.ok(realCrisis.response.reply.includes("14416"));

  // 4. Ambiguous doctor question
  const docAsk = stepConversation([], "Mujhe kis doctor ko dikhana chahiye?");
  assert.equal(docAsk.response.intent, "ambiguous_navigation");
  assert.equal(docAsk.response.assistantAction, "clarify_ambiguity");
  assert.equal(docAsk.response.showClinicalCards, false);
  assert.equal(docAsk.response.replyLang, "hinglish");

  // 5. General health info question -> answer directly from /lib/data.ts, no forced questionnaire
  const infoQ = stepConversation([], "What is cataract?");
  assert.equal(infoQ.response.intent, "general_health_question");
  assert.equal(infoQ.response.assistantAction, "answer_general");
  assert.equal(infoQ.response.replyLang, "en");
  assert.equal(infoQ.response.specialty, "Ophthalmology");

  const infoHinglish = stepConversation([], "Acidity kyon hoti hai?");
  assert.equal(infoHinglish.response.intent, "general_health_question");
  assert.equal(infoHinglish.response.assistantAction, "answer_general");
  assert.equal(infoHinglish.response.replyLang, "hinglish");

  // 6. Auto-language detection across EN / Devanagari HI / mixed / typos
  const headHinglish = stepConversation([], "Mere sir me kl se bht pain h");
  assert.equal(headHinglish.response.replyLang, "hinglish");
  assert.equal(headHinglish.response.specialty, "Neurology");

  const headDeva = stepConversation([], "मेरे सिर में दर्द है।");
  assert.equal(headDeva.response.replyLang, "hi");
  assert.equal(headDeva.response.specialty, "Neurology");

  const mixedDevaEn = stepConversation([], "मुझे कल से headache और बुखार है");
  assert.equal(mixedDevaEn.response.replyLang, "hi");

  const mixedHinglishEn = stepConversation([], "Mujhe headache hai since yesterday.");
  assert.equal(mixedHinglishEn.response.replyLang, "hinglish");

  // 7. Multi-turn stomach pain -> right side -> kal se + fever (exact redesign example)
  const p1 = stepConversation([], "Mere pet mein dard hai.");
  assert.equal(p1.response.replyLang, "hinglish");
  assert.equal(p1.response.assistantAction, "ask_followup");
  assert.equal(p1.response.followUpTopic, "body_location");

  const p2 = stepConversation(
    ["Mere pet mein dard hai."],
    "Right side.",
    p1.plan.updatedState
  );
  assert.equal(
    p2.response.replyLang,
    "hinglish",
    "Neutral reply 'Right side.' must preserve active Hinglish script"
  );
  assert.ok(p2.plan.updatedState.facts.bodyLocations.includes("abdomen_right"));
  assert.equal(p2.response.assistantAction, "ask_followup");
  assert.equal(p2.response.followUpTopic, "duration");

  const p3 = stepConversation(
    ["Mere pet mein dard hai.", "Right side."],
    "Kal se, aur fever bhi hai.",
    p2.plan.updatedState
  );
  assert.equal(p3.response.assistantAction, "give_guidance");
  assert.equal(p3.response.showClinicalCards, true);
  assert.equal(p3.response.specialty, "General Surgery");
  assert.ok(p3.plan.updatedState.facts.symptoms.includes("abdominal_pain"));
  assert.ok(p3.plan.updatedState.facts.symptoms.includes("fever"));
  assert.equal(p3.plan.updatedState.facts.duration, "kal se");

  // 8. Mid-conversation correction & topic change
  const corr = stepConversation(
    ["Mere pet mein dard hai.", "Right side."],
    "Actually not right, left side mein hai.",
    p2.plan.updatedState
  );
  assert.ok(corr.plan.updatedState.facts.bodyLocations.includes("abdomen_left"));
  assert.ok(!corr.plan.updatedState.facts.bodyLocations.includes("abdomen_right"));

  const topicShift = stepConversation(
    ["Mere pet mein dard hai.", "Right side."],
    "Chhodo, mujhe cataract surgery ka cost batao",
    p2.plan.updatedState
  );
  assert.equal(topicShift.response.intent, "cost_navigation");
  assert.equal(topicShift.response.specialty, "Ophthalmology");
  assert.equal(topicShift.response.suggestedTreatmentId, "trt-08");
  assert.ok(!topicShift.plan.updatedState.facts.symptoms.includes("abdominal_pain"));

  // 9. Complete info on turn 1 -> zero unnecessary questions
  const complete = stepConversation(
    [],
    "My mother (62) has severe knee pain while walking up stairs and joint swelling for 2 weeks"
  );
  assert.equal(complete.response.assistantAction, "give_guidance");
  assert.equal(complete.response.showClinicalCards, true);
  assert.equal(complete.response.followUpQuestion, undefined);

  // 10. Split-turn emergency across casual/medical turns (never delayed)
  const e1 = stepConversation([], "seene mein thoda dard hai");
  assert.notEqual(e1.response.urgency, "emergency");

  const e2 = stepConversation(
    ["seene mein thoda dard hai"],
    "ab pasina bhi aa raha hai aur saans lene mein dikkat hai",
    e1.plan.updatedState
  );
  assert.equal(e2.response.urgency, "emergency");
  assert.equal(e2.response.assistantAction, "emergency_bypass");
  assert.ok(e2.response.reply.includes("108"));

  // 11. Mid-conversation language switch (Hinglish -> English -> Devanagari Hindi) without losing context
  const sw1 = stepConversation([], "Mere sir mein kal se pain hai.");
  assert.equal(sw1.response.replyLang, "hinglish");

  const sw2 = stepConversation(
    ["Mere sir mein kal se pain hai."],
    "Actually I prefer English now, it is mild and I have dizziness.",
    sw1.plan.updatedState
  );
  assert.equal(sw2.response.replyLang, "en");
  assert.ok(sw2.plan.updatedState.facts.symptoms.includes("headache"));
  assert.ok(sw2.plan.updatedState.facts.symptoms.includes("dizziness"));

  const sw3 = stepConversation(
    [
      "Mere sir mein kal se pain hai.",
      "Actually I prefer English now, it is mild and I have dizziness.",
    ],
    "क्या न्यूरोलॉजी डॉक्टर से मिलना सही रहेगा?",
    sw2.plan.updatedState
  );
  assert.equal(sw3.response.replyLang, "hi");
  assert.equal(sw3.response.specialty, "Neurology");

  // 12. Gemini validator accepts natural conversational_reply cleanly without false failures
  const valConv = validateGeminiDraft(
    {
      reply: "Hey! I'm doing well—how can I help you with your health questions today?",
      replyLang: "en",
      assistantAction: "conversational_reply",
      reportedSummary: [],
      unknownsAndAssumptions: [],
      specialtyReasoning: "",
    },
    greet.safety,
    greet.plan
  );
  assert.equal(valConv.valid, true);

  // 13. Verify assistant UI has NO manual reply-language selection buttons
  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "app/assistant/page.tsx"),
    "utf8"
  );
  assert.equal(pageSrc.includes("setReplyMode"), false);
  assert.equal(pageSrc.includes("replyLangOverride"), false);
  assert.ok(pageSrc.includes("extra.autoLangBadge"));

  // Print before/after conversation showcase
  console.log("\n=== AI Assistant Conversation Redesign — Transcript Verification ===\n");
  const samples = [
    ["Casual Greeting", "Hey, how are you?", greet.response],
    ["Emotional Tension", "Mere ko bahut tension ho rahi hai.", tension.response],
    ["Exhaustion Slang", "I am dead yaar.", slang.response],
    ["General Info", "What is cataract?", infoQ.response],
    ["Stomach Turn 1", "Mere pet mein dard hai.", p1.response],
    ["Stomach Turn 2 (Neutral 'Right side.')", "Right side.", p2.response],
    ["Stomach Turn 3", "Kal se, aur fever bhi hai.", p3.response],
    ["Split-Turn Emergency", "ab pasina bhi aa raha hai...", e2.response],
  ] as const;

  for (const [label, userText, resp] of samples) {
    console.log(`[${label}] (${resp.replyLang} | ${resp.intent} -> ${resp.assistantAction} | cards=${resp.showClinicalCards})`);
    console.log(`  User: ${userText}`);
    console.log(`  Assistant: ${resp.reply}\n`);
  }

  console.log("PASS: All 13 AI Assistant Conversation Redesign test groups succeeded.");
}

runAllRedesignTests();
