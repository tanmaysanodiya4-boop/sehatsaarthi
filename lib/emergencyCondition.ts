/**
 * Guess the emergency type from what the person wrote (English, Hindi or Hinglish),
 * so the one-tap alert can be sent without filling a form. "other" when unsure.
 */
import { readDanger, type DangerKind } from "./assistant/triageModel";

export type EmergencyCondition =
  | "cardiac"
  | "stroke"
  | "accident"
  | "breathing"
  | "pregnancy"
  | "other";

const RULES: Array<{ condition: EmergencyCondition; words: RegExp }> = [
  { condition: "pregnancy", words: /pregnan|labou?r pain|delivery|garbh|प्रसव|गर्भ|bleeding.*(pregnan|baby)/i },
  { condition: "cardiac", words: /chest|heart|h[ea]a?rt\s*att|seene|seena|सीने|छाती|dil|दिल|cardiac/i },
  { condition: "stroke", words: /stroke|face (droop|tedha)|slurred|weakness on one|lakwa|लकवा|muh tedha|मुंह टेढ़ा|paralys/i },
  { condition: "breathing", words: /breath|saans|सांस|साँस|choking|dam ghut|asthma|दम/i },
  { condition: "accident", words: /accident|acc?id[ea]nt|ex?ident|takkar|hit by|stab|chaku|एक्सीडेंट|दुर्घटना|injur|bleed|khoon|खून|fracture|fall|gir gay|chot|चोट|burn|jal gay|हादसा/i },
];

const FROM_MODEL: Partial<Record<DangerKind, EmergencyCondition>> = {
  "heart attack": "cardiac",
  stroke: "stroke",
  breathing: "breathing",
  "heavy bleeding or injury": "accident",
  "burn or shock": "accident",
  "pregnancy danger": "pregnancy",
};

export function guessEmergencyCondition(text: string | null | undefined): EmergencyCondition {
  if (!text) return "other";
  for (const r of RULES) {
    if (r.words.test(text)) return r.condition;
  }
  const read = readDanger(text);
  return (read?.alarm && read.kindShare >= 0.45 && FROM_MODEL[read.kind]) || "other";
}

export const EMERGENCY_CONDITIONS: EmergencyCondition[] = [
  "cardiac",
  "breathing",
  "stroke",
  "accident",
  "pregnancy",
  "other",
];

export function isEmergencyCondition(v: string | null | undefined): v is EmergencyCondition {
  return Boolean(v && (EMERGENCY_CONDITIONS as string[]).includes(v));
}
