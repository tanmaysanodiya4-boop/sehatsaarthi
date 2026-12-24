import type { FollowupReport, ReportValue } from "@/lib/followup";

/** Made-up reports for the demo hospital and for trying the follow-up form. Never mixed with real values. */
const row = (name: string, unit: string, low: number, high: number) => (value: number): ReportValue => ({ name, unit, low, high, value });
const hb = row("Hemoglobin", "g/dL", 12, 16.5);
const sugar = row("Fasting Blood Glucose", "mg/dL", 70, 99);
const kidney = row("Serum Creatinine", "mg/dL", 0.6, 1.3);
const wbc = row("WBC Count", "/uL", 4000, 11000);

export const SAMPLE_REPORTS: Pick<FollowupReport, "before" | "after"> = {
  before: [hb(9.1), sugar(168), kidney(1), wbc(8400)],
  after: [hb(10.8), sugar(131), kidney(1.4), wbc(7900)],
};
