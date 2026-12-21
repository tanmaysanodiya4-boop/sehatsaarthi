"""
Train a scikit-learn GradientBoostingRegressor on log(total_cost) using
one-hot encoded categoricals + numeric stay_days, evaluate MAE / RMSE / R2
against the simple multiplicative formula on the exact same held-out test set,
calibrate 80% (P10-P90) prediction intervals via split-residual quantiles,
and export both /public/model/cost_model.json and /public/model/metrics.json.
"""

from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
DATA_CSV = Path(__file__).resolve().parent / "data.csv"
EXPORT_PATH = ROOT_DIR / "public" / "model" / "cost_model.json"
METRICS_PATH = ROOT_DIR / "public" / "model" / "metrics.json"

CATEGORICAL_COLS = [
    "treatment_id",
    "city",
    "city_tier",
    "hospital_type",
    "room_type",
    "patient_age_band",
]
NUMERIC_COLS = ["stay_days"]

SIMULATION_ASSUMPTIONS = [
    "Stay days are drawn from a treatment- and age-dependent distribution (older age bands shift longer).",
    "Inpatient procedures carry age- and acuity-dependent complication probabilities (+1 to +4 days and heavy-tailed lognormal extra cost).",
    "High-acuity procedures include treatment-specific private-hospital premiums; government hospitals remain near fixed subsidized rates.",
    "City-tier x hospital-type interaction reflects slightly lower private/trust pricing in Tier 3 vs Tier 2.",
    "Room category cost grows with stay_days rather than acting solely as a flat multiplier.",
    "Meaningful city multipliers (Indore 1.15, Bhopal 1.00, Jabalpur 0.85) + ~9% case-to-case variability.",
]


def build_feature_matrix(
    df: pd.DataFrame, encoding_map: dict | None = None
) -> tuple[np.ndarray, list[str], dict]:
    """
    Deterministically one-hot encode categorical columns and append numeric
    columns so both Python training and TypeScript inference use identical
    column indices.
    """
    if encoding_map is None:
        categoricals: dict[str, dict[str, int]] = {}
        feature_names: list[str] = []
        idx = 0
        for col in CATEGORICAL_COLS:
            categories = sorted(df[col].astype(str).unique().tolist())
            categoricals[col] = {}
            for cat in categories:
                categoricals[col][cat] = idx
                feature_names.append(f"{col}={cat}")
                idx += 1

        numerics: dict[str, int] = {}
        for col in NUMERIC_COLS:
            numerics[col] = idx
            feature_names.append(col)
            idx += 1

        encoding_map = {
            "categoricals": categoricals,
            "numerics": numerics,
            "featureCount": idx,
        }
    else:
        feature_names = [""] * int(encoding_map["featureCount"])
        for col, cat_map in encoding_map["categoricals"].items():
            for cat, idx in cat_map.items():
                feature_names[idx] = f"{col}={cat}"
        for col, idx in encoding_map["numerics"].items():
            feature_names[idx] = col

    n_rows = len(df)
    n_features = int(encoding_map["featureCount"])
    X = np.zeros((n_rows, n_features), dtype=np.float64)

    for row_i, row in enumerate(df.itertuples(index=False)):
        row_dict = row._asdict()
        for col in CATEGORICAL_COLS:
            val = str(row_dict[col])
            col_idx = encoding_map["categoricals"][col].get(val)
            if col_idx is not None:
                X[row_i, col_idx] = 1.0
        for col in NUMERIC_COLS:
            X[row_i, encoding_map["numerics"][col]] = float(row_dict[col])

    return X, feature_names, encoding_map


def export_trees(model: GradientBoostingRegressor) -> list[dict]:
    """
    Serialize each CART regression tree in the GradientBoostingRegressor ensemble.

    Export format per tree:
      - feature: int[]        Feature index used at node (-1 for leaf nodes)
      - threshold: float[]    Split threshold (<= threshold -> left child)
      - left: int[]           Left child node index (-1 for leaf)
      - right: int[]          Right child node index (-1 for leaf)
      - values: float[]       Node prediction value (used when node is a leaf)
    """
    exported = []
    for stage in model.estimators_:
        tree = stage[0].tree_
        exported.append(
            {
                "feature": [int(v) for v in tree.feature.tolist()],
                "threshold": [round(float(v), 6) for v in tree.threshold.tolist()],
                "left": [int(v) for v in tree.children_left.tolist()],
                "right": [int(v) for v in tree.children_right.tolist()],
                "values": [
                    round(float(v), 8) for v in tree.value[:, 0, 0].tolist()
                ],
            }
        )
    return exported


def main() -> None:
    df = pd.read_csv(DATA_CSV)
    X, feature_names, encoding_map = build_feature_matrix(df)
    y_inr = df["total_cost"].to_numpy(dtype=np.float64)
    y_log = np.log(y_inr)

    indices = np.arange(len(df))
    X_train, X_test, y_log_train, y_log_test, y_inr_train, y_inr_test, _, idx_test = (
        train_test_split(
            X, y_log, y_inr, indices, test_size=0.2, random_state=42
        )
    )

    # Split-residual calibration inside training set for leak-free 80% [P10, P90] bounds
    X_fit, X_cal, y_fit, y_cal = train_test_split(
        X_train, y_log_train, test_size=0.2, random_state=42
    )
    cal_model = GradientBoostingRegressor(
        n_estimators=250,
        max_depth=3,
        learning_rate=0.12,
        subsample=0.9,
        random_state=42,
    )
    cal_model.fit(X_fit, y_fit)
    cal_residuals = y_cal - cal_model.predict(X_cal)
    cal_std = float(np.std(cal_residuals, ddof=1))
    q10 = float(np.quantile(cal_residuals, 0.10))
    q90 = float(np.quantile(cal_residuals, 0.90))

    # Final model trained on full training set
    model = GradientBoostingRegressor(
        n_estimators=250,
        max_depth=3,
        learning_rate=0.12,
        subsample=0.9,
        random_state=42,
    )
    model.fit(X_train, y_log_train)

    log_pred_test = model.predict(X_test)
    inr_pred_test = np.exp(log_pred_test)

    mae_inr = float(mean_absolute_error(y_inr_test, inr_pred_test))
    rmse_inr = float(np.sqrt(mean_squared_error(y_inr_test, inr_pred_test)))
    r2_inr = float(r2_score(y_inr_test, inr_pred_test))
    r2_log = float(r2_score(y_log_test, log_pred_test))

    log_residuals_test = y_log_test - log_pred_test
    holdout_residual_std = float(np.std(log_residuals_test, ddof=1))

    # 80% interval evaluation on untouched test set:
    # (a) Raw symmetric Gaussian +/- 1.2816 * cal_std
    z80 = 1.2816
    raw_low = np.exp(log_pred_test - z80 * cal_std)
    raw_high = np.exp(log_pred_test + z80 * cal_std)
    raw_coverage_80 = float(
        np.mean((y_inr_test >= raw_low) & (y_inr_test <= raw_high))
    )

    # (b) Asymmetric residual-quantile calibrated [P10, P90]
    cal_low = np.exp(log_pred_test + q10)
    cal_high = np.exp(log_pred_test + q90)
    cal_coverage_80 = float(
        np.mean((y_inr_test >= cal_low) & (y_inr_test <= cal_high))
    )
    avg_interval_width_inr = float(np.mean(cal_high - cal_low))

    # Keep calibrated quantiles (if Gaussian was off by > 2%, quantile calibration corrects asymmetry)
    use_calibrated = abs(raw_coverage_80 - 0.80) > 0.02

    # Baseline formula (basePrice x cityFactor x hospitalTypeFactor x roomFactor) on same test rows
    cat_path = Path(__file__).resolve().parent / "treatments_catalog.json"
    if cat_path.exists():
        with open(cat_path, "r", encoding="utf-8") as f:
            base_prices = {t["id"]: float(t["basePrice"]) for t in json.load(f)}
    else:
        with open(DATA_DIR / "treatments.json", "r", encoding="utf-8") as f:
            base_prices = {t["id"]: float(t["basePrice"]) for t in json.load(f)}
    with open(DATA_DIR / "factors.json", "r", encoding="utf-8") as f:
        factors_json = json.load(f)

    tier_fallback_city = {"Tier 2": 1.0, "Tier 3": 0.85, "Y": 1.0, "Z": 0.85}
    df_test = df.iloc[idx_test].copy()
    baseline_preds = np.array(
        [
            base_prices.get(r.treatment_id, 25000.0)
            * float(
                factors_json["cityFactors"].get(
                    r.city, tier_fallback_city.get(str(r.city_tier), 0.9)
                )
            )
            * float(factors_json["hospitalTypeFactors"].get(r.hospital_type, 1.0))
            * float(factors_json["roomFactors"].get(r.room_type, 1.0))
            for r in df_test.itertuples(index=False)
        ],
        dtype=np.float64,
    )
    baseline_mae_inr = float(mean_absolute_error(y_inr_test, baseline_preds))
    baseline_rmse_inr = float(
        np.sqrt(mean_squared_error(y_inr_test, baseline_preds))
    )
    baseline_r2_inr = float(r2_score(y_inr_test, baseline_preds))
    mae_improvement_pct = (
        ((baseline_mae_inr - mae_inr) / baseline_mae_inr) * 100.0
        if baseline_mae_inr > 0
        else 0.0
    )

    # Honest segment-by-segment comparison
    stay_arr = df_test["stay_days"].to_numpy()
    segments_def = [
        ("Outpatient / Scans (0 days)", stay_arr == 0),
        ("Routine Inpatient (1-3 days)", (stay_arr >= 1) & (stay_arr <= 3)),
        ("Extended / Complex Stay (4+ days)", stay_arr >= 4),
    ]
    segment_comparison = []
    for seg_name, mask in segments_def:
        if int(np.sum(mask)) == 0:
            continue
        seg_base_mae = float(mean_absolute_error(y_inr_test[mask], baseline_preds[mask]))
        seg_ml_mae = float(mean_absolute_error(y_inr_test[mask], inr_pred_test[mask]))
        winner = "ML" if seg_ml_mae < seg_base_mae else "Formula"
        segment_comparison.append(
            {
                "segment": seg_name,
                "count": int(np.sum(mask)),
                "baselineMaeInr": round(seg_base_mae, 2),
                "mlMaeInr": round(seg_ml_mae, 2),
                "winner": winner,
            }
        )

    init_prediction = float(model.init_.predict(X_train[:1])[0])

    raw_importances = model.feature_importances_
    grouped_importances: dict[str, float] = {
        col: 0.0 for col in CATEGORICAL_COLS + NUMERIC_COLS
    }
    for fname, imp in zip(feature_names, raw_importances):
        group = fname.split("=")[0]
        grouped_importances[group] = grouped_importances.get(group, 0.0) + float(imp)

    combo_counts = (
        df.groupby(["treatment_id", "city", "hospital_type", "room_type"])
        .size()
        .to_dict()
    )
    combo_freq = {f"{k[0]}|{k[1]}|{k[2]}|{k[3]}": int(v) for k, v in combo_counts.items()}

    sample_rows = df.head(20).to_dict(orient="records")
    sample_X, _, _ = build_feature_matrix(df.head(20), encoding_map)
    sample_log_preds = model.predict(sample_X)
    verification_samples = [
        {
            "input": {
                "treatment_id": r["treatment_id"],
                "city": r["city"],
                "city_tier": r["city_tier"],
                "hospital_type": r["hospital_type"],
                "room_type": r["room_type"],
                "stay_days": int(r["stay_days"]),
                "patient_age_band": r["patient_age_band"],
            },
            "pythonLogPrediction": round(float(lp), 8),
            "pythonInrPrediction": round(float(np.exp(lp)), 2),
        }
        for r, lp in zip(sample_rows, sample_log_preds)
    ]

    artifact = {
        "modelType": "GradientBoostingRegressor_log_target",
        "version": "1.1.0",
        "learningRate": float(model.learning_rate),
        "initPrediction": round(init_prediction, 8),
        "featureNames": feature_names,
        "encodingMap": encoding_map,
        "trees": export_trees(model),
        "holdoutResidualStd": round(holdout_residual_std, 6),
        "intervalCalibration": {
            "q10": round(q10, 6),
            "q90": round(q90, 6),
            "rawGaussianCoverage80": round(raw_coverage_80, 4),
            "calibratedCoverage80": round(cal_coverage_80, 4),
            "avgIntervalWidthInr": round(avg_interval_width_inr, 2),
            "method": "split_residual_quantiles" if use_calibrated else "gaussian",
        },
        "featureImportances": {
            k: round(v, 6)
            for k, v in sorted(
                grouped_importances.items(), key=lambda x: x[1], reverse=True
            )
        },
        "rawFeatureImportances": [
            {"feature": fname, "importance": round(float(imp), 6)}
            for fname, imp in sorted(
                zip(feature_names, raw_importances),
                key=lambda x: x[1],
                reverse=True,
            )[:15]
        ],
        "metrics": {
            "trainRows": int(len(X_train)),
            "testRows": int(len(X_test)),
            "maeInr": round(mae_inr, 2),
            "rmseInr": round(rmse_inr, 2),
            "r2Inr": round(r2_inr, 4),
            "r2Log": round(r2_log, 4),
        },
        "comboFrequencies": combo_freq,
        "verificationSamples": verification_samples,
    }

    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(EXPORT_PATH, "w", encoding="utf-8") as f:
        json.dump(artifact, f, separators=(",", ":"))

    top8_features = [
        {"feature": fname, "importance": round(float(imp), 6)}
        for fname, imp in sorted(
            zip(feature_names, raw_importances),
            key=lambda x: x[1],
            reverse=True,
        )[:8]
    ]

    metrics_payload = {
        "modelType": "GradientBoostingRegressor",
        "targetTransform": "log(total_cost)",
        "hyperparameters": {
            "n_estimators": int(model.n_estimators),
            "max_depth": int(model.max_depth),
            "learning_rate": float(model.learning_rate),
            "subsample": float(model.subsample),
            "random_state": int(model.random_state),
        },
        "totalRows": int(len(df)),
        "trainRows": int(len(X_train)),
        "testRows": int(len(X_test)),
        "maeInr": round(mae_inr, 2),
        "rmseInr": round(rmse_inr, 2),
        "r2Inr": round(r2_inr, 4),
        "r2Log": round(r2_log, 4),
        "holdoutResidualStd": round(holdout_residual_std, 6),
        "intervalCalibration": artifact["intervalCalibration"],
        "baselineComparison": {
            "formula": "basePrice x cityFactor x hospitalTypeFactor x roomFactor",
            "baselineMaeInr": round(baseline_mae_inr, 2),
            "baselineRmseInr": round(baseline_rmse_inr, 2),
            "baselineR2Inr": round(baseline_r2_inr, 4),
            "mlMaeInr": round(mae_inr, 2),
            "maeImprovementPct": round(mae_improvement_pct, 2),
        },
        "segmentComparison": segment_comparison,
        "topFeatureImportances": top8_features,
        "groupedFeatureImportances": artifact["featureImportances"],
        "simulationAssumptions": SIMULATION_ASSUMPTIONS,
        "syntheticNote": "Trained on a synthetic dataset; indicative only.",
    }

    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(metrics_payload, f, indent=2)

    size_kb = EXPORT_PATH.stat().st_size / 1024
    print(f"Trained GBR ({len(artifact['trees'])} trees, max_depth={model.max_depth}, lr={model.learning_rate}, subsample={model.subsample})")
    print(f"Split: train={len(X_train)} rows, test={len(X_test)} rows (total={len(df)})")
    print(f"ML MAE  (INR): Rs {mae_inr:,.2f}")
    print(f"ML RMSE (INR): Rs {rmse_inr:,.2f}")
    print(f"ML R2   (INR): {r2_inr:.4f}")
    print(f"ML R2   (Log): {r2_log:.4f}")
    print(
        f"Baseline Formula MAE (INR): Rs {baseline_mae_inr:,.2f} | "
        f"RMSE: Rs {baseline_rmse_inr:,.2f} | R2: {baseline_r2_inr:.4f} | "
        f"ML MAE improvement: {mae_improvement_pct:+.2f}%"
    )
    print(
        f"80% Interval Coverage: Raw Gaussian={raw_coverage_80*100:.1f}% | "
        f"Calibrated Quantile [q10={q10:.4f}, q90={q90:.4f}]={cal_coverage_80*100:.1f}% | "
        f"Avg Width=Rs {avg_interval_width_inr:,.2f}"
    )
    print("Segment Comparison:")
    for seg in segment_comparison:
        print(
            f"  - {seg['segment']} (n={seg['count']}): Formula MAE=Rs {seg['baselineMaeInr']:,.2f} vs "
            f"ML MAE=Rs {seg['mlMaeInr']:,.2f} [{seg['winner']}]"
        )
    print("Top 8 Encoded Feature Importances:", top8_features)
    print("Grouped Feature Importances:", artifact["featureImportances"])
    print(f"Exported model   -> {EXPORT_PATH} ({size_kb:.1f} KB)")
    print(f"Exported metrics -> {METRICS_PATH}")


if __name__ == "__main__":
    main()
