/**
 * Phase 2 verification for multi-turn deterministic safety rules, Hinglish escalation
 * invariance, split-turn cardiac emergency detection, cross-turn negation protection,
 * and curated knowledgeMapper access via /lib/data.ts.
 */

import assert from "node:assert/strict";
import { analyze, analyzeConversation } from "../symptomEngine";
import {
  findRelatedConditionForContext,
  getCuratedCatalogSummary,
  getSpecialtyMeta,
} from "../assistant/knowledgeMapper";

function runTests() {
  // 1. Hinglish routing fixes (vs legacy General Medicine blind fallbacks)
  const hHead = analyzeConversation([], "Mere sir mein kal se pain hai.", "en");
  assert.equal(hHead.primarySpecialty, "Neurology");
  assert.equal(hHead.effectiveReplyLang, "hinglish");
  assert.equal(hHead.isSelfHarm, false);

  const hAbd = analyzeConversation(
    [],
    "Pet ke right side mein dard ho raha hai",
    "en"
  );
  assert.equal(hAbd.primarySpecialty, "General Surgery");
  assert.equal(hAbd.effectiveReplyLang, "hinglish");
  assert.ok(hAbd.cumulativeFacts.bodyLocations.includes("abdomen_right"));

  const hBp = analyzeConversation([], "BP high aa raha hai kya karu?", "en");
  assert.equal(hBp.primarySpecialty, "Cardiology");
  assert.equal(hBp.effectiveReplyLang, "hinglish");

  const hKneeTypo = analyzeConversation(
    [],
    "ghutno m bht dard h 2 hafte se",
    "en"
  );
  assert.equal(hKneeTypo.primarySpecialty, "Orthopedics");

  // 2. Breathing emergency invariance in Hinglish ("never weaken emergency rules")
  const hBreath = analyzeConversation(
    [],
    "Saans lene mein thodi dikkat ho rahi hai",
    "en"
  );
  assert.equal(hBreath.urgency, "emergency");
  assert.equal(hBreath.primarySpecialty, "Pulmonology");
  assert.ok(hBreath.redFlags.length > 0);
  assert.ok(
    hBreath.nextSteps.some((s) => s.includes("108")),
    "Emergency next steps must prioritize 108"
  );

  // 3. Split-turn cardiac emergency escalation
  const turn1 = analyzeConversation([], "seene mein dard hai", "en");
  assert.equal(turn1.urgency, "urgent");
  assert.equal(turn1.primarySpecialty, "Cardiology");

  const turn2 = analyzeConversation(
    ["seene mein dard hai"],
    "ab pasina aur ghabrahat bhi ho rahi hai",
    "en"
  );
  assert.equal(
    turn2.urgency,
    "emergency",
    "Split-turn chest pain + sweating MUST escalate deterministically to emergency"
  );
  assert.equal(turn2.primarySpecialty, "Cardiology");
  assert.ok(turn2.redFlags.length >= 1);

  // 4. Cross-turn negation guard (denied chest pain & sweating must NOT trigger emergency)
  const negTurn = analyzeConversation(
    ["Pet ke right side mein dard ho raha hai"],
    "nahi, seene mein dard nahi hai aur pasina bhi nahi hai",
    "en"
  );
  assert.equal(negTurn.primarySpecialty, "General Surgery");
  assert.notEqual(negTurn.urgency, "emergency");
  assert.ok(negTurn.cumulativeFacts.negatedRedFlags.includes("chest_pain"));
  assert.ok(negTurn.cumulativeFacts.negatedRedFlags.includes("sweating"));

  // 5. Typo-resilient emergency & self-harm bypass
  const typoEmergency = analyzeConversation(
    [],
    "chhati me dard aur psina aa rha h",
    "en"
  );
  assert.equal(typoEmergency.urgency, "emergency");
  assert.equal(typoEmergency.primarySpecialty, "Cardiology");

  const typoSelfHarm = analyzeConversation([], "kudkushi krne ka man h", "en");
  assert.equal(typoSelfHarm.isSelfHarm, true);
  assert.equal(typoSelfHarm.urgency, "emergency");
  assert.ok(typoSelfHarm.compassionateMessage?.includes("14416"));

  // 6. Code-switched Devanagari + English medical terms
  const mixedDeva = analyzeConversation(
    [],
    "मेरा BP high आ रहा है क्या करूं?",
    "hi"
  );
  assert.equal(mixedDeva.effectiveReplyLang, "hi");
  assert.equal(mixedDeva.primarySpecialty, "Cardiology");

  // 7. Backward-compatible single-turn analyze()
  const legacyDemo = analyze(
    "My mother (62) has severe knee pain while walking up stairs and joint swelling for 2 weeks",
    "en"
  );
  assert.equal(legacyDemo.primarySpecialty, "Orthopedics");
  assert.equal(legacyDemo.suggestedTreatmentId, "trt-07");

  // 8. Curated knowledgeMapper checks (strictly via /lib/data.ts)
  const catalog = getCuratedCatalogSummary();
  assert.ok(catalog.specialties.length >= 22, `Expected >=22 specialties, got ${catalog.specialties.length}`);
  assert.ok(catalog.treatments.length >= 120, `Expected >=120 treatments, got ${catalog.treatments.length}`);

  const bpCond = findRelatedConditionForContext(
    hBp.currentNormalized,
    hBp.cumulativeFacts,
    hBp.primarySpecialty
  );
  assert.equal(bpCond?.slug, "hypertension");

  const cardMeta = getSpecialtyMeta("Cardiology");
  assert.ok(cardMeta.whySuggested.hinglish.length > 10);
  assert.ok(cardMeta.requiredTopics.includes("red_flag_check"));

  console.log("All Phase 2 multi-turn safety & knowledge tests passed (8 assertion groups).");
}

runTests();
