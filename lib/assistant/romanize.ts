/** Small text helpers shared by the name finder and our own language models. Pure functions, no data. */
import { normalizeDevanagari } from "./hinglishNormalizer";

const DEV_CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
const DEV_VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au",
};
const DEV_SIGNS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};

/** Rough Hindi to Roman spelling, good enough for fuzzy name matching ("हमीदिया" -> "hamidiya"). */
export function romanize(text: string): string {
  const s = normalizeDevanagari(text);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (DEV_CONSONANTS[ch]) {
      const next = s[i + 1] ?? "";
      out += DEV_CONSONANTS[ch];
      const endsWord = !/[\u0900-\u097F]/.test(next);
      if (!DEV_SIGNS[next] && next !== "्" && next !== "ं" && !endsWord) out += "a";
      if (next === "ं") out += "a";
    } else if (DEV_VOWELS[ch]) out += DEV_VOWELS[ch];
    else if (DEV_SIGNS[ch]) out += DEV_SIGNS[ch];
    else if (ch === "ं") out += "n";
    else if (ch === "्" || ch === "ः") continue;
    else out += ch;
  }
  return out;
}

export function words(text: string): string[] {
  return normalizeDevanagari(text.toLowerCase())
    .replace(/\bc[\s-]*section\b/g, "csection")
    .replace(/\bx[\s-]*ray\b/g, "xray")
    .replace(/\bct[\s-]*scan\b/g, "ctscan")
    .replace(/['’.]/g, "")
    .split(/[^a-z0-9\u0900-\u097F]+/)
    .filter(Boolean);
}
