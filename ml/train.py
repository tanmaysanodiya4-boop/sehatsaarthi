"""
Train a scikit-learn GradientBoostingRegressor on log(total_cost) using
one-hot encoded categoricals + numeric stay_days, evaluate MAE & R2 on a
holdout split, and export the full tree ensemble to /public/model/cost_model.json
for pure TypeScript inference in the Next.js app.
"""

from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_CSV = Path(__file__).resolve().parent / "data.csv"
EXPORT_PATH = ROOT_DIR / "public" / "model" / "cost_model.json"

CATEGORICAL_COLS = [
    "treatment_id",
    "city",
    "city_tier",
    "hospital_type",
    "room_type",
    "patient_age_band",
]
NUMERIC_COLS = ["stay_days"]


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

    X_train, X_test, y_log_train, y_log_test, y_inr_train, y_inr_test = (
        train_test_split(
            X, y_log, y_inr, test_size=0.2, random_state=42
        )
    )

    model = GradientBoostingRegressor(
        n_estimators=120,
        max_depth=3,
        learning_rate=0.1,
        subsample=0.9,
        random_state=42,
    )
    model.fit(X_train, y_log_train)

    # Evaluate in both log space and actual INR space
    log_pred_test = model.predict(X_test)
    inr_pred_test = np.exp(log_pred_test)

    mae_inr = float(mean_absolute_error(y_inr_test, inr_pred_test))
    r2_inr = float(r2_score(y_inr_test, inr_pred_test))
    r2_log = float(r2_score(y_log_test, log_pred_test))

    # Holdout residual standard deviation in log space for confidence bands
    log_residuals = y_log_test - log_pred_test
    holdout_residual_std = float(np.std(log_residuals, ddof=1))

    # Initial prediction before boosting iterations (mean of log(y_train))
    init_prediction = float(model.init_.predict(X_train[:1])[0])

    # Aggregate raw one-hot importances back to human-readable feature groups
    raw_importances = model.feature_importances_
    grouped_importances: dict[str, float] = {
        col: 0.0 for col in CATEGORICAL_COLS + NUMERIC_COLS
    }
    for fname, imp in zip(feature_names, raw_importances):
        group = fname.split("=")[0]
        grouped_importances[group] = grouped_importances.get(group, 0.0) + float(imp)

    # Compute empirical combination frequencies for data-driven confidence scoring
    combo_counts = (
        df.groupby(["treatment_id", "city", "hospital_type", "room_type"])
        .size()
        .to_dict()
    )
    combo_freq = {f"{k[0]}|{k[1]}|{k[2]}|{k[3]}": int(v) for k, v in combo_counts.items()}

    # Compute sample row predictions for verification parity checks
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
        "version": "1.0.0",
        "learningRate": float(model.learning_rate),
        "initPrediction": round(init_prediction, 8),
        "featureNames": feature_names,
        "encodingMap": encoding_map,
        "trees": export_trees(model),
        "holdoutResidualStd": round(holdout_residual_std, 6),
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
            "r2Inr": round(r2_inr, 4),
            "r2Log": round(r2_log, 4),
        },
        "comboFrequencies": combo_freq,
        "verificationSamples": verification_samples,
    }

    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(EXPORT_PATH, "w", encoding="utf-8") as f:
        json.dump(artifact, f, separators=(",", ":"))

    size_kb = EXPORT_PATH.stat().st_size / 1024
    print(f"Trained GBR ({len(artifact['trees'])} trees, max_depth=3)")
    print(f"MAE (INR): Rs {mae_inr:,.2f}")
    print(f"R2  (INR): {r2_inr:.4f}")
    print(f"R2  (Log): {r2_log:.4f}")
    print(f"Holdout Residual Std (log): {holdout_residual_std:.6f}")
    print("Grouped Feature Importances:", artifact["featureImportances"])
    print(f"Exported model -> {EXPORT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
