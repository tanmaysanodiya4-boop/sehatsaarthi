/**
 * The small engine behind our own language models (danger, department, what the user wants).
 * Logistic regression over letter groups, words and word pairs. Runs on the phone and on our server,
 * needs no cloud AI. Training code: ml/features.py and ml/packed_model.py.
 */
import { romanize, words } from "./romanize";

/* ---------- Text ---------- */

const SAME: Record<string, string> = {
  nhi: "nahi", nahin: "nahi", nai: "nahi", ni: "nahi", nehi: "nahi", nahee: "nahi", h: "hai", he: "hai", hei: "hai", hain: "hai", hn: "hai", ha: "hai",
  me: "me", mein: "me", men: "me", mai: "me", main: "me", mei: "me", m: "me", mn: "me", ko: "ko", koo: "ko", rha: "raha", rhaa: "raha", rhi: "rahi", rhe: "rahe",
  gya: "gaya", gyi: "gayi", gye: "gaye", gai: "gayi", bhot: "bahut", bohot: "bahut", bht: "bahut", bohat: "bahut", bahot: "bahut", boht: "bahut",
  saas: "sans", sas: "sans", sanse: "sans", kr: "kar", krna: "karna", krdo: "kardo", kro: "karo", plz: "please", pls: "please", hosh: "hosh", hath: "hath",
};

/** One spelling for many: "seene", "sine" and "सीने" all become "sine". Must stay in step with training. */
function plain(word: string): string {
  const w = /[\u0900-\u097F]/.test(word) ? romanize(word) : word;
  if (/^\d+$/.test(w)) return w.length === 1 ? "1num" : w.length === 2 ? "2num" : "3num";
  const s = w
    .replace(/ee|ii|ea(?=[^r]|$)/g, "i").replace(/oo|uu/g, "u").replace(/a{2,}/g, "a")
    .replace(/ph/g, "f").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/ck/g, "k")
    .replace(/chh/g, "ch").replace(/(.)\1+/g, "$1");
  return SAME[w] ?? SAME[s] ?? s;
}

/** The exact text our models are trained on. */
export function cleanText(raw: string): string {
  return words(raw.normalize("NFC")).map(plain).filter(Boolean).slice(0, 90).join(" ");
}

/** Letter groups inside words, whole words, and words that stand next to or near each other. */
export function textFeatures(prepared: string): Map<string, number> {
  const f = new Map<string, number>();
  const add = (k: string) => f.set(k, (f.get(k) ?? 0) + 1);
  const toks = prepared.split(" ").filter(Boolean);
  toks.forEach((t, i) => {
    add(`=${t}`);
    const w = ` ${t} `;
    for (let n = 3; n <= 5; n++) for (let k = 0; k + n <= w.length; k++) add(w.slice(k, k + n));
    if (toks[i + 1]) add(`${t}+${toks[i + 1]}`);
    if (toks[i + 2]) add(`${t}~${toks[i + 2]}`);
  });
  return f;
}

/* ---------- Model ---------- */

export interface PackedHead {
  classes: string[];
  vocab: string[];
  /** idf x 1000 */
  idf: number[];
  intercept: number[];
  /** Largest weight of each class; weights are stored as whole numbers from -127 to 127. */
  scale: number[];
  /** classes x features, one signed byte each, base64. */
  weights: string;
}

export interface Head {
  classes: string[];
  index: Map<string, number>;
  idf: number[];
  intercept: number[];
  scale: number[];
  w: Int8Array;
}
export function unpack(h: PackedHead): Head {
  const bin = atob(h.weights);
  const w = new Int8Array(bin.length);
  for (let i = 0; i < bin.length; i++) w[i] = (bin.charCodeAt(i) << 24) >> 24;
  return { classes: h.classes, index: new Map(h.vocab.map((v, i) => [v, i])), idf: h.idf, intercept: h.intercept, scale: h.scale, w };
}

/** Class shares (adding up to 1), or null when it knows too little of the message to judge. */
export function shares(h: Head, found: Map<string, number>): number[] | null {
  const x: Array<[number, number]> = [];
  for (const [k, n] of found) {
    const id = h.index.get(k);
    if (id !== undefined) x.push([id, (1 + Math.log(n)) * (h.idf[id] / 1000)]);
  }
  if (x.length < 3) return null;
  const norm = Math.sqrt(x.reduce((s, [, v]) => s + v * v, 0));
  const size = h.index.size;
  const scores = h.classes.map((_, c) => {
    let s = 0;
    for (const [id, v] of x) s += h.w[c * size + id] * v;
    return h.intercept[c] + (s * h.scale[c]) / 127 / norm;
  });
  const max = Math.max(...scores);
  const e = scores.map((s) => Math.exp(s - max));
  const total = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / total);
}
