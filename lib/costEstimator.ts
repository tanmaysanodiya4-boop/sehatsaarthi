import {
  getCities,
  getCostFactors,
  getTreatmentById,
} from "./data";
import { formulaPrice, predictCost, rangeQuantiles, type AgeBand, type ModelInput } from "./costModel";
import type { City, CityTier, HospitalType, RoomType, Treatment } from "./types";

export interface EstimateRequest {
  treatmentId: string;
  city: City;
  cityTier?: CityTier;
  hospitalType: HospitalType;
  roomType: RoomType;
  stayDays?: number;
  ageBand?: AgeBand;
  /** Optional hydrated treatment (e.g. from live Supabase DB beyond the 20 offline JSON rows). */
  treatmentOverride?: Treatment;
}

export interface HiddenCostItem {
  id: string;
  labelEn: string;
  labelHi: string;
  probabilityPct: number;
  estimatedAmount: number;
}

export interface FeatureImportanceItem {
  key: string;
  importancePct: number;
}

export interface CityCostComparisonItem {
  city: City;
  mlEstimate: number;
  formulaBaseline: number;
}

export interface CostEstimationOutput {
  treatment: Treatment;
  input: {
    city: City;
    cityTier: CityTier;
    hospitalType: HospitalType;
    roomType: RoomType;
    stayDays: number;
    ageBand: AgeBand;
  };
  mlEstimate: number;
  formulaBaseline: number;
  range: {
    low: number;
    high: number;
    bandPercent: number;
  };
  confidencePercent: number;
  confidenceLabel: "High" | "Moderate" | "Low";
  comboSupportCount: number;
  itemized: {
    consultation: number;
    diagnostics: number;
    procedure: number;
    medicines: number;
    followUp: number;
  };
  hiddenCosts: HiddenCostItem[];
  featureImportances: FeatureImportanceItem[];
  cityComparison: CityCostComparisonItem[];
  modelMetrics: {
    maeInr: number;
    r2Inr: number;
    trainRows: number;
  };
  sourceNote: string;
}

const DEFAULT_CITY_TIER: Record<City, CityTier> = {
  Bhopal: "Tier 2",
  Indore: "Tier 2",
  Jabalpur: "Tier 2",
};

/**
 * Generates likely out-of-pocket add-on expenses calibrated to the procedure.
 */
function buildHiddenCosts(
  treatment: Treatment,
  mlEstimate: number,
  stayDays: number,
  hospitalType: HospitalType
): HiddenCostItem[] {
  const isInpatient = stayDays > 0;
  const privateSurge = hospitalType === "private" ? 1.2 : hospitalType === "trust" ? 0.9 : 0.6;

  if (treatment.sensitive && treatment.breakdown.medicines === 0) {
    return [
      {
        id: "follow-up-sessions",
        labelEn: "Recommended follow-up counselling / review sessions",
        labelHi: "अनुशंसित फॉलो-अप परामर्श या सत्र",
        probabilityPct: 65,
        estimatedAmount: Math.round(Math.max(400, 600 * privateSurge)),
      },
      {
        id: "support-assessments",
        labelEn: "Additional standardized assessment (if advised by clinician)",
        labelHi: "चिकित्सक सलाह पर अतिरिक्त मनोवैज्ञानिक मूल्यांकन",
        probabilityPct: 30,
        estimatedAmount: Math.round(Math.max(400, mlEstimate * 0.12)),
      },
    ];
  }

  const items: HiddenCostItem[] = [
    {
      id: "extra-diagnostics",
      labelEn: "Additional / repeat lab & imaging tests",
      labelHi: "अतिरिक्त या दोबारा लैब व इमेजिंग जांच",
      probabilityPct: isInpatient ? 45 : 30,
      estimatedAmount: Math.round(Math.max(400, mlEstimate * 0.08 * privateSurge)),
    },
    {
      id: "post-meds",
      labelEn: "Post-discharge medicines & consumables",
      labelHi: "डिस्चार्ज के बाद दवाइयां और चिकित्सा सामग्री",
      probabilityPct: isInpatient ? 75 : 55,
      estimatedAmount: Math.round(Math.max(350, mlEstimate * 0.07)),
    },
    {
      id: "follow-up-visits",
      labelEn: "Follow-up OPD visits & dressing/rehab",
      labelHi: "फॉलो-अप ओपीडी परामर्श और रिकवरी देखभाल",
      probabilityPct: 65,
      estimatedAmount: Math.round(Math.max(300, 550 * privateSurge * (isInpatient ? 2 : 1))),
    },
  ];

  if (isInpatient) {
    items.splice(1, 0, {
      id: "extended-stay",
      labelEn: "Extended hospital stay (+1 to 2 days)",
      labelHi: "अस्पताल में अतिरिक्त भर्ती (+1 से 2 दिन)",
      probabilityPct: 28,
      estimatedAmount: Math.round(Math.max(1200, (mlEstimate / Math.max(1, stayDays)) * 0.65)),
    });
  }

  return items;
}

/**
 * Computes ML-powered cost estimate, formula baseline, confidence interval,
 * itemized breakdown, hidden costs, feature importances, and city comparison.
 */
export function estimate(req: EstimateRequest): CostEstimationOutput | null {
  const treatment = req.treatmentOverride ?? getTreatmentById(req.treatmentId);
  if (!treatment) return null;

  const cityTier = req.cityTier ?? DEFAULT_CITY_TIER[req.city] ?? "Tier 2";
  const stayDays = req.stayDays ?? treatment.typicalStayDays;
  const ageBand: AgeBand = req.ageBand ?? "18-35";

  // 1. Hybrid estimate: pricing formula x correction learned by gradient boosting
  const modelInput: ModelInput = {
    treatment_id: treatment.id,
    city: req.city,
    city_tier: cityTier,
    hospital_type: req.hospitalType,
    room_type: req.roomType,
    stay_days: stayDays,
    patient_age_band: ageBand,
    base_price: treatment.basePrice,
  };
  const mlResult = predictCost(modelInput);

  const mlEstimate = mlResult.predictedInr;

  // 2. Transparent Formula Baseline: base × city × hospitalType × room
  const formulaBaseline = Math.round(formulaPrice(modelInput));

  // 3. 80% range measured on held-out cases, never narrower than ±15%
  //    (the training data is synthetic, so real bills will vary at least that much).
  const { q10, q90 } = rangeQuantiles(stayDays);
  const lowFraction = Math.max(0.15, 1 - Math.exp(q10));
  const highFraction = Math.max(0.15, Math.exp(q90) - 1);
  const low = Math.round(mlEstimate * (1 - lowFraction));
  const high = Math.round(mlEstimate * (1 + highFraction));
  const bandPercent = Math.round(Math.max(lowFraction, highFraction) * 100);

  // 4. Data-driven Confidence % based on empirical training support
  const support = mlResult.comboSupport;
  let confidencePercent: number;
  if (support >= 14) {
    confidencePercent = Math.min(94, 86 + Math.floor((support - 14) / 3));
  } else if (support >= 7) {
    confidencePercent = 76 + (support - 7);
  } else if (support >= 3) {
    confidencePercent = 66 + (support - 3) * 2;
  } else {
    confidencePercent = 58 + support * 2;
  }

  const confidenceLabel: "High" | "Moderate" | "Low" =
    confidencePercent >= 82
      ? "High"
      : confidencePercent >= 70
      ? "Moderate"
      : "Low";

  // 5. Itemized breakdown derived from treatment percentages applied to mlEstimate
  const b = treatment.breakdown;
  const consultation = Math.round((mlEstimate * b.consultation) / 100);
  const diagnostics = Math.round((mlEstimate * b.diagnostics) / 100);
  const procedure = Math.round((mlEstimate * b.procedure) / 100);
  const medicines = Math.round((mlEstimate * b.medicines) / 100);
  // Assign followUp remainder so all 5 line items sum cleanly to mlEstimate
  const followUp = Math.max(
    0,
    mlEstimate - (consultation + diagnostics + procedure + medicines)
  );

  // 6. Explainable feature importances (sorted descending)
  const featureImportances: FeatureImportanceItem[] = Object.entries(
    mlResult.featureImportances
  )
    .map(([key, val]) => ({
      key,
      importancePct: Math.round(val * 1000) / 10,
    }))
    .sort((a, b) => b.importancePct - a.importancePct);

  // 7. Cross-city mini comparison (Bhopal vs Indore vs Jabalpur)
  const cityComparison: CityCostComparisonItem[] = getCities().map((c) => {
    const cityInput: ModelInput = { ...modelInput, city: c, city_tier: DEFAULT_CITY_TIER[c] };
    return {
      city: c,
      mlEstimate: predictCost(cityInput).predictedInr,
      formulaBaseline: Math.round(formulaPrice(cityInput)),
    };
  });

  return {
    treatment,
    input: {
      city: req.city,
      cityTier,
      hospitalType: req.hospitalType,
      roomType: req.roomType,
      stayDays,
      ageBand,
    },
    mlEstimate,
    formulaBaseline,
    range: {
      low,
      high,
      bandPercent,
    },
    confidencePercent,
    confidenceLabel,
    comboSupportCount: support,
    itemized: {
      consultation,
      diagnostics,
      procedure,
      medicines,
      followUp,
    },
    hiddenCosts: buildHiddenCosts(
      treatment,
      mlEstimate,
      stayDays,
      req.hospitalType
    ),
    featureImportances,
    cityComparison,
    modelMetrics: {
      maeInr: mlResult.metrics.maeInr,
      r2Inr: mlResult.metrics.r2Inr,
      trainRows: mlResult.metrics.trainRows,
    },
    sourceNote: "Indicative estimate from a synthetic dataset. Not a quote.",
  };
}

/**
 * The model's answer depends only on treatment, city, tier, hospital type, room and age, so the
 * ~2,000 hospitals in a list share a handful of answers. Keeping them makes long lists open fast.
 */
const baseEstimates = new WeakMap<object, Map<string, CostEstimationOutput | null>>();
const CATALOG = {};
function sharedEstimate(input: Parameters<typeof estimate>[0]): CostEstimationOutput | null {
  const owner = input.treatmentOverride ?? CATALOG;
  let byKey = baseEstimates.get(owner);
  if (!byKey) baseEstimates.set(owner, (byKey = new Map()));
  const key = [input.treatmentId, input.city, input.cityTier, input.hospitalType, input.roomType, input.ageBand].join("|");
  let found = byKey.get(key);
  if (found === undefined) byKey.set(key, (found = estimate(input)));
  return found;
}

/**
 * Single authoritative helper for estimating a hospital-adjusted sticker price +
 * itemized breakdown for a specific facility (used by Compare and Find Care).
 * No UI file should scale costFactor or multiply price breakdowns directly.
 */
export function estimateForHospital(params: {
  hospital: {
    city: City;
    tier?: CityTier;
    type: HospitalType;
    costFactor: number;
  };
  treatmentId: string;
  roomType: RoomType;
  ageBand?: AgeBand;
  treatmentOverride?: Treatment;
}): {
  baseEstimate: CostEstimationOutput;
  estimatedCost: number;
  costLow: number;
  costHigh: number;
  itemized: {
    consultation: number;
    diagnostics: number;
    procedure: number;
    medicines: number;
    followUp: number;
  };
} | null {
  const baseEstimate = sharedEstimate({
    treatmentId: params.treatmentId,
    city: params.hospital.city,
    cityTier: params.hospital.tier,
    hospitalType: params.hospital.type,
    roomType: params.roomType,
    ageBand: params.ageBand,
    treatmentOverride: params.treatmentOverride,
  });
  if (!baseEstimate) return null;

  const factors = getCostFactors();
  const categoryFactor = factors.hospitalTypeFactors[params.hospital.type] || 1;
  const ratio = params.hospital.costFactor / categoryFactor;

  const estimatedCost = Math.round(baseEstimate.mlEstimate * ratio);
  const costLow = Math.round(baseEstimate.range.low * ratio);
  const costHigh = Math.round(baseEstimate.range.high * ratio);

  const consultation = Math.round(baseEstimate.itemized.consultation * ratio);
  const diagnostics = Math.round(baseEstimate.itemized.diagnostics * ratio);
  const procedure = Math.round(baseEstimate.itemized.procedure * ratio);
  const medicines = Math.round(baseEstimate.itemized.medicines * ratio);
  const followUp = Math.max(
    0,
    estimatedCost - (consultation + diagnostics + procedure + medicines)
  );

  return {
    baseEstimate,
    estimatedCost,
    costLow,
    costHigh,
    itemized: {
      consultation,
      diagnostics,
      procedure,
      medicines,
      followUp,
    },
  };
}

/**
 * Estimate cost for any city or town in the MP directory (62+ cities/towns).
 * Cities with explicit ML factors (Bhopal, Indore, Jabalpur) use city-specific factors;
 * all other Tier Y / Tier Z cities & towns use their tier default and are flagged
 * `isTierFallback: true` so the UI displays a "tier-level estimate" badge.
 */
export function estimateForCityCatalog(params: {
  cityName: string;
  tierLabel?: string;
  treatmentId: string;
  hospitalType: HospitalType;
  roomType: RoomType;
  ageBand?: AgeBand;
  treatmentOverride?: Treatment;
}): {
  cityName: string;
  tierLabel: string;
  isTierFallback: boolean;
  low: number;
  expected: number;
  high: number;
} | null {
  const clean = params.cityName.trim().toLowerCase();
  const explicitCity: City | null =
    clean === "bhopal"
      ? "Bhopal"
      : clean === "indore"
      ? "Indore"
      : clean === "jabalpur"
      ? "Jabalpur"
      : null;

  const tierRaw = (params.tierLabel ?? "").toUpperCase();
  const isTierZ = tierRaw === "Z" || tierRaw === "TIER 3";
  const mappedHub: City = explicitCity ?? (isTierZ ? "Jabalpur" : "Bhopal");
  const mappedTier: CityTier = explicitCity
    ? "Tier 2"
    : isTierZ
    ? "Tier 3"
    : "Tier 2";

  const res = estimate({
    treatmentId: params.treatmentId,
    city: mappedHub,
    cityTier: mappedTier,
    hospitalType: params.hospitalType,
    roomType: params.roomType,
    ageBand: params.ageBand,
    treatmentOverride: params.treatmentOverride,
  });

  if (!res) return null;

  return {
    cityName: params.cityName,
    tierLabel: isTierZ ? "Z" : explicitCity ? "Y" : tierRaw || "Y",
    isTierFallback: !explicitCity,
    low: res.range.low,
    expected: res.mlEstimate,
    high: res.range.high,
  };
}
