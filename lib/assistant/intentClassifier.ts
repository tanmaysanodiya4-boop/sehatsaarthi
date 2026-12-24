/**
 * Runs Saarthi's own intent model (ml/train_intent.py): what does the user want to do?
 * Local, instant, and no cloud AI involved.
 */
import raw from "./intentModel.json";
import { cleanText, shares, textFeatures, unpack, type PackedHead } from "./linearModel";

export type UserIntent =
  | "booking" | "chat" | "compare" | "cost" | "find_care"
  | "health_info" | "hospital_care" | "open_page" | "scheme" | "symptom";

const model = raw as PackedHead & { samples: Array<{ text: string; probs: number[] }> };
const head = unpack(model);

export interface IntentGuess {
  intent: UserIntent;
  confidence: number;
}

/** Class probabilities for an already masked sentence (see maskEntities). Even when it knows none of the words. */
export function intentProbabilities(masked: string): number[] {
  return shares(head, textFeatures(cleanText(masked))) ?? head.classes.map(() => 1 / head.classes.length);
}

export function guessIntent(masked: string): IntentGuess {
  const p = intentProbabilities(masked);
  const best = p.indexOf(Math.max(...p));
  return { intent: head.classes[best] as UserIntent, confidence: p[best] };
}

export const intentModelSamples = model.samples;
