/**
 * Our own triage model (ml/triage/train_triage.py). It reads a message and gives:
 *   1. how likely it is that someone is in danger right now, and what kind of danger
 *   2. which hospital department fits
 * Small on purpose (logistic regression over letter groups and words): it runs on the phone and on
 * our server, needs no cloud AI, and nothing the user types leaves the app.
 *
 * It only ever ADDS to the fixed safety rules. It can raise an alarm the rules missed, never cancel one.
 */
import { cleanText, shares, textFeatures, unpack, type Head, type PackedHead } from "./linearModel";
import modelVersion from "./triageVersion.json";

export type DangerKind =
  | "heart attack" | "stroke" | "breathing" | "heavy bleeding or injury" | "unconscious or fit" | "poison or bite"
  | "burn or shock" | "pregnancy danger" | "sick baby" | "severe infection or dehydration"
  | "severe belly pain or blood" | "sugar emergency";

/** Small enough for a phone: danger only. */
export interface DangerModelFile {
  version: string;
  danger: PackedHead & { dangerClasses: number; alarmAt: number; careAt: number };
}
/** Used on our server: which department fits. */
export interface DepartmentModelFile {
  version: string;
  department: PackedHead;
}

let dangerFile: DangerModelFile["danger"] | null = null;
let dangerHead: Head | null = null;
let departmentHead: Head | null = null;

export function setDangerModel(file: DangerModelFile): void {
  dangerFile = file.danger;
  dangerHead = unpack(file.danger);
}
export function setDepartmentModel(file: DepartmentModelFile): void {
  departmentHead = unpack(file.department);
}

const top = (p: number[], to = p.length) => {
  let best = 0;
  for (let i = 1; i < to; i++) if (p[i] > p[best]) best = i;
  return best;
};

export interface DangerReading {
  /** 0 to 1: someone is in danger right now. */
  danger: number;
  kind: DangerKind;
  /** How much of the danger belongs to this kind. */
  kindShare: number;
  /** Strong enough to open the 108 screen. */
  alarm: boolean;
  /** Not that sure, but it should be seen by a doctor soon. */
  care: boolean;
}

/** "seene me dard nahi hai", "no fever": what the person says they do NOT have. "dard nahi ruk raha" stays. */
const DENIED_SIGNS =
  /(?:\b(?:sine|chati|chest|pet|sir|sar|gale) me )?\b(?:koi )?(?:dard|pain|pasina|chakar|bukhar|fever|ulti|vomiting|khun|bliding|behosh|dora|daura|sujan|lakva|chot|kamjori) (?:(?:to|bhi|bilkul|abhi|bahut|vagera) )*nahi\b(?! (?:ruk|ja|band|tham|kam|sah|seh|bardasht|thik|ho pa))(?: (?:hai|ho|hota|hoti|a|nikal|aya|ayi|hua|hui|raha|rahi|rahe|laga|lagi)\b)*|\b(?:no|not|vithout|without) (?:any |having |chest |severe |a )*(?:pain|fever|bliding|vomiting|sviting|dijines|injury|sveling|seijures?)\b/g;
/** The text the triage model reads. Training uses the same. */
export const triageText = (raw: string): string => cleanText(raw).replace(DENIED_SIGNS, " ").replace(/ {2,}/g, " ").trim();

const SHORT_ALARM = 0.8;

/** Null until the model is loaded; the fixed rules work on their own until then. */
export function readDanger(raw: string): DangerReading | null {
  if (!dangerHead || !dangerFile) return null;
  const text = triageText(raw);
  const p = shares(dangerHead, textFeatures(text));
  if (!p) return null;
  // Few words say little, and the fixed rules know the short cries for help: be surer first, and never guess from one or two.
  const count = text.split(" ").length;
  const alarmAt = count <= 2 ? 1.01 : count <= 4 ? Math.max(SHORT_ALARM, dangerFile.alarmAt) : dangerFile.alarmAt;
  const n = dangerFile.dangerClasses; // danger kinds come first in the class list
  const danger = p.slice(0, n).reduce((a, b) => a + b, 0);
  const k = top(p, n);
  return { danger, kind: dangerHead.classes[k] as DangerKind, kindShare: danger ? p[k] / danger : 0, alarm: danger >= alarmAt, care: danger >= dangerFile.careAt + (alarmAt - dangerFile.alarmAt) };
}

/** Best fitting departments, best first. "none" means it does not read like a health problem. */
export function readDepartments(raw: string): Array<{ specialty: string; share: number }> | null {
  if (!departmentHead) return null;
  const p = shares(departmentHead, textFeatures(triageText(raw)));
  return p && p.map((share, i) => ({ specialty: departmentHead!.classes[i], share })).sort((a, b) => b.share - a.share).slice(0, 3);
}

/** Browser: fetch the small file once, in the background, so danger is caught even if the internet drops later. */
let pending: Promise<void> | null = null;
export function loadDangerModel(): Promise<void> {
  if (dangerHead || typeof window === "undefined") return Promise.resolve();
  pending ??= fetch(`/model/triage_phone.json?v=${modelVersion.version}`) // a new model has a new address, so an old copy is never used
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j) => setDangerModel(j as DangerModelFile))
    .catch(() => { pending = null; }); // rules still protect; try again next time
  return pending;
}
