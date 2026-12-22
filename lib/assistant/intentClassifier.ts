/**
 * Runs Saarthi's own intent model (ml/train_intent.py) in TypeScript: TF-IDF over character
 * n-grams plus logistic regression. Local, instant, and no cloud AI involved.
 */
import raw from "./intentModel.json";

export type UserIntent =
  | "booking" | "chat" | "compare" | "cost" | "find_care"
  | "health_info" | "hospital_care" | "open_page" | "scheme" | "symptom";

const model = raw as unknown as {
  classes: UserIntent[];
  ngram: [number, number];
  vocab: string[];
  idf: number[];
  coef: number[][];
  intercept: number[];
  samples: Array<{ text: string; probs: number[] }>;
};
const vocabIndex = new Map(model.vocab.map((g, i) => [g, i]));

export interface IntentGuess {
  intent: UserIntent;
  confidence: number;
}

/** Class probabilities for an already masked sentence (see maskEntities). */
export function intentProbabilities(masked: string): number[] {
  const tf = new Map<number, number>();
  for (const word of masked.toLowerCase().split(/\s+/).filter(Boolean)) {
    const w = Array.from(` ${word} `);
    for (let n = model.ngram[0]; n <= model.ngram[1]; n++) {
      for (let i = 0; i === 0 || i + n <= w.length; i++) {
        const id = vocabIndex.get(w.slice(i, i + n).join(""));
        if (id !== undefined) tf.set(id, (tf.get(id) ?? 0) + 1);
        if (i + n >= w.length) break;
      }
      if (n >= w.length) break; // short words are counted once, as scikit-learn does
    }
  }
  const x = [...tf].map(([id, count]) => [id, (1 + Math.log(count)) * model.idf[id]] as const);
  const norm = Math.sqrt(x.reduce((s, [, v]) => s + v * v, 0)) || 1;
  const scores = model.coef.map((row, c) => model.intercept[c] + x.reduce((s, [id, v]) => s + (row[id] * v) / norm, 0));
  const max = Math.max(...scores);
  const exp = scores.map((s) => Math.exp(s - max));
  const total = exp.reduce((a, b) => a + b, 0);
  return exp.map((e) => e / total);
}

export function guessIntent(masked: string): IntentGuess {
  const p = intentProbabilities(masked);
  const best = p.indexOf(Math.max(...p));
  return { intent: model.classes[best], confidence: p[best] };
}

export const intentModelSamples = model.samples;
