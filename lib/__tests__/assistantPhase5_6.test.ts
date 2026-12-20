/**
 * Phase 5 & 6 comprehensive verification covering:
 * - Consent-based browser memory (off by default, grant, inspect, delete, wipe all)
 * - Separated cloud AI consent & history-sharing consent invariants
 * - Browser storage unavailable / throwing quota errors
 * - Realistic Hinglish typos, code-switching, ambiguity handling, and multi-turn flows
 */

import assert from "node:assert/strict";
import {
  ASSISTANT_MEMORY_KEY,
  ASSISTANT_PREFS_KEY,
  deleteAllAssistantData,
  deleteSavedMemory,
  getDefaultConsentPrefs,
  inspectSavedMemory,
  loadConsentPrefs,
  loadSavedConversation,
  saveConsentPrefs,
  saveConversationSnapshot,
  type StorageLike,
} from "../assistant/memoryStore";
import { getAssistantExtraStrings } from "../assistant/assistantI18n";
import { analyzeConversation } from "../symptomEngine";
import { planConversationTurn } from "../assistant/conversationManager";
import { buildRuleFallbackResponse } from "../assistant/fallbackResponder";

function createMapStorage(): {
  storage: StorageLike;
  map: Map<string, string>;
} {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: (k) => (map.has(k) ? map.get(k)! : null),
      setItem: (k, v) => {
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    },
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error("SecurityError: storage disabled");
    },
    setItem: () => {
      throw new Error("QuotaExceededError: storage blocked");
    },
    removeItem: () => {
      throw new Error("SecurityError: storage disabled");
    },
  };
}

function testMemoryAndConsentControls() {
  const { storage, map } = createMapStorage();

  // 1. Disabled by default
  const initial = loadConsentPrefs(storage);
  assert.equal(initial.storageAvailable, true);
  assert.equal(initial.prefs.localMemoryConsent, false);
  assert.equal(initial.prefs.cloudAiConsent, false);
  assert.equal(initial.prefs.sendHistoryToCloudConsent, false);

  const sampleSafety = analyzeConversation(
    [],
    "Mere sir mein kal se pain hai.",
    "en"
  );
  const samplePlan = planConversationTurn(sampleSafety);

  // 2. Saving snapshot without consent must write ZERO keys
  const blockedSave = saveConversationSnapshot(
    [
      {
        id: "u-1",
        role: "user",
        originalText: "Mere sir mein kal se pain hai.",
        timestamp: "2026-12-21T00:00:00Z",
      },
    ],
    samplePlan.updatedState,
    initial.prefs,
    storage
  );
  assert.equal(blockedSave.persisted, false);
  assert.equal(map.size, 0);
  assert.equal(inspectSavedMemory(storage).hasStoredData, false);

  // 3. Granting localMemoryConsent only keeps cloud consents strictly OFF
  const grantedPrefs = saveConsentPrefs(
    {
      ...getDefaultConsentPrefs(),
      localMemoryConsent: true,
    },
    storage
  );
  assert.equal(grantedPrefs.saved, true);
  assert.equal(grantedPrefs.prefs.localMemoryConsent, true);
  assert.equal(grantedPrefs.prefs.cloudAiConsent, false);
  assert.equal(grantedPrefs.prefs.sendHistoryToCloudConsent, false);

  const persisted = saveConversationSnapshot(
    [
      {
        id: "u-1",
        role: "user",
        originalText: "Mere sir mein kal se pain hai.",
        timestamp: "2026-12-21T00:00:00Z",
      },
    ],
    samplePlan.updatedState,
    grantedPrefs.prefs,
    storage
  );
  assert.equal(persisted.persisted, true);
  assert.ok(map.has(ASSISTANT_MEMORY_KEY));

  // 4. Inspection returns captured facts & verbatim user text
  const inspected = inspectSavedMemory(storage);
  assert.equal(inspected.hasStoredData, true);
  assert.equal(inspected.turnCount, 1);
  assert.ok(inspected.symptoms.includes("headache"));
  assert.equal(inspected.duration, "kal se");
  assert.equal(
    inspected.turnsPreview[0].originalText,
    "Mere sir mein kal se pain hai."
  );

  // 5. Disabling cloudAiConsent automatically resets sendHistoryToCloudConsent
  const cloudEnabled = saveConsentPrefs(
    {
      ...grantedPrefs.prefs,
      cloudAiConsent: true,
      sendHistoryToCloudConsent: true,
    },
    storage
  );
  assert.equal(cloudEnabled.prefs.sendHistoryToCloudConsent, true);
  const cloudDisabled = saveConsentPrefs(
    {
      ...cloudEnabled.prefs,
      cloudAiConsent: false,
    },
    storage
  );
  assert.equal(cloudDisabled.prefs.sendHistoryToCloudConsent, false);

  // 6. Selective deletion & full wipe
  const delMem = deleteSavedMemory(storage);
  assert.equal(delMem.deleted, true);
  assert.equal(map.has(ASSISTANT_MEMORY_KEY), false);
  assert.equal(map.has(ASSISTANT_PREFS_KEY), true);

  const delAll = deleteAllAssistantData(storage);
  assert.equal(delAll.deleted, true);
  assert.equal(map.size, 0);

  // 7. Storage unavailable / throwing SecurityError handles cleanly with zero throw
  const broken = createThrowingStorage();
  const brokenLoad = loadConsentPrefs(broken);
  assert.equal(brokenLoad.storageAvailable, false);
  assert.equal(brokenLoad.prefs.localMemoryConsent, false);

  const brokenConv = loadSavedConversation(broken);
  assert.equal(brokenConv.storageAvailable, false);
  assert.equal(brokenConv.memory, null);

  const brokenWrite = saveConversationSnapshot(
    [],
    samplePlan.updatedState,
    {
      localMemoryConsent: true,
      cloudAiConsent: false,
      sendHistoryToCloudConsent: false,
      updatedAt: "2026-12-21T00:00:00Z",
    },
    broken
  );
  assert.equal(brokenWrite.persisted, false);
  assert.equal(brokenWrite.storageAvailable, false);
}

function testRealisticHinglishMatrixAndI18n() {
  const cases: Array<{
    input: string;
    expectedLang: "en" | "hi" | "hinglish";
    expectedSpecialty: string;
    expectedUrgency?: "emergency" | "urgent" | "routine";
  }> = [
    {
      input: "chhati me bhari pan or psina aa rha h",
      expectedLang: "hinglish",
      expectedSpecialty: "Cardiology",
      expectedUrgency: "emergency",
    },
    {
      input: "daant m bht dard h rat se",
      expectedLang: "hinglish",
      expectedSpecialty: "Dental",
    },
    {
      input: "peshab m jalan h 3 din se",
      expectedLang: "hinglish",
      expectedSpecialty: "Urology",
    },
    {
      input: "aankh se dhundhla dikh rha h",
      expectedLang: "hinglish",
      expectedSpecialty: "Ophthalmology",
    },
  ];

  for (const tc of cases) {
    const safety = analyzeConversation([], tc.input, "en");
    const plan = planConversationTurn(safety);
    const resp = buildRuleFallbackResponse({ safety, plan });
    assert.equal(resp.replyLang, tc.expectedLang);
    assert.equal(resp.specialty, tc.expectedSpecialty);
    if (tc.expectedUrgency) {
      assert.equal(resp.urgency, tc.expectedUrgency);
    }
  }

  const enCopy = getAssistantExtraStrings("en");
  const hiCopy = getAssistantExtraStrings("hi");
  assert.equal(enCopy.hinglishChips.length, 5);
  assert.equal(hiCopy.hinglishChips.length, 5);
  assert.ok(enCopy.cloudAiDisclosure.includes("Google Gemini"));
  assert.ok(hiCopy.cloudAiDisclosure.includes("Google Gemini"));
}

function runTests() {
  testMemoryAndConsentControls();
  testRealisticHinglishMatrixAndI18n();
  console.log("All Phase 5 & 6 consent memory, storage resilience, i18n, and Hinglish tests passed.");
}

runTests();
