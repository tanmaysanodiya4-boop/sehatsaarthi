import type { PiiCategory, ScrubbedResult } from "./types";

const PROTECTED_HELPLINES = new Set(["108", "112", "14416", "18008914416"]);

const NON_NAME_WORDS = new Set([
  "feeling",
  "having",
  "suffering",
  "experiencing",
  "getting",
  "facing",
  "taking",
  "unable",
  "feeling",
  "sick",
  "ill",
  "dizzy",
  "weak",
  "tired",
  "pregnant",
  "diabetic",
  "hypertensive",
  "worried",
  "scared",
  "fine",
  "okay",
  "better",
  "worse",
  "not",
  "very",
  "from",
  "here",
  "years",
  "year",
  "old",
  "male",
  "female",
  "hai",
  "hu",
  "hoon",
]);

function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, "");
}

/**
 * Scrubs emails, Indian phone numbers, Aadhaar/ABHA/MRN/UHID IDs, PIN codes, URLs,
 * and self-declared person names before optional server-side LLM calls.
 * Preserves clinical measurements (BP, temperature, age, sugar) and emergency helplines.
 */
export function scrubPii(text: string): ScrubbedResult {
  if (!text) {
    return { scrubbedText: "", redactedCount: 0, redactedCategories: [] };
  }

  let out = text;
  let redactedCount = 0;
  const categories = new Set<PiiCategory>();

  const applyReplace = (
    regex: RegExp,
    category: PiiCategory,
    replacer: string | ((match: string, ...args: string[]) => string)
  ) => {
    out = out.replace(regex, (...args) => {
      const fullMatch = String(args[0]);
      const replaced =
        typeof replacer === "function"
          ? replacer(fullMatch, ...args.slice(1).map((a) => String(a ?? "")))
          : replacer;
      if (replaced !== fullMatch) {
        redactedCount += 1;
        categories.add(category);
      }
      return replaced;
    });
  };

  // 1. Emails
  applyReplace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    "email",
    "[redacted-email]"
  );

  // 2. Web URLs
  applyReplace(/https?:\/\/[^\s]+|www\.[^\s]+/gi, "url", "[redacted-url]");

  // 3. ABHA 14-digit health IDs (XX-XXXX-XXXX-XXXX or explicitly prefixed ABHA numbers)
  applyReplace(
    /\b\d{2}[-\s]\d{4}[-\s]\d{4}[-\s]\d{4}\b/g,
    "abha_id",
    "[redacted-abha]"
  );
  applyReplace(
    /\b(?:abha|health\s*id)\s*(?:no|number|id|:)?\s*[:#-]?\s*[\d\s-]{12,18}\d\b/gi,
    "abha_id",
    "[redacted-abha]"
  );

  // 4. Hospital UHID / MRN / OPD / Registration IDs
  applyReplace(
    /\b(?:uhid|mrn|patient\s*id|reg(?:istration)?\s*(?:no|number|id)|opd\s*(?:no|id))\s*[:#-]?\s*[a-zA-Z0-9/-]{4,20}\b/gi,
    "uhid_or_mrn",
    "[redacted-patient-id]"
  );

  // 5. Aadhaar / 12-digit personal ID numbers (avoid touching BP/labs/dates)
  applyReplace(
    /(?:^|[^\d/.-])(\d{4}[-\s]?\d{4}[-\s]?\d{4})(?=$|[^\d/.-])/g,
    "aadhaar_or_12digit_id",
    (full, digitsGroup) => {
      const d = digitsOnly(digitsGroup);
      if (d.length !== 12 || PROTECTED_HELPLINES.has(d)) return full;
      return full.replace(digitsGroup, "[redacted-id]");
    }
  );

  // 6. Indian mobile/phone numbers (+91 or 10 digits starting 6-9, plus explicitly labeled phones)
  applyReplace(
    /(?:^|\s)(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?=\s|$|[,.!?])/g,
    "phone",
    (full) => {
      const d = digitsOnly(full);
      if (PROTECTED_HELPLINES.has(d)) return full;
      const leadingSpace = /^\s/.test(full) ? " " : "";
      return `${leadingSpace}[redacted-phone]`;
    }
  );
  applyReplace(
    /\b(?:phone|mobile|mob|whatsapp|contact\s*(?:no|number)|फ़ोन|मोबाइल)\s*(?:no|number|is|hai|:)?\s*[:#-]?\s*\+?\d[\d\s-]{6,14}\d\b/gi,
    "phone",
    (full) => {
      const d = digitsOnly(full);
      if (PROTECTED_HELPLINES.has(d)) return full;
      return "[redacted-phone]";
    }
  );

  // 7. Labeled PIN codes / postal addresses
  applyReplace(
    /\b(?:pin\s*(?:code)?|pincode|पिन(?:\s*कोड)?)\s*[:#-]?\s*\d{6}\b/gi,
    "pin_code",
    "[redacted-pincode]"
  );

  // 8. Self-declared person names (EN + Hinglish + Hindi Devanagari)
  // Uses explicit name introducers so symptom descriptions ("I am dizzy") are never stripped.
  applyReplace(
    /\b(my\s+name\s+is|patient(?:'s)?\s+name\s*(?:is|:)|mera\s+naam|meri\s+beti\s+ka\s+naam|mere\s+bete\s+ka\s+naam|patient\s+ka\s+naam)\s+([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)(?=\s+(?:hai|h|hain|is|and|aur)\b|[,.!?]|$)/gi,
    "person_name",
    (full, prefix, candidate) => {
      const firstWord = candidate.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
      if (NON_NAME_WORDS.has(firstWord)) return full;
      return `${prefix} [redacted-name]`;
    }
  );

  // Devanagari self-declared name ("मेरा नाम रमेश है")
  applyReplace(
    /(मेरा\s+नाम|मरीज़\s+का\s+नाम|मरीज\s+का\s+नाम)\s+([\u0900-\u097F]{2,20}(?:\s+[\u0900-\u097F]{2,20})?)(?=\s+(?:है|हैं)|[,.।!?]|$)/g,
    "person_name",
    (_full, prefix) => `${prefix} [redacted-name]`
  );

  // Capitalized English "I am Firstname [Lastname]" when not a symptom/adjective
  applyReplace(
    /\b(I\s+am|This\s+is)\s+([A-Z][a-z]{2,18}(?:\s+[A-Z][a-z]{2,18})?)(?=\s+(?:and|with|from|having|experiencing)\b|[,.!?]|$)/g,
    "person_name",
    (full, prefix, candidate) => {
      const firstWord = candidate.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
      if (NON_NAME_WORDS.has(firstWord)) return full;
      return `${prefix} [redacted-name]`;
    }
  );

  return {
    scrubbedText: out.replace(/\s{2,}/g, " ").trim(),
    redactedCount,
    redactedCategories: Array.from(categories),
  };
}

/**
 * Scrubs an array of bounded prior conversation turns before external cloud transfer.
 */
export function scrubHistoryForCloud(
  turns: Array<{ role: "user" | "assistant"; text: string }>
): {
  scrubbedTurns: Array<{ role: "user" | "assistant"; text: string }>;
  totalRedactions: number;
  redactedCategories: PiiCategory[];
} {
  let totalRedactions = 0;
  const allCats = new Set<PiiCategory>();

  const scrubbedTurns = turns.map((t) => {
    const res = scrubPii(t.text);
    totalRedactions += res.redactedCount;
    for (const c of res.redactedCategories) allCats.add(c);
    return { role: t.role, text: res.scrubbedText };
  });

  return {
    scrubbedTurns,
    totalRedactions,
    redactedCategories: Array.from(allCats),
  };
}
