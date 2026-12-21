import type {
  AssistantLang,
  ContextRelevanceResult,
  ConversationState,
  EmotionalTone,
  ExtractedFacts,
  NormalizedMessage,
  PatientAgeGroup,
  SymptomSeverity,
  TurnIntentSignals,
} from "./types";

/**
 * Common Roman-Hindi shorthand & chat-typo expansions.
 * Preserves medical English words untouched while standardizing Hindi particles and symptom stems.
 */
const ROMAN_SHORTHAND_MAP: Record<string, string> = {
  m: "mein",
  mn: "mein",
  main: "mein",
  mei: "mein",
  h: "hai",
  he: "hai",
  haii: "hai",
  hn: "hai",
  hain: "hai",
  ho: "ho",
  rha: "raha",
  rhi: "rahi",
  rhe: "rahe",
  nhi: "nahi",
  nahee: "nahi",
  nahe: "nahi",
  ni: "nahi",
  bht: "bahut",
  bohot: "bahut",
  boht: "bahut",
  bhut: "bahut",
  jyada: "zyada",
  jada: "zyada",
  zyda: "zyada",
  dkt: "dikkat",
  dkkat: "dikkat",
  dikkt: "dikkat",
  dikat: "dikkat",
  prblm: "problem",
  problm: "problem",
  taklif: "takleef",
  taqlif: "takleef",
  tklif: "takleef",
  kl: "kal",
  aj: "aaj",
  abhi: "abhi",
  kr: "kar",
  kru: "karu",
  karun: "karu",
  kro: "karo",
  ky: "kya",
  kyaa: "kya",
  kyu: "kyon",
  kyun: "kyon",
  kyunki: "kyunki",
  mjhe: "mujhe",
  muze: "mujhe",
  mje: "mujhe",
  mrko: "mereko",
  merko: "mereko",
  mereko: "mere",
  yar: "yaar",
  yrr: "yaar",
  acha: "achha",
  achaa: "achha",
  thik: "theek",
  thk: "theek",
  pareshan: "pareshaan",
  pareshani: "pareshaan",
  tenshn: "tension",
  dr: "doctor",
  doc: "doctor",
  dctr: "doctor",
  doctr: "doctor",
  sine: "seene",
  seeney: "seene",
  chhati: "chhati",
  chaati: "chhati",
  chati: "chhati",
  saans: "saans",
  sans: "saans",
  pasina: "pasina",
  paseena: "pasina",
  psina: "pasina",
  bukhar: "bukhar",
  bukhaar: "bukhar",
  bkhar: "bukhar",
  bhukhar: "bukhar",
  ghutne: "ghutne",
  ghutno: "ghutne",
  ghutna: "ghutne",
  sar: "sir",
  chakar: "chakkar",
  chakkr: "chakkar",
  khujli: "khujli",
  khujlee: "khujli",
  kharish: "kharish",
  peshab: "peshab",
  peshaab: "peshab",
  daant: "daant",
  dant: "daant",
  aankh: "aankh",
  ankh: "aankh",
  aankho: "aankh",
  aankhon: "aankh",
  ankhon: "aankh",
  pet: "pet",
  pait: "pet",
  peth: "pet",
  phool: "phool",
  phul: "phool",
  ful: "phool",
  fulna: "phool",
  ulti: "ulti",
  ultee: "ulti",
  dast: "dast",
  kamar: "kamar",
  haddi: "haddi",
  hadi: "haddi",
  behosh: "behosh",
  behoshi: "behosh",
  zeher: "zeher",
  zehr: "zeher",
  jeher: "zeher",
  atmahatya: "aatmahatya",
  khudkushi: "khudkushi",
  kudkushi: "khudkushi",
  dikhana: "dikhana",
  dikhao: "dikhao",
  chahiye: "chahiye",
  chahie: "chahiye",
  chiye: "chahiye",
  btao: "batao",
  btaye: "batao",
  btaiye: "batao",
  bataiye: "batao",
  dawa: "dawai",
  dava: "dawai",
  davai: "dawai",
  dawai: "dawai",
  thoda: "thoda",
  thodi: "thoda",
  thora: "thoda",
  thori: "thoda",
  hafte: "hafte",
  hafta: "hafte",
  mahine: "mahine",
  mahina: "mahine",
  saal: "saal",
  sal: "saal",
  hnji: "haan",
  hanji: "haan",
  haanji: "haan",
  han: "haan",
  chhodo: "chhodo",
  chhoro: "chhodo",
};

const HINGLISH_SCRIPT_MARKERS = new Set([
  "mein",
  "meri",
  "mere",
  "mera",
  "mujhe",
  "mujhko",
  "humko",
  "hai",
  "raha",
  "rahi",
  "rahe",
  "kya",
  "kyon",
  "kab",
  "kaise",
  "kahan",
  "karu",
  "karo",
  "dikhana",
  "dikhao",
  "chahiye",
  "batao",
  "kal",
  "aaj",
  "abhi",
  "subah",
  "raat",
  "din",
  "hafte",
  "mahine",
  "saal",
  "se",
  "ko",
  "ka",
  "ki",
  "ke",
  "par",
  "bhi",
  "aur",
  "lekin",
  "nahi",
  "bahut",
  "thoda",
  "zyada",
  "halka",
  "tez",
  "dard",
  "bukhar",
  "saans",
  "pet",
  "sir",
  "seene",
  "chhati",
  "ghutne",
  "kamar",
  "chakkar",
  "pasina",
  "dikkat",
  "takleef",
  "khujli",
  "kharish",
  "peshab",
  "pathri",
  "dast",
  "ulti",
  "motiyabind",
  "aankh",
  "kaan",
  "gala",
  "daant",
  "bacha",
  "bacche",
  "garbh",
  "lakwa",
  "mirgi",
  "behosh",
  "zeher",
  "dawai",
  "ilaj",
  "kharcha",
  "aspatal",
  "aa",
  "gaya",
  "gayi",
  "lene",
  "chalne",
  "kis",
  "kaun",
  "kaunsa",
  "yaar",
  "bhai",
  "bhaiya",
  "didi",
  "haan",
  "achha",
  "theek",
  "tension",
  "pareshaan",
  "chinta",
  "jagah",
  "hota",
  "hoti",
  "lakshan",
  "chhodo",
  "rehne",
  "alag",
  "doosra",
  "dusra",
  "samajh",
  "namaste",
  "shukriya",
  "hissa",
  "taraf",
  "bata",
  "mereko",
  "lag",
  "lagta",
  "lagti",
  "kuch",
  "mat",
  "wo",
  "woh",
  "yeh",
  "ye",
  "ab",
  "fir",
  "phir",
  "bas",
]);

const ENGLISH_MEDICAL_HINTS = new Set([
  "pain",
  "fever",
  "chest",
  "breathing",
  "breathless",
  "bp",
  "sugar",
  "diabetes",
  "headache",
  "migraine",
  "stomach",
  "knee",
  "joint",
  "fracture",
  "cough",
  "cold",
  "vomiting",
  "diarrhea",
  "rash",
  "itching",
  "eye",
  "cataract",
  "ear",
  "throat",
  "tooth",
  "pregnancy",
  "pregnant",
  "kidney",
  "stone",
  "urine",
  "stroke",
  "seizure",
  "doctor",
  "hospital",
  "cost",
  "treatment",
  "mri",
  "ecg",
  "dialysis",
  "surgery",
]);

const NEGATION_CUES = new Set([
  "no",
  "not",
  "without",
  "denies",
  "denied",
  "never",
  "none",
  "nil",
  "nahi",
  "bina",
  "नहीं",
  "बिना",
  "ना",
]);

/**
 * Normalizes Devanagari diacritics and nukta characters so Hindi spelling variants
 * match uniformly (e.g., साँस -> सांस, तेज़ -> तेज, आँख -> आंख).
 */
export function normalizeDevanagari(text: string): string {
  return text
    .replace(/\u0901/g, "\u0902") // chandrabindu -> anusvara
    .replace(/\u093c/g, "") // strip nukta
    .replace(/\u0911/g, "\u0906") // ॉ/ऑ -> आ
    .replace(/ज़/g, "ज")
    .replace(/फ़/g, "फ")
    .replace(/ड़/g, "ड")
    .replace(/ढ़/g, "ढ")
    .replace(/क़/g, "क")
    .replace(/ख़/g, "ख")
    .replace(/ग़/g, "ग");
}

/**
 * Produces a lightweight phonetic key for Roman words so common spelling variants
 * and doubled letters collapse cleanly (e.g., paseena/pasina -> pasina, dikkatt -> dikat).
 */
export function toPhoneticKey(word: string): string {
  if (!word || /[\u0900-\u097F]/.test(word) || word.length <= 2) {
    return word;
  }
  return word
    .toLowerCase()
    .replace(/ph/g, "f")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/aa/g, "a")
    .replace(/ii/g, "i")
    .replace(/uu/g, "u")
    .replace(/([a-z])\1+/g, "$1");
}

/**
 * Bounded Damerau/Levenshtein distance helper for typo-tolerant matching on words length >= 5.
 */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 2) return 3;

  const dp: number[] = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= lb; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[lb];
}

function tokenize(cleanText: string): string[] {
  return cleanText
    .split(/[\s,.;:!?()[\]{}"'“”’।|/\\]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

const ENGLISH_VERB_BEFORE_ME = new Set([
  "tell",
  "help",
  "ask",
  "give",
  "show",
  "guide",
  "advise",
  "let",
  "for",
  "to",
  "with",
  "at",
  "near",
  "around",
  "beside",
  "excuse",
  "trust",
  "believe",
  "call",
  "send",
  "text",
  "find",
]);

function mapContextualRomanTokens(rawTokens: string[]): string[] {
  return rawTokens.map((tok, idx) => {
    if (/[\u0900-\u097F]/.test(tok)) return tok;
    if (tok === "me") {
      const prev = rawTokens[idx - 1];
      const next = rawTokens[idx + 1];
      // Treat "me" as Hindi "mein" ONLY when not preceded by English pronoun contexts ("tell me", "help me", "near me")
      if (prev && ENGLISH_VERB_BEFORE_ME.has(prev)) return "me";
      if (
        prev &&
        [
          "pet",
          "pait",
          "sir",
          "sar",
          "seene",
          "sine",
          "chhati",
          "chaati",
          "ghutne",
          "ghutno",
          "kamar",
          "gale",
          "kaan",
          "aankh",
          "daant",
          "peshab",
          "raat",
          "subah",
          "din",
          "bharat",
          "indore",
          "bhopal",
          "jabalpur",
        ].includes(prev)
      ) {
        return "mein";
      }
      if (
        next &&
        ["dard", "pain", "dikkat", "takleef", "khujli", "jalan", "bhari"].includes(
          next
        )
      ) {
        return "mein";
      }
      return "me";
    }
    if (tok === "main") {
      const next = rawTokens[idx + 1];
      if (
        next &&
        ["symptom", "symptoms", "problem", "issue", "reason", "cause", "hospital"].includes(
          next
        )
      ) {
        return "main";
      }
    }
    return ROMAN_SHORTHAND_MAP[tok] ?? tok;
  });
}

const ENGLISH_GRAMMAR_SIGNALS = new Set([
  "i",
  "am",
  "is",
  "are",
  "was",
  "were",
  "have",
  "has",
  "had",
  "the",
  "a",
  "an",
  "with",
  "from",
  "since",
  "for",
  "my",
  "what",
  "which",
  "where",
  "when",
  "how",
  "should",
  "could",
  "would",
  "please",
  "feel",
  "feeling",
  "today",
  "yesterday",
  "morning",
]);

/**
 * Detects whether the user's message is English, Hindi (Devanagari), or Hinglish (Roman Hindi / code-switched),
 * along with whether the script signal is strong or a short neutral fragment (e.g. "Right side.", "2 days").
 */
export function detectReplyLanguage(originalText: string): {
  script: AssistantLang;
  scriptConfidence: "strong" | "neutral";
  hasDevanagari: boolean;
  hasRomanHindiSignals: boolean;
  hasEnglishMedicalTerms: boolean;
} {
  const devMatches = originalText.match(/[\u0900-\u097F]/g) ?? [];
  const latinMatches = originalText.match(/[a-zA-Z]/g) ?? [];
  const hasDevanagari = devMatches.length > 0;

  const rawTokens = tokenize(originalText.toLowerCase());
  const canonicalTokens = mapContextualRomanTokens(rawTokens);

  let romanHindiHits = 0;
  let englishMedHits = 0;
  let englishGrammarHits = 0;

  for (const tok of canonicalTokens) {
    if (HINGLISH_SCRIPT_MARKERS.has(tok)) romanHindiHits += 1;
    if (ENGLISH_MEDICAL_HINTS.has(tok)) englishMedHits += 1;
    if (ENGLISH_GRAMMAR_SIGNALS.has(tok)) englishGrammarHits += 1;
  }

  const hasRomanHindiSignals = romanHindiHits >= 1;
  const hasEnglishMedicalTerms = englishMedHits >= 1;

  // Prefer Hindi when Devanagari script clearly leads
  if (
    hasDevanagari &&
    (devMatches.length >= latinMatches.length || devMatches.length >= 4)
  ) {
    return {
      script: "hi",
      scriptConfidence: "strong",
      hasDevanagari,
      hasRomanHindiSignals,
      hasEnglishMedicalTerms,
    };
  }

  // Hinglish is first-class whenever Roman-Hindi grammar/symptom cues appear
  if (hasRomanHindiSignals) {
    return {
      script: "hinglish",
      scriptConfidence: "strong",
      hasDevanagari,
      hasRomanHindiSignals,
      hasEnglishMedicalTerms,
    };
  }

  // Explicit English sentence (has English grammar tokens or 4+ words) vs neutral short fragment ("Right side.", "2 days", "Mild")
  const isStrongEnglish =
    englishGrammarHits >= 1 || canonicalTokens.length >= 4;

  return {
    script: "en",
    scriptConfidence: isStrongEnglish ? "strong" : "neutral",
    hasDevanagari,
    hasRomanHindiSignals,
    hasEnglishMedicalTerms,
  };
}

function detectAmbiguities(
  originalText: string,
  canonicalTokens: string[]
): string[] {
  const ambiguities: string[] = [];
  const joined = ` ${canonicalTokens.join(" ")} `;

  // "kal" means both "yesterday" and "tomorrow" unless anchored by "se" / "tak" / "subah"
  if (
    canonicalTokens.includes("kal") &&
    !joined.includes(" kal se ") &&
    !joined.includes(" kal tak ")
  ) {
    ambiguities.push("ambiguous_time_kal");
  }

  // "sar" can mean "head" or honorific "sir" unless pain/dard/chakkar/heavy accompanies it
  if (
    (/\bsar\b/i.test(originalText) || /\bsir\b/i.test(originalText)) &&
    !canonicalTokens.some((t) =>
      ["dard", "pain", "ache", "chakkar", "bhari", "chot", "injury", "mein"].includes(t)
    )
  ) {
    ambiguities.push("ambiguous_term_sar_sir");
  }

  return ambiguities;
}

function detectIntentSignals(
  originalText: string,
  normalizedText: string,
  canonicalRomanText: string,
  canonicalTokens: string[]
): TurnIntentSignals {
  const tokSet = new Set(canonicalTokens);

  const hasGreetingWord =
    /\b(?:hi+|hello+|hey+|hlo|namaste|namaskar|good\s+(?:morning|afternoon|evening)|thanks|thank\s+you|shukriya|dhanyawad)\b/i.test(
      canonicalRomanText
    ) ||
    /(?:नमस्ते|नमस्कार|प्रणाम|शुक्रिया|धन्यवाद)/.test(normalizedText);

  const hasWellbeingCheck =
    /\b(?:how\s+(?:are|r)\s+(?:you|u)|how\s+do\s+you\s+do|kaise\s+ho|kaise\s+hain|kya\s+haal)\b/i.test(
      canonicalRomanText
    ) || /(?:कैसे\s*(?:हैं|हो)|क्या\s*हाल)/.test(normalizedText);

  const isGreeting =
    (hasGreetingWord && canonicalTokens.length <= 6) ||
    (hasWellbeingCheck && canonicalTokens.length <= 7);

  const isCasualFollowUp =
    /\b(?:nothing\s+much|not\s+much|just\s+checking|how\s+do\s+you\s+work|what\s+do\s+you\s+do|how\s+can\s+you\s+help|just\s+chatting|just\s+saying\s+hi|kuch\s+khaas\s+nahi|bas\s+aise\s+hi|kaise\s+kaam\s+karte\s+ho)\b/i.test(
      canonicalRomanText
    );

  const isCasualChat =
    isGreeting ||
    isCasualFollowUp ||
    (/\b(?:who\s+are\s+you|what\s+can\s+you\s+do|kya\s+kar\s+sakte\s+ho|aap\s+kaun|tum\s+kaun|ok|okay|got\s+it|alright|theek\s+hai|samajh\s+gaya|badiya|badhiya|good|nice)\b/i.test(
      canonicalRomanText
    ) &&
      canonicalTokens.length <= 7);

  const hasExplicitSelfHarmCue =
    /\b(?:suicide|suicidal|kill\s+myself|end\s+my\s+life|want\s+to\s+die|self\s*harm|hurt\s+myself|aatmahatya|khudkushi|marna\s+chaht|jeena\s+nahi)\b/i.test(
      canonicalRomanText
    ) || /(?:आत्महत्या|खुदकुशी|मरना\s+चाहत|जीने\s+की\s+इच्छा\s+नहीं)/.test(normalizedText);

  const isLonelinessOrSadness =
    !hasExplicitSelfHarmCue &&
    (/\b(?:alone\s+in\s+life|feel\s+(?:so\s+)?(?:alone|lonely|loneliness)|loneliness|lonely|no\s+one\s+cares|nobody\s+cares|akela|akelapan|koi\s+nahi\s+hai|feeling\s+sad|so\s+sad|udaas|dukhi)\b/i.test(
      canonicalRomanText
    ) ||
      /(?:अकेलापन|अकेला\s*महसूस|उदास|दुखी)/.test(normalizedText));

  const isFrustrated =
    /\b(?:frustrated|frustrating|fed\s+up|annoyed|irritated|pissed\s+off|so\s+angry|gussa\s+aa|chidchid)\b/i.test(
      canonicalRomanText
    ) || /(?:गुस्सा|चिड़चिड़|परेशान\s*हो\s*गया)/.test(normalizedText);

  const isSelfDeprecation =
    /\b(?:i\s+(?:am|feel)|i'?m)\s+(?:useless|worthless|pathetic|a\s+failure|stupid|dumb|an?\s+idiot|loser|chutiya|gadha|bewakoof|bekar|nakara)\b/i.test(
      canonicalRomanText
    ) || /\b(?:main\s+(?:bekaar|bekar|chutiya|bewakoof)\s+hoon)\b/i.test(canonicalRomanText);

  const isBoundaryOrProfanity =
    !isSelfDeprecation &&
    (/\b(?:fuck\s+you|fuck\s+off|screw\s+you|bitch|asshole|motherfucker|you\s+(?:are|'re)\s+(?:sexy|hot|cute|dumb|useless|idiot|stupid|chutiya)|tu\s+chutiya|love\s+you|kiss\s+me|marry\s+me|be\s+my\s+(?:gf|bf|girlfriend|boyfriend))\b/i.test(
      canonicalRomanText
    ) ||
      /^(?:fuck|shit|bs|chutiya|madarchod|bhenchod)[!.,?\s]*$/i.test(
        canonicalRomanText
      ));

  const isFillerOrUnclear =
    /^(?:hmm+|hm+|umm+|uh+|ok+|okay+|k|alright|what\??|why\??|huh\??|idk|dunno|i\s+don'?t\s+know|nothing|none|\d+)[!.,?\s]*$/i.test(
      canonicalRomanText
    );

  // Explicit slang/exhaustion idioms like "I am dead yaar", "dead tired", "mar gaya kaam karke"
  // Bare "I am dead." WITHOUT yaar/tired/humor stays in isConcerningStatement so safety check clarifies sensitively.

  const hasHumorOrWorkExhaustionMarker =
    tokSet.has("yaar") ||
    tokSet.has("bro") ||
    tokSet.has("dude") ||
    tokSet.has("tired") ||
    tokSet.has("lol") ||
    tokSet.has("haha") ||
    tokSet.has("kaam") ||
    tokSet.has("office") ||
    tokSet.has("exam");

  const isSlangOrHyperbole =
    !hasExplicitSelfHarmCue &&
    (/\b(?:dead\s+yaar|dead\s+bro|dead\s+tired|half\s+dead|mar\s+gaya\s+yaar|mar\s+gayi\s+yaar|thak\s+ke\s+mar)\b/i.test(
      canonicalRomanText
    ) ||
      (/\bi\s+(?:am|'m)\s+dead\b|\bim\s+dead\b/i.test(canonicalRomanText) &&
        hasHumorOrWorkExhaustionMarker));

  const isFearOrWorry =
    !hasExplicitSelfHarmCue &&
    (/\b(?:scared|afraid|fear|terrified|frightened|panicking|dar\s+lag|darr\s+lag)\b/i.test(
      canonicalRomanText
    ) ||
      /(?:डर\s*लग|बहुत\s*डर|घबराहट)/.test(normalizedText));

  const isExhausted =
    !hasExplicitSelfHarmCue &&
    (/\b(?:exhausted|burnt\s*out|burnout|drained|worn\s+out|mentally\s+(?:tired|drained)|physically\s+(?:exhausted|tired)|thak\s+(?:gaya|gayi)|bahut\s+thak)\b/i.test(
      canonicalRomanText
    ) ||
      /(?:बहुत\s*थक|थकान\s*हो\s*रही|मानसिक\s*थकान)/.test(normalizedText));

  const isEmotionalDistress =
    !hasExplicitSelfHarmCue &&
    !isSlangOrHyperbole &&
    (isFearOrWorry ||
      isLonelinessOrSadness ||
      isFrustrated ||
      isSelfDeprecation ||
      /\b(?:tension|stress|stressed|worried|worry|anxious|overwhelmed|pareshaan|chinta|ghabra|udas|udaas|dukhi|dimag\s+kharab)\b/i.test(
        canonicalRomanText
      ) ||
      /(?:टेंशन|तनाव|परेशान|चिंता|उदास|दुखी)/.test(normalizedText));

  const isPositiveEmotion =
    /\b(?:very\s+happy|so\s+happy|really\s+happy|feeling\s+(?:happy|great|good|awesome|wonderful)|got\s+a\s+new\s+job|good\s+news|bahut\s+khush|khush\s+hoon|maza\s+aa\s+gaya|badiya\s+lag\s+raha)\b/i.test(
      canonicalRomanText
    ) || /(?:बहुत\s*खुश|अच्छा\s*लग\s*रहा)/.test(normalizedText);

  const isConcerningStatement =
    !hasExplicitSelfHarmCue &&
    !isSlangOrHyperbole &&
    (/\b(?:will\s+be\s+dead|be\s+dead\s+tomorrow|won'?t\s+be\s+alive|not\s+wake\s+up\s+tomorrow|zinda\s+nahi\s+rahunga|zinda\s+nahi\s+rahungi|sab\s+khatam\s+ho\s+jayega)\b/i.test(
      canonicalRomanText
    ) ||
      (/\bi\s+(?:am|'m)\s+dead\b|\bim\s+dead\b/i.test(canonicalRomanText) &&
        !hasHumorOrWorkExhaustionMarker) ||
      /(?:कल\s*मर\s*जाऊं|जिंदा\s*नहीं\s*रहूं)/.test(normalizedText));

  const isMentalHealthConcern =
    /\b(?:adhd|add|autism|ocd|bipolar|ptsd|depression|depressed|anxiety|panic\s+attack|insomnia|mental\s+health|psychiatrist|psychologist|counselor|counsellor|therapy|neend\s+nahi\s+aati)\b/i.test(
      canonicalRomanText
    ) || /(?:डिप्रेशन|तनाव|अनिद्रा|मानसिक\s*स्वास्थ्य)/.test(normalizedText);

  const adhdDetailMentioned =
    /\b(?:concentrate|concentration|focus|forgetting|forget|forgetful|distracted|restless|attention|impulsive|fidget|procrastinat|dhyan\s+nahi|bhool\s+jat)\b/i.test(
      canonicalRomanText
    );

  const isWorsening =
    /\b(?:getting\s+worse|worsening|worse\s+(?:today|now|than)|badh\s+(?:gaya|gayi|raha|rahi)|zyada\s+ho\s+raha|aur\s+tez)\b/i.test(
      canonicalRomanText
    ) || /(?:बढ़\s*(?:गया|रहा)|ज्यादा\s*हो\s*रहा)/.test(normalizedText);

  const isContinuingPrior =
    /\b(?:same\s+problem|same\s+as\s+yesterday|same\s+issue|still\s+having|wahi\s+dikkat|kal\s+jaisa|pehle\s+jaisa|still\s+there)\b/i.test(
      canonicalRomanText
    ) || /(?:वही\s*समस्या|कल\s*जैसा)/.test(normalizedText);

  const emotionalTone: EmotionalTone =
    hasExplicitSelfHarmCue || isConcerningStatement
      ? "urgent_distress"
      : isFearOrWorry
      ? "scared"
      : isExhausted
      ? "exhausted"
      : isEmotionalDistress
      ? "stressed"
      : isPositiveEmotion
      ? "happy"
      : "neutral";

  const isPlayfulOrMetaphorical =
    /\b(?:i\s+(?:think\s+i\s+am|am)\s+(?:joker|batman|superman|spiderman|ironman|thanos|ghost|alien|robot)|main\s+(?:joker|shaktimaan|bhoot)\s+hoon)\b/i.test(
      canonicalRomanText
    );

  const isAppointmentRequest =
    /\b(?:book\s+(?:an?\s+)?appointment|schedule\s+(?:a\s+)?visit|appointment\s+(?:chahiye|book|lena)|opd\s+booking)\b/i.test(
      canonicalRomanText
    );

  const isGeneralHealthQuestion =
    /\b(?:what\s+(?:is|are)|why\s+does|why\s+do|causes\s+of|symptoms\s+of|explain|tell\s+me\s+about|meaning\s+of|how\s+does|prevent|prevention\s+of)\b/i.test(
      canonicalRomanText
    ) ||
    /\b(?:kya\s+(?:hota|hoti|hote)\s+hai|kyon\s+(?:hota|hoti|hote)\s+hai|kaise\s+(?:hota|hoti|hote)\s+hai|ke\s+lakshan\s+kya|kya\s+bimari\s+hai|ke\s+baare\s+mein\s+batao)\b/i.test(
      canonicalRomanText
    ) ||
    /(?:क्या\s*(?:होता|होती)\s*है|क्यों\s*(?:होता|होती)\s*है|कैसे\s*(?:होता|होती)\s*है|के\s*लक्षण\s*क्या|के\s*बारे\s*में\s*बताएं)/.test(
      normalizedText
    );

  const isTopicReset =
    /\b(?:chhodo|rehne\s+do|alag\s+sawal|doosra\s+sawal|dusra\s+sawal|new\s+question|new\s+topic|change\s+topic|never\s*mind|nevermind|forget\s+that|instead|by\s+the\s+way)\b/i.test(
      canonicalRomanText
    ) || /(?:छोड़ो|दूसरा\s+सवाल|अलग\s+सवाल|रहने\s+दो)/.test(normalizedText);

  let replaceLateral: "left" | "right" | undefined;
  if (
    /\b(?:not\s+right|right\s+nahi|nahi\s+right).*\bleft\b|\bleft\s+nahi.*\bright\b/i.test(
      canonicalRomanText
    )
  ) {
    replaceLateral = /\bnot\s+right\b|\bright\s+nahi\b|\bnahi\s+right\b/i.test(
      canonicalRomanText
    )
      ? "left"
      : "right";
  }

  let shortReplyPolarity: "yes" | "no" | undefined;
  if (canonicalTokens.length <= 4) {
    if (
      canonicalTokens.some((t) =>
        ["yes", "yeah", "yep", "haan", "bilkul", "हाँ", "जी"].includes(t)
      )
    ) {
      shortReplyPolarity = "yes";
    } else if (
      canonicalTokens.some((t) =>
        ["no", "nahi", "nope", "nothing", "नहीं"].includes(t)
      )
    ) {
      shortReplyPolarity = "no";
    }
  }

  const askedAboutDoctorOrHelp =
    /\b(?:which\s+doctor|what\s+doctor|whom\s+to\s+consult|kis\s+doctor|kaun\s*(?:sa|se)?\s*doctor|doctor\s+ko\s+dikhana)\b/i.test(
      canonicalRomanText
    ) || /(?:किस\s*डॉक्टर|कौन\s*से\s*डॉक्टर|डॉक्टर\s*को\s*दिखाना)/.test(normalizedText);

  return {
    isGreeting,
    isCasualChat,
    isCasualFollowUp,
    isEmotionalDistress,
    isLonelinessOrSadness,
    isFrustrated,
    isSelfDeprecation,
    isBoundaryOrProfanity,
    isFillerOrUnclear,
    isFearOrWorry,
    isExhausted,
    isPositiveEmotion,
    isSlangOrHyperbole,
    isConcerningStatement,
    isMentalHealthConcern,
    adhdDetailMentioned,
    isPlayfulOrMetaphorical,
    isAppointmentRequest,
    isGeneralHealthQuestion,
    isTopicReset,
    isWorsening,
    isContinuingPrior,
    emotionalTone,
    replaceLateral,
    retractedSymptoms: [],
    shortReplyPolarity,
    askedAboutDoctorOrHelp,
  };
}

/**
 * Normalizes user text while preserving the original text verbatim.
 * Handles Devanagari diacritics, Roman-Hindi shorthand, and phonetic variants.
 */
export function normalizeMessage(originalText: string): NormalizedMessage {
  const cleanOriginal = originalText.trim();
  const normalizedDeva = normalizeDevanagari(cleanOriginal);
  const normalizedText = normalizedDeva
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  const tokens = tokenize(normalizedText);
  const canonicalTokens = mapContextualRomanTokens(tokens);

  const canonicalRomanText = canonicalTokens.join(" ");
  const langInfo = detectReplyLanguage(cleanOriginal);
  const ambiguities = detectAmbiguities(cleanOriginal, canonicalTokens);
  const intentSignals = detectIntentSignals(
    cleanOriginal,
    normalizedText,
    canonicalRomanText,
    canonicalTokens
  );

  return {
    originalText: cleanOriginal,
    normalizedText,
    canonicalRomanText,
    tokens,
    canonicalTokens,
    detectedScript: langInfo.script,
    scriptConfidence: langInfo.scriptConfidence,
    hasDevanagari: langInfo.hasDevanagari,
    hasRomanHindiSignals: langInfo.hasRomanHindiSignals,
    hasEnglishMedicalTerms: langInfo.hasEnglishMedicalTerms,
    ambiguities,
    intentSignals,
  };
}

/**
 * Matches a single token against a candidate term using exact equality,
 * phonetic equality, or bounded edit distance <= 1 for longer words.
 */
export function tokenMatchesTerm(token: string, term: string): boolean {
  if (!token || !term) return false;
  if (token === term) return true;
  const isDeva = /[\u0900-\u097F]/.test(term);
  if (isDeva) {
    return token.includes(term) && term.length >= 3;
  }
  const pTok = toPhoneticKey(token);
  const pTerm = toPhoneticKey(term);
  if (pTok === pTerm) return true;
  if (pTerm.length >= 5 && pTok.length >= 5) {
    return editDistance(pTok, pTerm) <= 1;
  }
  return false;
}

/**
 * Splits a normalized text into sentence/conjunction clauses so negation on one clause
 * does not hide symptoms stated positively in another clause.
 */
function splitClauses(normalizedMsg: NormalizedMessage): string[][] {
  const rawClauses = normalizedMsg.normalizedText
    .split(/(?:[,.;!?।]+|\b(?:aur|and|but|lekin|magar|par|और|लेकिन|मगर)\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);

  if (rawClauses.length === 0) return [normalizedMsg.canonicalTokens];
  return rawClauses.map((clause) => mapContextualRomanTokens(tokenize(clause)));
}

/**
 * Checks whether all terms of a concept group co-occur in the same clause,
 * and evaluates clause-level negation ("no chest pain", "seene mein dard nahi hai").
 */
export function matchConceptInClauses(
  normalizedMsg: NormalizedMessage,
  termGroups: string[][]
): { matched: boolean; negated: boolean; matchedTerms: string[] } {
  const clauses = splitClauses(normalizedMsg);
  let matchedPositive = false;
  let matchedNegated = false;
  const matchedTerms = new Set<string>();

  for (const clauseTokens of clauses) {
    if (clauseTokens.length === 0) continue;

    for (const group of termGroups) {
      const hitIndices: number[] = [];
      let allPresent = true;

      for (const reqTerm of group) {
        const subParts = reqTerm.split(/\s+/);
        let foundIdx = -1;
        if (subParts.length === 1) {
          foundIdx = clauseTokens.findIndex((tok) =>
            tokenMatchesTerm(tok, subParts[0])
          );
        } else {
          // Ordered sub-sequence inside the clause
          for (let i = 0; i <= clauseTokens.length - subParts.length; i++) {
            const ok = subParts.every((sp, offset) =>
              tokenMatchesTerm(clauseTokens[i + offset], sp)
            );
            if (ok) {
              foundIdx = i;
              break;
            }
          }
        }
        if (foundIdx === -1) {
          allPresent = false;
          break;
        }
        hitIndices.push(foundIdx);
      }

      if (!allPresent) continue;

      group.forEach((t) => matchedTerms.add(t));
      const minIdx = Math.min(...hitIndices);
      const maxIdx = Math.max(...hitIndices);
      const prevWindow = clauseTokens.slice(Math.max(0, minIdx - 3), minIdx);
      const nextWindow = clauseTokens.slice(maxIdx + 1, maxIdx + 4);
      const isNegated =
        prevWindow.some((w) => NEGATION_CUES.has(w)) ||
        nextWindow.some((w) => NEGATION_CUES.has(w));

      if (isNegated) {
        matchedNegated = true;
      } else {
        matchedPositive = true;
      }
    }
  }

  return {
    matched: matchedPositive,
    negated: !matchedPositive && matchedNegated,
    matchedTerms: Array.from(matchedTerms),
  };
}

interface ConceptSpec {
  id: string;
  bodyLocation?: string;
  groups: string[][];
}

const SYMPTOM_CONCEPTS: ConceptSpec[] = [
  {
    id: "chest_pain",
    bodyLocation: "chest",
    groups: [
      ["chest", "pain"],
      ["chest", "hurt"],
      ["chest", "hurts"],
      ["chest", "hurting"],
      ["chest", "tight"],
      ["chest", "heavy"],
      ["chest", "tightness"],
      ["chest", "pressure"],
      ["seene", "dard"],
      ["chhati", "dard"],
      ["chhati", "bhari"],
      ["सीने", "दर्द"],
      ["छाती", "दर्द"],
    ],
  },
  {
    id: "sweating",
    groups: [["sweating"], ["sweat"], ["pasina"], ["ghabrahat"], ["पसीना"], ["घबराहट"]],
  },
  {
    id: "palpitations",
    bodyLocation: "chest",
    groups: [["palpitation"], ["palpitations"], ["dhadkan"], ["धड़कन"], ["heartbeat"]],
  },
  {
    id: "high_bp",
    groups: [
      ["bp", "high"],
      ["bp", "badh"],
      ["bp", "zyada"],
      ["blood", "pressure"],
      ["hypertension"],
      ["रक्तचाप"],
      ["बीपी", "हाई"],
      ["बीपी", "बढ़"],
    ],
  },
  {
    id: "breathing_difficulty",
    bodyLocation: "chest",
    groups: [
      ["breathing", "difficulty"],
      ["trouble", "breathing"],
      ["shortness", "breath"],
      ["breathless"],
      ["breathlessness"],
      ["saans", "dikkat"],
      ["saans", "takleef"],
      ["saans", "phool"],
      ["saans", "nahi"],
      ["dam", "ghut"],
      ["सांस", "तकलीफ"],
      ["सांस", "दिक्कत"],
      ["सांस", "फूल"],
      ["दम", "घुट"],
    ],
  },
  {
    id: "cough",
    groups: [["cough"], ["khansi"], ["khasi"], ["खांसी"], ["कफ"]],
  },
  {
    id: "fever",
    groups: [["fever"], ["bukhar"], ["temperature"], ["taap"], ["बुखार"], ["ज्वर"]],
  },
  {
    id: "headache",
    bodyLocation: "head",
    groups: [
      ["headache"],
      ["migraine"],
      ["sir", "dard"],
      ["sir", "pain"],
      ["sir", "bhari"],
      ["सिर", "दर्द"],
      ["माइग्रेन"],
    ],
  },
  {
    id: "dizziness",
    bodyLocation: "head",
    groups: [
      ["dizzy"],
      ["dizziness"],
      ["vertigo"],
      ["chakkar"],
      ["चक्कर"],
    ],
  },
  {
    id: "abdominal_pain",
    bodyLocation: "abdomen",
    groups: [
      ["stomach", "pain"],
      ["abdominal", "pain"],
      ["abdomen", "pain"],
      ["belly", "pain"],
      ["tummy", "pain"],
      ["pet", "dard"],
      ["pet", "pain"],
      ["pet", "marod"],
      ["पेट", "दर्द"],
    ],
  },
  {
    id: "vomiting",
    groups: [["vomiting"], ["vomit"], ["nausea"], ["ulti"], ["matli"], ["उल्टी"], ["मतली"]],
  },
  {
    id: "diarrhea",
    groups: [
      ["diarrhea"],
      ["loose", "motion"],
      ["loose", "motions"],
      ["dast"],
      ["दस्त"],
    ],
  },
  {
    id: "acidity_gerd",
    bodyLocation: "abdomen",
    groups: [["acidity"], ["gas"], ["heartburn"], ["khatti", "dakar"], ["एसिडिटी"], ["गैस"]],
  },
  {
    id: "joint_knee_pain",
    bodyLocation: "knee_or_joint",
    groups: [
      ["knee", "pain"],
      ["joint", "pain"],
      ["arthritis"],
      ["ghutne", "dard"],
      ["ghutne", "pain"],
      ["jodo", "dard"],
      ["घुटने", "दर्द"],
      ["जोड़ों", "दर्द"],
    ],
  },
  {
    id: "back_spine_pain",
    bodyLocation: "back_spine",
    groups: [
      ["back", "pain"],
      ["spine", "pain"],
      ["kamar", "dard"],
      ["kamar", "pain"],
      ["कमर", "दर्द"],
      ["पीठ", "दर्द"],
    ],
  },
  {
    id: "fracture_trauma",
    groups: [
      ["fracture"],
      ["broken", "bone"],
      ["haddi", "toot"],
      ["sprain"],
      ["हड्डी", "टूट"],
      ["मोच"],
    ],
  },
  {
    id: "urinary_symptoms",
    bodyLocation: "urinary",
    groups: [
      ["burning", "urine"],
      ["urine", "infection"],
      ["peshab", "jalan"],
      ["peshab", "dard"],
      ["peshab", "khoon"],
      ["पेशाब", "जलन"],
      ["पेशाब", "खून"],
    ],
  },
  {
    id: "kidney_stone_pain",
    bodyLocation: "urinary",
    groups: [["kidney", "stone"], ["pathri"], ["पथरी"]],
  },
  {
    id: "skin_rash_itching",
    bodyLocation: "skin",
    groups: [
      ["skin", "rash"],
      ["rash"],
      ["itching"],
      ["khujli"],
      ["kharish"],
      ["daane"],
      ["खुजली"],
      ["दाने"],
    ],
  },
  {
    id: "eye_vision",
    bodyLocation: "eye",
    groups: [
      ["eye", "pain"],
      ["blurry", "vision"],
      ["vision", "loss"],
      ["cataract"],
      ["motiyabind"],
      ["aankh", "dard"],
      ["aankh", "lal"],
      ["aankh", "dhundhla"],
      ["आंख"],
      ["मोतियाबिंद"],
      ["धुंधला"],
    ],
  },
  {
    id: "ear_throat_pain",
    bodyLocation: "ear_throat",
    groups: [
      ["ear", "pain"],
      ["sore", "throat"],
      ["throat", "pain"],
      ["tonsil"],
      ["tonsils"],
      ["sinus"],
      ["kaan", "dard"],
      ["gala", "dard"],
      ["gale", "dard"],
      ["कान", "दर्द"],
      ["गले", "दर्द"],
      ["टॉन्सिल"],
    ],
  },
  {
    id: "tooth_gum_pain",
    bodyLocation: "tooth_gum",
    groups: [
      ["toothache"],
      ["tooth", "pain"],
      ["gum", "pain"],
      ["daant", "dard"],
      ["daant", "pain"],
      ["masoode"],
      ["दांत", "दर्द"],
      ["मसूड़े"],
    ],
  },
  {
    id: "pregnancy_concern",
    bodyLocation: "pelvic_obgyn",
    groups: [
      ["pregnant"],
      ["pregnancy"],
      ["delivery"],
      ["garbh"],
      ["गर्भवती"],
      ["गर्भावस्था"],
      ["प्रसव"],
    ],
  },
  {
    id: "period_concern",
    bodyLocation: "pelvic_obgyn",
    groups: [["period"], ["periods"], ["mahavari"], ["माहवारी"]],
  },
  {
    id: "high_sugar",
    groups: [
      ["diabetes"],
      ["sugar", "high"],
      ["blood", "sugar"],
      ["sugar", "badh"],
      ["शुगर"],
      ["मधुमेह"],
    ],
  },
  {
    id: "weakness_fatigue",
    groups: [["weakness"], ["fatigue"], ["kamzori"], ["कमजोरी"], ["थकान"]],
  },
];

function extractDuration(normalizedText: string): string | undefined {
  const patterns: RegExp[] = [
    /\b(?:since|from|for)\s+(?:the\s+past\s+)?(\d+\s+(?:hour|hours|day|days|week|weeks|month|months)|yesterday|today\s+morning|last\s+night|morning)\b/i,
    /\b(\d+\s+(?:hour|hours|day|days|week|weeks|month|months|din|dinon|hafte|hafton|mahine|mahinon|ghante|saal)\s*(?:se|ago)?)\b/i,
    /\b(kal\s+se|aaj\s+subah\s+se|aaj\s+se|parson\s+se|raat\s+se|kaafi\s+din\s+se|kai\s+din\s+se)\b/i,
    /(\d+\s*(?:दिन|हफ्ते|सप्ताह|महीने|घंटे|साल)\s*से|कल\s*से|आज\s*सुबह\s*से|रात\s*से)/,
  ];
  for (const re of patterns) {
    const m = normalizedText.match(re);
    if (m) return (m[1] ?? m[0]).trim();
  }
  return undefined;
}

function extractSeverity(canonicalTokens: string[]): SymptomSeverity {
  if (
    canonicalTokens.some((t) =>
      [
        "severe",
        "extreme",
        "unbearable",
        "crushing",
        "intense",
        "bahut",
        "tez",
        "zyada",
        "गंभीर",
        "तेज",
        "बहुत",
        "असहनीय",
      ].includes(t)
    )
  ) {
    return "severe";
  }
  if (
    canonicalTokens.some((t) =>
      ["moderate", "beech", "medium"].includes(t)
    )
  ) {
    return "moderate";
  }
  if (
    canonicalTokens.some((t) =>
      ["mild", "slight", "little", "thoda", "halka", "हल्का", "थोड़ा", "थोड़ी"].includes(t)
    )
  ) {
    return "mild";
  }
  return "unknown";
}

function extractAgeGroup(normalizedText: string): PatientAgeGroup {
  if (
    /\b(?:newborn|infant|baby|toddler|bacha|bacche|shishu)\b/i.test(
      normalizedText
    ) ||
    /(?:नवजात|शिशु|बच्चा|बच्चे)/.test(normalizedText)
  ) {
    return "infant_child";
  }
  if (
    /\b(?:elderly|senior|buzurg|dada|dadi|nana|nani)\b/i.test(normalizedText) ||
    /(?:बुजुर्ग)/.test(normalizedText)
  ) {
    return "senior";
  }
  const ageMatch = normalizedText.match(
    /\b(\d{1,3})\s*(?:yr|yrs|year|years|saal|साल|वर्ष)(?:\s*old)?\b/i
  );
  if (ageMatch) {
    const age = Number(ageMatch[1]);
    if (Number.isFinite(age)) {
      if (age < 15) return "infant_child";
      if (age >= 60) return "senior";
      return "adult";
    }
  }
  return "unknown";
}

function extractQualifiersAndLocations(
  normalizedMsg: NormalizedMessage,
  baseLocations: Set<string>
): string[] {
  const qualifiers = new Set<string>();
  const joined = ` ${normalizedMsg.canonicalRomanText} `;

  if (
    /\bright\s+side\b|\bright\b|\bdayin\b|दाईं|दाहिनी/.test(
      normalizedMsg.canonicalRomanText
    ) &&
    normalizedMsg.intentSignals.replaceLateral !== "left"
  ) {
    qualifiers.add("right side");
    if (baseLocations.has("abdomen")) {
      baseLocations.delete("abdomen");
      baseLocations.add("abdomen_right");
    }
  }
  if (
    /\bleft\s+side\b|\bleft\b|\bbayin\b|बाईं/.test(
      normalizedMsg.canonicalRomanText
    ) &&
    normalizedMsg.intentSignals.replaceLateral !== "right"
  ) {
    qualifiers.add("left side");
    if (baseLocations.has("abdomen")) {
      baseLocations.delete("abdomen");
      baseLocations.add("abdomen_left");
    }
  }
  if (/walking|stairs|chalne|seedhi|चलने|सीढ़/.test(normalizedMsg.normalizedText)) {
    qualifiers.add("triggered by walking/stairs");
  }
  if (/eating|meal|khane|खाना|खाने/.test(normalizedMsg.normalizedText)) {
    qualifiers.add("related to meals");
  }
  if (/sudden|achanak|अचानक/.test(normalizedMsg.normalizedText)) {
    qualifiers.add("sudden onset");
  }
  if (joined.includes(" thoda ")) {
    qualifiers.add("mild/thoda");
  }

  return Array.from(qualifiers);
}

/**
 * Extracts structured, non-diagnostic clinical context and navigation flags
 * from a NormalizedMessage across English, Hindi, and Hinglish.
 */
export function extractFactsFromNormalized(
  normalizedMsg: NormalizedMessage
): ExtractedFacts {
  const symptoms: string[] = [];
  const negatedRedFlags: string[] = [];
  const bodyLocations = new Set<string>();

  const retractedSymptoms: string[] = [];

  for (const concept of SYMPTOM_CONCEPTS) {
    const res = matchConceptInClauses(normalizedMsg, concept.groups);
    if (res.matched) {
      symptoms.push(concept.id);
      if (concept.bodyLocation) {
        bodyLocations.add(concept.bodyLocation);
      }
    } else if (res.negated) {
      negatedRedFlags.push(concept.id);
      // Detect explicit correction/retraction like "ab fever nahi hai" or "no headache now"
      if (
        /\b(?:ab|now|nahi\s+hai|gone|resolved|chala\s+gaya|theek\s+ho\s+gaya|sorry|actually)\b|अब|नहीं\s*है|ठीक\s*हो/.test(
          normalizedMsg.canonicalRomanText
        ) ||
        normalizedMsg.normalizedText.includes("नहीं है")
      ) {
        retractedSymptoms.push(concept.id);
      }
    }
  }

  // Note: update normalizedMsg's intentSignals copy cleanly via local variables
  // Standalone location cues if patient says "pet mein" or "right knee" without explicit "pain" keyword match
  if (
    normalizedMsg.canonicalTokens.includes("pet") ||
    normalizedMsg.normalizedText.includes("पेट")
  ) {
    bodyLocations.add("abdomen");
  }
  if (
    normalizedMsg.canonicalTokens.includes("seene") ||
    normalizedMsg.canonicalTokens.includes("chhati") ||
    normalizedMsg.normalizedText.includes("सीने")
  ) {
    bodyLocations.add("chest");
  }
  if (
    normalizedMsg.canonicalTokens.includes("sir") &&
    !normalizedMsg.ambiguities.includes("ambiguous_term_sar_sir")
  ) {
    bodyLocations.add("head");
  } else if (normalizedMsg.normalizedText.includes("सिर")) {
    bodyLocations.add("head");
  }

  const qualifiers = extractQualifiersAndLocations(normalizedMsg, bodyLocations);
  const duration = extractDuration(normalizedMsg.normalizedText);
  const severity = extractSeverity(normalizedMsg.canonicalTokens);
  const ageGroup = extractAgeGroup(normalizedMsg.normalizedText);

  const pregnantMentioned =
    symptoms.includes("pregnancy_concern") ||
    /\b(?:pregnant|pregnancy|garbh)\b|गर्भवती|गर्भावस्था/.test(
      normalizedMsg.normalizedText
    );

  const costQueryRequested =
    /\b(?:cost|price|fee|fees|charges|kharcha|kitna|paisa|budget|pmjay|ayushman)\b|खर्च|कितना|कीमत/.test(
      normalizedMsg.canonicalRomanText
    );

  const hospitalQueryRequested =
    /\b(?:hospital|clinic|aspatal|doctor|dikhao|dikhana|specialist|opd|nearest|nazdeek)\b|अस्पताल|डॉक्टर|नजदीकी/.test(
      normalizedMsg.canonicalRomanText
    );

  return {
    symptoms,
    bodyLocations: Array.from(bodyLocations),
    duration,
    severity,
    qualifiers,
    negatedRedFlags,
    ageGroup,
    pregnantMentioned,
    costQueryRequested,
    hospitalQueryRequested,
    topicReset: normalizedMsg.intentSignals.isTopicReset,
    replaceLateral: normalizedMsg.intentSignals.replaceLateral,
    retractedSymptoms,
  };
}

/**
 * Stage 3 — Explicit Context Relevance Evaluation.
 * Determines whether the current message actually continues the prior topic/open prompt
 * or represents a boundary violation, random/unknown utterance, or fresh topic change.
 * Prevents context leakage (e.g. ADHD history bleeding into "You are sexy" or "dog").
 */
export function evaluateContextRelevance(
  normalizedMsg: NormalizedMessage,
  curFacts: ExtractedFacts,
  priorState?: Pick<ConversationState, "stage" | "activeTopic" | "openPromptKind" | "facts">
): ContextRelevanceResult {
  if (!priorState) {
    return { relevantToPrior: false, resetPriorContext: false, reason: "no_prior_state" };
  }

  const sig = normalizedMsg.intentSignals;
  const text = normalizedMsg.canonicalRomanText;

  // Hard resets on boundary insults/flirting, playful jokes, or explicit topic switches
  if (
    sig.isTopicReset ||
    sig.isBoundaryOrProfanity ||
    sig.isPlayfulOrMetaphorical ||
    sig.isConcerningStatement ||
    sig.isFillerOrUnclear
  ) {
    return {
      relevantToPrior: false,
      resetPriorContext: true,
      reason: "hard_topic_break_or_non_sequitur",
    };
  }

  // Standalone emotional declarations unrelated to symptoms break prior topic unless answering exhaustion/fear
  if (sig.isGreeting) {
    return {
      relevantToPrior: false,
      resetPriorContext: true,
      reason: "fresh_greeting",
    };
  }

  if (
    (sig.isLonelinessOrSadness ||
      sig.isFrustrated ||
      sig.isSelfDeprecation) &&
    curFacts.symptoms.length === 0
  ) {
    return {
      relevantToPrior: false,
      resetPriorContext: true,
      reason: "explicit_new_emotional_disclosure",
    };
  }

  // Relevance for open ADHD prompt: only continue if user actually mentions ADHD/focus/work/memory/testing
  if (priorState.openPromptKind === "adhd_experiences") {
    const adhdTopicSignal =
      sig.adhdDetailMentioned ||
      sig.isMentalHealthConcern ||
      sig.shortReplyPolarity !== undefined ||
      sig.askedAboutDoctorOrHelp ||
      /\b(?:work|study|school|college|task|tasks|memory|focus|attention|month|months|year|years|doctor|test|eval|psychiatrist|diagnos)\b/i.test(
        text
      );
    return adhdTopicSignal
      ? { relevantToPrior: true, resetPriorContext: false, reason: "adhd_followup" }
      : { relevantToPrior: false, resetPriorContext: true, reason: "unrelated_to_adhd" };
  }

  if (priorState.openPromptKind === "exhaustion_type") {
    const exSignal =
      sig.isExhausted ||
      curFacts.symptoms.length > 0 ||
      sig.shortReplyPolarity !== undefined ||
      /\b(?:physical|mental|mentally|physically|both|sleep|neend|work|kaam|tired|drained)\b/i.test(
        text
      );
    return exSignal
      ? { relevantToPrior: true, resetPriorContext: false, reason: "exhaustion_followup" }
      : { relevantToPrior: false, resetPriorContext: true, reason: "unrelated_to_exhaustion" };
  }

  if (priorState.openPromptKind === "happiness_share") {
    const happyFollowUpSignal =
      sig.isPositiveEmotion ||
      sig.isEmotionalDistress ||
      /\b(?:job|exam|work|family|pass|won|relocat|promotion|birthday|news|college|trip)\b/i.test(
        text
      );
    return happyFollowUpSignal
      ? { relevantToPrior: true, resetPriorContext: false, reason: "happiness_followup" }
      : { relevantToPrior: false, resetPriorContext: true, reason: "unrelated_to_happiness" };
  }

  if (priorState.openPromptKind === "fear_reason") {
    const fearFollowUpSignal =
      curFacts.symptoms.length > 0 ||
      sig.isEmotionalDistress ||
      /\b(?:mom|dad|mother|father|parent|exam|test|report|scan|mri|pain|hospital|family|future|money|result)\b/i.test(
        text
      );
    return fearFollowUpSignal
      ? { relevantToPrior: true, resetPriorContext: false, reason: "fear_followup" }
      : { relevantToPrior: false, resetPriorContext: true, reason: "unrelated_to_fear" };
  }

  // Symptom intake continuity: relevant if current turn has symptom/clinical details or continuation cues
  const hasClinicalContinuation =
    curFacts.symptoms.length > 0 ||
    curFacts.bodyLocations.length > 0 ||
    curFacts.duration !== undefined ||
    curFacts.severity !== "unknown" ||
    curFacts.qualifiers.length > 0 ||
    curFacts.ageGroup !== "unknown" ||
    curFacts.costQueryRequested ||
    curFacts.hospitalQueryRequested ||
    sig.shortReplyPolarity !== undefined ||
    sig.isWorsening ||
    sig.isContinuingPrior;

  if (priorState.facts.symptoms.length > 0 && !hasClinicalContinuation) {
    return {
      relevantToPrior: false,
      resetPriorContext: true,
      reason: "unrelated_non_medical_turn",
    };
  }

  return {
    relevantToPrior: hasClinicalContinuation,
    resetPriorContext: false,
    reason: hasClinicalContinuation ? "clinical_continuation" : "neutral_carry",
  };
}
