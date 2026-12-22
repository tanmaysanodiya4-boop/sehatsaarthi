import type { TaskContext } from "./types";

const ID = /^[A-Za-z0-9_.:-]{1,80}$/;

/** The browser sends this back each turn, so accept only the fields and shapes we wrote. */
export function sanitizeTaskContext(raw: unknown): TaskContext | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const id = (v: unknown) => (typeof v === "string" && ID.test(v) ? v : undefined);
  return {
    problemKey: id(r.problemKey),
    treatmentId: id(r.treatmentId),
    hospitalId: id(r.hospitalId),
    city: typeof r.city === "string" && /^[A-Za-z ]{2,40}$/.test(r.city) ? r.city : undefined,
    awaiting: r.awaiting === "hospital" ? "hospital" : undefined,
    options: Array.isArray(r.options) ? r.options.map(id).filter((v): v is string => Boolean(v)).slice(0, 6) : undefined,
    wantsCost: r.wantsCost === true ? true : undefined,
  };
}
