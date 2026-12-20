/**
 * Phase 1 unit verification for PII scrubbing, original-text preservation,
 * Hinglish normalization/typo tolerance, clause-level negation, and slot extraction.
 */

import assert from "node:assert/strict";
import { scrubHistoryForCloud, scrubPii } from "../assistant/piiScrubber";
import {
  detectReplyLanguage,
  extractFactsFromNormalized,
  normalizeMessage,
} from "../assistant/hinglishNormalizer";

function runTests() {
  // 1. Original text preservation & script detection
  const ex1 = normalizeMessage("Mere sir mein kal se pain hai.");
  assert.equal(ex1.originalText, "Mere sir mein kal se pain hai.");
  assert.equal(ex1.detectedScript, "hinglish");
  assert.equal(ex1.hasEnglishMedicalTerms, true);
  assert.equal(ex1.hasRomanHindiSignals, true);

  const f1 = extractFactsFromNormalized(ex1);
  assert.ok(f1.symptoms.includes("headache"), "Expected headache extracted");
  assert.equal(f1.duration, "kal se");

  // 2. Mild Hinglish breathing cue & qualifiers
  const ex2 = normalizeMessage("Saans lene mein thodi dikkat ho rahi hai");
  assert.equal(ex2.detectedScript, "hinglish");
  const f2 = extractFactsFromNormalized(ex2);
  assert.ok(
    f2.symptoms.includes("breathing_difficulty"),
    "Expected breathing_difficulty"
  );
  assert.equal(f2.severity, "mild");
  assert.ok(f2.qualifiers.includes("mild/thoda"));

  // 3. Separated body-part + pain phrasing ("Pet ke right side mein dard")
  const ex3 = normalizeMessage("Pet ke right side mein dard ho raha hai");
  assert.equal(ex3.detectedScript, "hinglish");
  const f3 = extractFactsFromNormalized(ex3);
  assert.ok(
    f3.symptoms.includes("abdominal_pain"),
    "Expected abdominal_pain across words"
  );
  assert.ok(
    f3.bodyLocations.includes("abdomen_right"),
    "Expected right-side abdomen location"
  );

  // 4. Hinglish BP query + hospital/guidance cue
  const ex4 = normalizeMessage("BP high aa raha hai kya karu?");
  assert.equal(ex4.detectedScript, "hinglish");
  const f4 = extractFactsFromNormalized(ex4);
  assert.ok(f4.symptoms.includes("high_bp"), "Expected high_bp extracted");

  // 5. Symptom-less doctor navigation query
  const ex5 = normalizeMessage("Mujhe kis doctor ko dikhana chahiye?");
  assert.equal(ex5.detectedScript, "hinglish");
  const f5 = extractFactsFromNormalized(ex5);
  assert.equal(f5.symptoms.length, 0);
  assert.equal(f5.hospitalQueryRequested, true);

  // 6. Code-switched Devanagari + English vitals
  const langMixedHi = detectReplyLanguage("मेरा BP high आ रहा है क्या करूं?");
  assert.equal(langMixedHi.script, "hi");

  const exEn = normalizeMessage("Severe chest pain with sweating since morning");
  assert.equal(exEn.detectedScript, "en");
  const fEn = extractFactsFromNormalized(exEn);
  assert.ok(fEn.symptoms.includes("chest_pain"));
  assert.ok(fEn.symptoms.includes("sweating"));
  assert.equal(fEn.severity, "severe");

  // 7. Heavy SMS shorthand & phonetic typos
  const exTypo = normalizeMessage(
    "ghutno m bht drd h 2 hafte se, peshab m jalan nhi h"
  );
  const fTypo = extractFactsFromNormalized(
    normalizeMessage("ghutno m bht dard h 2 hafte se, peshab m jalan nhi h")
  );
  assert.ok(fTypo.symptoms.includes("joint_knee_pain"));
  assert.equal(fTypo.severity, "severe");
  assert.ok(fTypo.duration?.includes("2 hafte"));
  assert.ok(
    !fTypo.symptoms.includes("urinary_symptoms"),
    "Negated urinary clause must not trigger positive symptom"
  );
  assert.ok(
    fTypo.negatedRedFlags.includes("urinary_symptoms"),
    "Expected urinary_symptoms recorded in negatedRedFlags"
  );
  assert.equal(exTypo.originalText, "ghutno m bht drd h 2 hafte se, peshab m jalan nhi h");

  const exFuzzy = normalizeMessage("chhati me bhari pan aur paseena, dkt badh rhi h");
  const fFuzzy = extractFactsFromNormalized(exFuzzy);
  assert.ok(fFuzzy.symptoms.includes("chest_pain"));
  assert.ok(fFuzzy.symptoms.includes("sweating"));

  // 8. Devanagari nukta / chandrabindu normalization
  const exDeva = normalizeMessage("साँस फूल रही है और तेज़ बुखार 3 दिन से है");
  assert.equal(exDeva.detectedScript, "hi");
  const fDeva = extractFactsFromNormalized(exDeva);
  assert.ok(fDeva.symptoms.includes("breathing_difficulty"));
  assert.ok(fDeva.symptoms.includes("fever"));
  assert.ok(fDeva.duration?.includes("3 दिन"));

  // 9. Ambiguity detection ("kal" without "se")
  const exAmb = normalizeMessage("kal dard tha");
  assert.ok(exAmb.ambiguities.includes("ambiguous_time_kal"));
  assert.ok(!ex1.ambiguities.includes("ambiguous_time_kal"));

  // 10. PII scrubbing preserving vitals & helplines
  const piiInput =
    "Mera naam Ramesh Verma hai, phone 9876543210, email ramesh@example.com, Aadhaar 1234 5678 9012, ABHA 12-3456-7890-1234, UHID BHP99881, pin 462001. BP 160/100 hai, temp 102.4. I am feeling dizzy, should I call 108?";
  const scrubbed = scrubPii(piiInput);
  assert.ok(!scrubbed.scrubbedText.includes("Ramesh Verma"));
  assert.ok(!scrubbed.scrubbedText.includes("9876543210"));
  assert.ok(!scrubbed.scrubbedText.includes("ramesh@example.com"));
  assert.ok(!scrubbed.scrubbedText.includes("1234 5678 9012"));
  assert.ok(!scrubbed.scrubbedText.includes("12-3456-7890-1234"));
  assert.ok(!scrubbed.scrubbedText.includes("BHP99881"));
  assert.ok(!scrubbed.scrubbedText.includes("462001"));
  assert.ok(scrubbed.scrubbedText.includes("BP 160/100"), "BP must remain intact");
  assert.ok(scrubbed.scrubbedText.includes("102.4"), "Temp must remain intact");
  assert.ok(scrubbed.scrubbedText.includes("I am feeling dizzy"), "Symptom phrase must remain intact");
  assert.ok(scrubbed.scrubbedText.includes("108"), "Emergency number must remain intact");
  assert.ok(scrubbed.redactedCount >= 7);

  const histScrub = scrubHistoryForCloud([
    { role: "user", text: "मेरा नाम सुनीता है, फोन 9123456789" },
  ]);
  assert.ok(!histScrub.scrubbedTurns[0].text.includes("सुनीता"));
  assert.ok(!histScrub.scrubbedTurns[0].text.includes("9123456789"));

  console.log("All Phase 1 assistant tests passed (10 assertion groups).");
}

runTests();
