import {
  findReferenceDefinition,
  type ReferenceTestDefinition,
} from "./referenceRanges";
import { analyze } from "./symptomEngine";
import {
  buildFindingsGuidance,
  rankSpecialtiesFromFindings,
  type HonestReportGuidance,
  type RankedFindingSpecialty,
} from "./findingsToSpecialty";
import type { Lang } from "./i18n";

export type ValueStatus = "normal" | "borderline" | "high" | "low" | "critical";

export interface ParsedReportItem {
  id: string;
  rawName: string;
  normalizedName: string;
  value: number;
  unit: string;
  rangeLow?: number;
  rangeHigh?: number;
  rangeSource: "report" | "indicative-adult" | "none";
}

export interface ClassifiedReportItem extends ParsedReportItem {
  status: ValueStatus;
  explanationEn: string;
  explanationHi: string;
  definition?: ReferenceTestDefinition;
}

export interface ReportAnalysis {
  items: ClassifiedReportItem[];
  attentionList: ClassifiedReportItem[];
  hasCritical: boolean;
  suggestedSpecialty: string;
  rankedSpecialties: RankedFindingSpecialty[];
  honestGuidance: HonestReportGuidance;
  suggestedTreatmentId?: string;
  counts: Record<ValueStatus, number>;
  staticSummaryEn: string;
  staticSummaryHi: string;
}

export interface SyntheticReportSample {
  id: "cbc_sugar_lipid" | "thyroid" | "liver_kidney";
  labelEn: string;
  labelHi: string;
  rawText: string;
}

/**
 * 3 realistic SYNTHETIC lab reports for instant zero-OCR demo testing.
 */
export const SYNTHETIC_REPORT_SAMPLES: SyntheticReportSample[] = [
  {
    id: "cbc_sugar_lipid",
    labelEn: "CBC + Blood Sugar & Cholesterol (Sample 1)",
    labelHi: "सीबीसी + ब्लड शुगर और कोलेस्ट्रॉल (उदाहरण 1)",
    rawText: `SYNTHETIC DIAGNOSTIC REPORT - CBC, SUGAR & LIPID PANEL
Hemoglobin (Hb): 10.4 g/dL (12.0 - 16.5)
WBC Count (TLC): 8400 /uL (4000 - 11000)
Platelet Count: 2.3 lakh/uL (1.5 - 4.5)
Fasting Blood Glucose (FBS): 142 mg/dL (70 - 99)
HbA1c: 6.1 % (4.0 - 5.6)
Total Cholesterol: 238 mg/dL (120 - 200)
LDL Cholesterol: 132 mg/dL (50 - 100)`,
  },
  {
    id: "thyroid",
    labelEn: "Thyroid Panel — TSH, FT4, FT3 (Sample 2)",
    labelHi: "थायरॉइड पैनल — TSH, FT4, FT3 (उदाहरण 2)",
    rawText: `SYNTHETIC ENDOCRINE PANEL - THYROID PROFILE
TSH (Thyroid Stimulating Hormone): 11.8 uIU/mL (0.4 - 4.2)
Free T4 (FT4): 0.62 ng/dL (0.8 - 1.8)
Free T3 (FT3): 2.9 pg/mL (2.3 - 4.2)`,
  },
  {
    id: "liver_kidney",
    labelEn: "Liver & Kidney Panel — KFT / LFT (Sample 3)",
    labelHi: "लिवर और किडनी पैनल — KFT / LFT (उदाहरण 3)",
    rawText: `SYNTHETIC BIOCHEMISTRY REPORT - LIVER & KIDNEY PANEL
Serum Creatinine: 3.4 mg/dL (0.6 - 1.3)
Blood Urea: 68 mg/dL (15 - 45)
SGPT (ALT): 96 U/L (7 - 45)
SGOT (AST): 44 U/L (8 - 40)
Total Bilirubin: 1.3 mg/dL (0.2 - 1.2)`,
  },
];

const IGNORE_REPORT_LINES =
  /^(?:patient|age|gender|referred|doctor|sample\s*(?:id|date|type|collected)|collected|reported|uhid|lab\s*no|synthetic|diagnostic\s*report|biochemistry|endocrine|page\s+\d+|date|time)\b/i;

/**
 * Converts Devanagari digits (०-९) into standard ASCII digits (0-9) for bilingual OCR parsing.
 */
export function normalizeDevanagariDigits(text: string): string {
  const devaZero = 0x0966;
  return text.replace(/[\u0966-\u096F]/g, (ch) =>
    String(ch.charCodeAt(0) - devaZero)
  );
}

/**
 * Parses raw OCR or pasted report text into structured test lines AND records
 * any non-header lines that could not be parsed cleanly.
 */
export function parseReportTextDetailed(rawText: string): {
  items: ParsedReportItem[];
  unreadableLines: string[];
} {
  const lines = normalizeDevanagariDigits(rawText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: ParsedReportItem[] = [];
  const unreadableLines: string[] = [];

  lines.forEach((line, idx) => {
    if (line.startsWith("SYNTHETIC ")) return;
    if (IGNORE_REPORT_LINES.test(line) && !/[:\d].*\d/.test(line)) return;

    let working = line;
    let printedLow: number | undefined;
    let printedHigh: number | undefined;

    const rangeMatch = working.match(
      /[\(\[]?\s*(\d+(?:\.\d+)?)\s*[-–to]+\s*(\d+(?:\.\d+)?)\s*[\)\]]?\s*$/i
    );
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
        printedLow = a;
        printedHigh = b;
        working = working.slice(0, rangeMatch.index).trim();
      }
    }

    const valueMatch = working.match(
      /[:\-\s]\s*(\d+(?:\.\d+)?)\s*([a-zA-Zµ/%]+(?:\/[a-zA-Zµ]+)?)?\s*$/
    );
    if (!valueMatch) {
      unreadableLines.push(line);
      return;
    }

    const value = Number(valueMatch[1]);
    if (!Number.isFinite(value)) {
      unreadableLines.push(line);
      return;
    }

    const rawName = working
      .slice(0, valueMatch.index)
      .replace(/[:\-–|]+$/, "")
      .trim();

    if (rawName.length < 2) {
      unreadableLines.push(line);
      return;
    }

    const def = findReferenceDefinition(rawName);
    const unit = valueMatch[2]?.trim() || def?.unit || "";

    const rangeLow =
      printedLow !== undefined ? printedLow : def?.rangeLow;
    const rangeHigh =
      printedHigh !== undefined ? printedHigh : def?.rangeHigh;

    const rangeSource: ParsedReportItem["rangeSource"] =
      printedLow !== undefined && printedHigh !== undefined
        ? "report"
        : def
        ? "indicative-adult"
        : "none";

    parsed.push({
      id: `rep-${idx}-${parsed.length + 1}`,
      rawName,
      normalizedName: def?.canonicalName ?? rawName,
      value,
      unit,
      rangeLow,
      rangeHigh,
      rangeSource,
    });
  });

  return { items: parsed, unreadableLines };
}

/**
 * Backward-compatible report parser returning parsed items array.
 */
export function parseReportText(rawText: string): ParsedReportItem[] {
  return parseReportTextDetailed(rawText).items;
}

/**
 * Pure deterministic range classifier (zero AI guessing).
 */
export function classifyReportValue(
  value: number,
  rangeLow?: number,
  rangeHigh?: number,
  criticalLow?: number,
  criticalHigh?: number
): ValueStatus {
  if (criticalLow !== undefined && value <= criticalLow) return "critical";
  if (criticalHigh !== undefined && value >= criticalHigh) return "critical";

  if (rangeLow === undefined || rangeHigh === undefined) return "normal";

  if (value >= rangeLow && value <= rangeHigh) return "normal";

  const span = Math.max(0.1, rangeHigh - rangeLow);
  const borderlineMargin = span * 0.15;

  if (value > rangeHigh) {
    if (value >= rangeHigh * 2.2) return "critical";
    if (value <= rangeHigh + borderlineMargin) return "borderline";
    return "high";
  }

  if (rangeLow > 0 && value <= rangeLow * 0.5) return "critical";
  if (value >= rangeLow - borderlineMargin) return "borderline";
  return "low";
}

const SEVERITY_RANK: Record<ValueStatus, number> = {
  critical: 0,
  high: 1,
  low: 1,
  borderline: 2,
  normal: 3,
};

/**
 * Analyzes parsed report rows, ranks flagged items and specialties by severity,
 * attaches honest deterministic guidance, and maps treatments cleanly.
 */
export function analyzeReport(
  items: ParsedReportItem[],
  lang: Lang = "en"
): ReportAnalysis {
  const counts: Record<ValueStatus, number> = {
    normal: 0,
    borderline: 0,
    high: 0,
    low: 0,
    critical: 0,
  };

  const classified: ClassifiedReportItem[] = items.map((item) => {
    const def =
      findReferenceDefinition(item.normalizedName) ??
      findReferenceDefinition(item.rawName);

    const status = classifyReportValue(
      item.value,
      item.rangeLow,
      item.rangeHigh,
      def?.criticalLow,
      def?.criticalHigh
    );
    counts[status] += 1;

    let explanationEn = "This value is within the reference range shown.";
    let explanationHi = "यह मान दी गई संदर्भ सीमा के भीतर है।";

    if (status !== "normal") {
      if (def) {
        explanationEn = def.explanations[status].en;
        explanationHi = def.explanations[status].hi;
      } else {
        explanationEn =
          status === "critical"
            ? "This result is strongly outside the listed reference range — please consult a doctor promptly."
            : "This result is outside the listed reference range — please review it with a doctor.";
        explanationHi =
          status === "critical"
            ? "यह परिणाम संदर्भ सीमा से काफी बाहर है — कृपया जल्द डॉक्टर को दिखाएं।"
            : "यह परिणाम संदर्भ सीमा से बाहर है — कृपया डॉक्टर से इसकी समीक्षा कराएं।";
      }
    }

    return {
      ...item,
      status,
      explanationEn,
      explanationHi,
      definition: def,
    };
  });

  const attentionList = classified
    .filter((it) => it.status !== "normal")
    .sort((a, b) => SEVERITY_RANK[a.status] - SEVERITY_RANK[b.status]);

  const hasCritical = counts.critical > 0;

  const rankedSpecialties = rankSpecialtiesFromFindings(
    attentionList.map((a) => ({
      normalizedName: a.normalizedName,
      status: a.status,
    }))
  );

  const primaryHospitalSpecialty =
    rankedSpecialties[0]?.hospitalSpecialty ?? "General Medicine";

  const symptomCueText = attentionList
    .map((it) => it.definition?.symptomCue ?? it.normalizedName)
    .join(" ");
  const engineRes = analyze(symptomCueText || "general checkup", lang);

  const suggestedSpecialty = rankedSpecialties[0]?.hospitalSpecialty ?? engineRes.primarySpecialty;
  const honestGuidance = buildFindingsGuidance({
    flagged: attentionList.map((a) => ({
      normalizedName: a.normalizedName,
      status: a.status,
    })),
    rankedSpecialties,
    hasCritical,
    lang,
  });

  const flaggedNames = attentionList.map((a) => a.normalizedName).join(", ");

  const staticSummaryEn =
    attentionList.length === 0
      ? `All ${items.length} parsed values are within the listed reference ranges. Share the full report with your doctor during routine follow-up.`
      : `Out of ${items.length} tests reviewed, ${attentionList.length} ${
          attentionList.length === 1 ? "value needs" : "values need"
        } attention (${flaggedNames}). ${
          hasCritical
            ? "At least one value is in a critical range — please see a doctor soon."
            : "Review these flagged readings with a specialist in " +
              primaryHospitalSpecialty +
              "."
        }`;

  const staticSummaryHi =
    attentionList.length === 0
      ? `कुल ${items.length} जांचों में सभी मान संदर्भ सीमा के भीतर हैं। नियमित फॉलो-अप के दौरान अपने डॉक्टर को पूरी रिपोर्ट दिखाएं।`
      : `कुल ${items.length} जांचों में से ${attentionList.length} मानों पर ध्यान देने की आवश्यकता है (${flaggedNames})। ${
          hasCritical
            ? "कम से कम एक मान गंभीर स्तर पर है — कृपया जल्द डॉक्टर से मिलें।"
            : `${primaryHospitalSpecialty} विशेषज्ञ से इन परिणामों की समीक्षा कराएं।`
        }`;

  return {
    items: classified,
    attentionList,
    hasCritical,
    suggestedSpecialty,
    rankedSpecialties,
    honestGuidance,
    suggestedTreatmentId: engineRes.suggestedTreatmentId,
    counts,
    staticSummaryEn,
    staticSummaryHi,
  };
}
