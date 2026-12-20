/**
 * Pure TypeScript inference engine for the scikit-learn GradientBoostingRegressor
 * exported to /public/model/cost_model.json.
 *
 * Export format summary:
 * - modelType: "GradientBoostingRegressor_log_target"
 * - learningRate: shrinkage factor applied to each tree leaf output
 * - initPrediction: baseline log(cost) before adding boosted trees
 * - encodingMap: { categoricals: Record<col, Record<val, idx>>, numerics: Record<col, idx>, featureCount }
 * - trees[]: parallel node arrays (feature, threshold, left, right, values)
 * - holdoutResidualStd: holdout log-space residual std used for prediction intervals
 * - featureImportances: normalized feature importance per input dimension
 */

import rawModel from "../public/model/cost_model.json";
import type { City, CityTier, HospitalType, RoomType } from "./types";

export type AgeBand = "0-17" | "18-35" | "36-55" | "56+";

export interface ModelInput {
  treatment_id: string;
  city: City;
  city_tier: CityTier;
  hospital_type: HospitalType;
  room_type: RoomType;
  stay_days: number;
  patient_age_band: AgeBand;
}

interface ExportedTree {
  feature: number[];
  threshold: number[];
  left: number[];
  right: number[];
  values: number[];
}

export interface VerificationSample {
  input: ModelInput;
  pythonLogPrediction: number;
  pythonInrPrediction: number;
}

export interface CostModelArtifact {
  modelType: string;
  version: string;
  learningRate: number;
  initPrediction: number;
  featureNames: string[];
  encodingMap: {
    categoricals: Record<string, Record<string, number>>;
    numerics: Record<string, number>;
    featureCount: number;
  };
  trees: ExportedTree[];
  holdoutResidualStd: number;
  intervalCalibration?: {
    q10: number;
    q90: number;
    rawGaussianCoverage80: number;
    calibratedCoverage80: number;
    avgIntervalWidthInr: number;
    method: string;
  };
  featureImportances: Record<string, number>;
  metrics: {
    trainRows: number;
    testRows: number;
    maeInr: number;
    r2Inr: number;
    r2Log: number;
  };
  comboFrequencies: Record<string, number>;
  verificationSamples: VerificationSample[];
}

const model = rawModel as CostModelArtifact;

/**
 * Encodes a structured patient/treatment query into the exact flat float vector
 * expected by the exported scikit-learn trees.
 */
export function encodeModelInput(input: ModelInput): Float64Array {
  const vec = new Float64Array(model.encodingMap.featureCount);
  const { categoricals, numerics } = model.encodingMap;

  const catEntries: Array<[string, string]> = [
    ["treatment_id", input.treatment_id],
    ["city", input.city],
    ["city_tier", input.city_tier],
    ["hospital_type", input.hospital_type],
    ["room_type", input.room_type],
    ["patient_age_band", input.patient_age_band],
  ];

  for (const [col, val] of catEntries) {
    const idx = categoricals[col]?.[val];
    if (idx !== undefined) {
      vec[idx] = 1.0;
    }
  }

  const stayIdx = numerics["stay_days"];
  if (stayIdx !== undefined) {
    vec[stayIdx] = input.stay_days;
  }

  return vec;
}

/**
 * Traverses a single exported CART regression tree and returns its leaf value.
 */
function predictSingleTree(tree: ExportedTree, features: Float64Array): number {
  let node = 0;
  // Internal nodes have valid left/right child indices (>= 0)
  while (tree.left[node] !== -1 && tree.right[node] !== -1) {
    const featureIdx = tree.feature[node];
    const threshold = tree.threshold[node];
    node =
      features[featureIdx] <= threshold ? tree.left[node] : tree.right[node];
  }
  return tree.values[node];
}

/**
 * Predicts log(total_cost) using the full GradientBoostingRegressor ensemble.
 */
export function predictLogCost(input: ModelInput): number {
  const features = encodeModelInput(input);
  let sum = model.initPrediction;

  for (const tree of model.trees) {
    sum += model.learningRate * predictSingleTree(tree, features);
  }

  return sum;
}

/**
 * Runs ML inference and returns predicted INR cost alongside model metadata.
 */
export function predictCost(input: ModelInput) {
  const predictedLog = predictLogCost(input);
  const predictedInr = Math.round(Math.exp(predictedLog));
  const comboKey = `${input.treatment_id}|${input.city}|${input.hospital_type}|${input.room_type}`;
  const comboSupport = model.comboFrequencies[comboKey] ?? 0;

  return {
    predictedInr,
    predictedLog,
    holdoutResidualStd: model.holdoutResidualStd,
    intervalCalibration: model.intervalCalibration,
    featureImportances: model.featureImportances,
    comboSupport,
    metrics: model.metrics,
  };
}

/**
 * Exposes the loaded model artifact (for parity verification and metadata).
 */
export function getCostModelArtifact(): CostModelArtifact {
  return model;
}
