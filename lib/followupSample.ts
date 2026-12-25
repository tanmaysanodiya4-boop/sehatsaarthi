import type { FollowupReport, ReportValue } from "@/lib/followup";

/** Made-up reports of a kidney patient, for the demo hospital and for trying the follow-up form. Never mixed with real values. */
const row = (name: string, unit: string, low: number, high: number) => (value: number): ReportValue => ({ name, unit, low, high, value });
const hb = row("Hemoglobin", "g/dL", 12, 16.5);
const kidney = row("Serum Creatinine", "mg/dL", 0.6, 1.3);
const potassium = row("Potassium", "mmol/L", 3.5, 5.1);
const phosphorus = row("Phosphorus", "mg/dL", 2.5, 4.5);
const wbc = row("WBC Count", "/uL", 4000, 11000);

export const SAMPLE_REPORTS: Pick<FollowupReport, "before" | "after"> = {
  before: [hb(8.4), kidney(7.8), potassium(5.8), phosphorus(4.2), wbc(8400)],
  after: [hb(9.6), kidney(6.1), potassium(4.8), phosphorus(5.3), wbc(7900)],
};
