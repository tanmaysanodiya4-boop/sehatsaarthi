import type { Lang } from "../i18n";
import type { AssistantFallbackReason, AssistantLang } from "./types";

export interface AssistantExtraStrings {
  hinglishChips: string[];
  autoLangBadge: string;
  casualBadge: string;
  empathyBadge: string;
  generalInfoBadge: string;
  privacyBarTitle: string;
  localMemoryToggleLabel: string;
  localMemoryToggleHint: string;
  cloudAiToggleLabel: string;
  cloudAiDisclosure: string;
  shareHistoryToggleLabel: string;
  shareHistoryDisclosure: string;
  inspectMemoryBtn: string;
  deleteMemoryBtn: string;
  disableAndClearBtn: string;
  memoryDrawerTitle: string;
  memoryEmptyText: string;
  memoryTurnCountLabel: string;
  memorySymptomsLabel: string;
  memoryDurationLabel: string;
  storageUnavailableNotice: string;
  questionBadge: string;
  clarifyBadge: string;
  guidanceBadge: string;
  whySpecialtyLabel: string;
  reportedFactsTitle: string;
  unknownsTitle: string;
  activeContextLabel: string;
  newTopicBtn: string;
  fallbackBadges: Record<AssistantFallbackReason, string>;
  replyLangBadges: Record<AssistantLang, string>;
  closeLabel: string;
}

const EN_STRINGS: AssistantExtraStrings = {
  hinglishChips: [
    "Mere sir mein kal se pain hai.",
    "Pet ke right side mein dard ho raha hai",
    "BP high aa raha hai kya karu?",
    "Saans lene mein thodi dikkat ho rahi hai",
    "Mujhe kis doctor ko dikhana chahiye?",
  ],
  autoLangBadge: "Language detected automatically (EN / हिंदी / Hinglish)",
  casualBadge: "Conversation",
  empathyBadge: "Listening & Checking In",
  generalInfoBadge: "Health Information",
  privacyBarTitle: "Privacy & Memory Controls",
  localMemoryToggleLabel: "Save chat memory on this device",
  localMemoryToggleHint:
    "Off by default. When enabled, minimal chat context stays in your browser (localStorage) and can be inspected or deleted anytime.",
  cloudAiToggleLabel: "Enhanced AI phrasing (Google Gemini)",
  cloudAiDisclosure:
    "Transparency notice: Off = 100% rule-based guidance with zero external AI calls. When enabled, your current symptom message (after stripping phones, emails, names & IDs) is sent via our server to Google Gemini for natural phrasing. Emergencies & crisis messages never go to Gemini.",
  shareHistoryToggleLabel: "Allow sharing recent session turns with Gemini",
  shareHistoryDisclosure:
    "Off by default. Your saved chat history is NOT sent to Gemini unless you explicitly enable this option.",
  inspectMemoryBtn: "Inspect memory",
  deleteMemoryBtn: "Delete memory",
  disableAndClearBtn: "Disable & wipe stored data",
  memoryDrawerTitle: "Saved Browser Memory (Device Only)",
  memoryEmptyText: "No conversation memory is stored on this device.",
  memoryTurnCountLabel: "Saved messages",
  memorySymptomsLabel: "Captured symptoms",
  memoryDurationLabel: "Captured duration",
  storageUnavailableNotice:
    "Browser storage is unavailable or blocked; your session will stay in temporary memory only.",
  questionBadge: "Follow-up Question",
  clarifyBadge: "Quick Clarification",
  guidanceBadge: "Navigation Guidance",
  whySpecialtyLabel: "Why this specialty",
  reportedFactsTitle: "What you reported",
  unknownsTitle: "Unknowns & assumptions",
  activeContextLabel: "Active case context",
  newTopicBtn: "New chat",
  fallbackBadges: {
    no_consent: "Rules-only mode (Cloud AI off)",
    no_api_key: "Rule-based fallback (LLM unavailable)",
    emergency_bypass: "Instant emergency safety rules",
    self_harm_bypass: "Instant crisis safety rules",
    timeout_or_error: "Rule-based fallback (network/timeout)",
    validation_rejected: "Rule-based safety fallback",
    offline: "Offline browser rule engine",
  },
  replyLangBadges: {
    en: "English",
    hi: "हिंदी",
    hinglish: "Hinglish",
  },
  closeLabel: "Close",
};

const HI_STRINGS: AssistantExtraStrings = {
  hinglishChips: [
    "Mere sir mein kal se pain hai.",
    "Pet ke right side mein dard ho raha hai",
    "BP high aa raha hai kya karu?",
    "Saans lene mein thodi dikkat ho rahi hai",
    "Mujhe kis doctor ko dikhana chahiye?",
  ],
  autoLangBadge: "भाषा अपने आप पहचानी जाती है (EN / हिंदी / Hinglish)",
  casualBadge: "सामान्य बातचीत",
  empathyBadge: "सहायता एवं जांच",
  generalInfoBadge: "स्वास्थ्य जानकारी",
  privacyBarTitle: "गोपनीयता और मेमोरी नियंत्रण",
  localMemoryToggleLabel: "इस डिवाइस पर चैट मेमोरी सहेजें",
  localMemoryToggleHint:
    "डिफ़ॉल्ट रूप से बंद। चालू करने पर न्यूनतम चैट संदर्भ आपके ब्राउज़र में रहता है जिसे आप कभी भी देख या हटा सकते हैं।",
  cloudAiToggleLabel: "बेहतर AI भाषा (Google Gemini)",
  cloudAiDisclosure:
    "पारदर्शिता सूचना: बंद = 100% नियम-आधारित मार्गदर्शन (कोई बाहरी AI कॉल नहीं)। चालू करने पर आपका वर्तमान संदेश (फ़ोन, ईमेल, नाम और ID हटाकर) सरल भाषा के लिए सर्वर के माध्यम से Google Gemini को भेजा जाता है। आपातकाल या संकट संदेश कभी Gemini को नहीं भेजे जाते।",
  shareHistoryToggleLabel: "हालिया चैट संदर्भ Gemini के साथ साझा करें",
  shareHistoryDisclosure:
    "डिफ़ॉल्ट रूप से बंद। आपकी सहेजी गई चैट हिस्ट्री बिना स्पष्ट अनुमति के Gemini को नहीं भेजी जाती।",
  inspectMemoryBtn: "मेमोरी देखें",
  deleteMemoryBtn: "मेमोरी हटाएं",
  disableAndClearBtn: "बंद करें और डेटा मिटाएं",
  memoryDrawerTitle: "सहेजी गई ब्राउज़र मेमोरी (केवल आपके डिवाइस पर)",
  memoryEmptyText: "इस डिवाइस पर कोई चैट मेमोरी सहेजी नहीं गई है।",
  memoryTurnCountLabel: "सहेजे गए संदेश",
  memorySymptomsLabel: "दर्ज लक्षण",
  memoryDurationLabel: "दर्ज अवधि",
  storageUnavailableNotice:
    "ब्राउज़र स्टोरेज उपलब्ध नहीं है; चैट केवल अस्थायी सत्र में रहेगी।",
  questionBadge: "फॉलो-अप प्रश्न",
  clarifyBadge: "थोड़ी और जानकारी",
  guidanceBadge: "स्वास्थ्य नेविगेशन मार्गदर्शन",
  whySpecialtyLabel: "यह विशेषज्ञ क्यों सुझाया गया",
  reportedFactsTitle: "आपने जो बताया",
  unknownsTitle: "अज्ञात जानकारी और सीमाएं",
  activeContextLabel: "सक्रिय केस संदर्भ",
  newTopicBtn: "नई चैट",
  fallbackBadges: {
    no_consent: "केवल नियम मोड (Cloud AI बंद)",
    no_api_key: "नियम-आधारित बैकअप (LLM अनुपलब्ध)",
    emergency_bypass: "तत्काल आपातकालीन सुरक्षा नियम",
    self_harm_bypass: "तत्काल मानसिक सहायता सुरक्षा नियम",
    timeout_or_error: "नियम-आधारित बैकअप (नेटवर्क/टाइमआउट)",
    validation_rejected: "नियम-आधारित सुरक्षा जांच बैकअप",
    offline: "ऑफ़लाइन ब्राउज़र नियम इंजन",
  },
  replyLangBadges: {
    en: "English",
    hi: "हिंदी",
    hinglish: "Hinglish",
  },
  closeLabel: "बंद करें",
};

export function getAssistantExtraStrings(lang: Lang): AssistantExtraStrings {
  return lang === "hi" ? HI_STRINGS : EN_STRINGS;
}
