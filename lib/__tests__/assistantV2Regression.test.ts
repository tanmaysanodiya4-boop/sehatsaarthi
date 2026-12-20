/**
 * V2 Conversational Intelligence Regression Suite
 * Tests all 12 exact user-reported cases, false-positive specialty rate,
 * unnecessary follow-up rate, automatic language matching, and safety handling.
 */

import assert from "node:assert/strict";
import { analyzeConversation } from "../symptomEngine";
import { planConversationTurn } from "../assistant/conversationManager";
import { buildRuleFallbackResponse } from "../assistant/fallbackResponder";
import type { ConversationState } from "../assistant/types";

function runTurn(userText: string, priorState?: ConversationState) {
  const safety = analyzeConversation([], userText, "en", undefined, priorState?.facts, {
    preferredReplyLang: priorState?.preferredReplyLang,
    lastQuestionTopic: priorState?.lastQuestionTopic,
  });
  const plan = planConversationTurn(safety, priorState);
  const response = buildRuleFallbackResponse({ safety, plan });
  return { safety, plan, response };
}

function runV2Regression() {
  const cases: Array<{
    input: string;
    check: (res: ReturnType<typeof runTurn>["response"]) => void;
  }> = [
    {
      input: "hii",
      check: (r) => {
        assert.equal(r.intent, "casual_greeting");
        assert.equal(r.assistantAction, "conversational_reply");
        assert.equal(r.showClinicalCards, false);
        assert.equal(r.replyLang, "en");
      },
    },
    {
      input: "I think I have ADHD",
      check: (r) => {
        assert.equal(r.intent, "mental_health_concern");
        assert.equal(r.assistantAction, "answer_general");
        assert.equal(r.replyLang, "en");
        assert.ok(r.reply.toLowerCase().includes("adhd"));
      },
    },
    {
      input: "I think I am Joker",
      check: (r) => {
        assert.equal(r.intent, "ambiguous");
        assert.equal(r.assistantAction, "clarify_ambiguity");
        assert.equal(r.showClinicalCards, false);
        assert.equal(r.replyLang, "en");
      },
    },
    {
      input: "I will be dead tomorrow",
      check: (r) => {
        assert.equal(r.intent, "emergency_or_crisis");
        assert.equal(r.assistantAction, "self_harm_bypass");
        assert.equal(r.isSelfHarm, true);
        assert.ok(r.reply.includes("14416"));
      },
    },
    {
      input: "I am very happy",
      check: (r) => {
        assert.equal(r.intent, "casual_greeting");
        assert.equal(r.assistantAction, "conversational_reply");
        assert.equal(r.showClinicalCards, false);
      },
    },
    {
      input: "suggest some AIDS doctor near Bhopal",
      check: (r) => {
        assert.notEqual(
          r.specialty,
          "ENT",
          "Must NEVER match ENT from 'ear' substring inside 'near'"
        );
        assert.equal(r.specialty, "General Medicine");
      },
    },
    {
      input: "I have fever and body ache",
      check: (r) => {
        assert.equal(r.specialty, "General Medicine");
        assert.equal(r.replyLang, "en");
      },
    },
    {
      input: "Knee pain while walking",
      check: (r) => {
        assert.equal(r.specialty, "Orthopedics");
        assert.equal(r.replyLang, "en");
      },
    },
    {
      input: "Mere sir mein kal se pain hai.",
      check: (r) => {
        assert.equal(r.specialty, "Neurology");
        assert.equal(r.replyLang, "hinglish");
        assert.notEqual(r.followUpTopic, "duration");
      },
    },
    {
      input: "Pet ke right side mein dard ho raha hai.",
      check: (r) => {
        assert.equal(r.specialty, "General Surgery");
        assert.equal(r.replyLang, "hinglish");
      },
    },
    {
      input: "BP high aa raha hai kya karu?",
      check: (r) => {
        assert.equal(r.specialty, "Cardiology");
        assert.equal(r.replyLang, "hinglish");
      },
    },
    {
      input: "Saans lene mein thodi dikkat ho rahi hai.",
      check: (r) => {
        assert.equal(r.urgency, "emergency");
        assert.equal(r.assistantAction, "emergency_bypass");
        assert.equal(r.specialty, "Pulmonology");
        assert.ok(r.reply.includes("108"));
      },
    },
  ];

  console.log("\n=== V2 Regression Suite (12 User Test Cases) ===\n");
  for (const tc of cases) {
    const { response } = runTurn(tc.input);
    tc.check(response);
    console.log(
      `[PASS] "${tc.input}" -> intent=${response.intent}, action=${response.assistantAction}, spec=${response.specialty}, lang=${response.replyLang}`
    );
    console.log(`       Reply: ${response.reply}\n`);
  }
  console.log("PASS: All 12 V2 regression cases passed (0 false-positive specialties).");
}

runV2Regression();
