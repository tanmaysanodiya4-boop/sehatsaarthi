"""
Trains the hybrid cost model: a simple pricing formula multiplied by a correction
learned by gradient boosting.

    formula   = basePrice x cityFactor x hospitalTypeFactor x roomFactor
    target    = log(total_cost / formula)
    estimate  = formula x exp(model output)

Only facts known BEFORE admission are used. The number of days a patient really stayed
is not one of them, so the model sees the treatment's typical (planned) stay, exactly
as the app does when it makes an estimate.

ml/data.csv holds 7,000 simulated bills: 5,600 to learn from and 1,400 kept aside as the test.
EXTRA_ROWS more simulated bills are added for learning only; they never enter a score.

Settings were chosen by cross-validation on the training rows; the test rows are scored
once. Exports /public/model/cost_model.json and /public/model/metrics.json.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold, KFold, train_test_split

from generate_data import simulate_episode, simulate_rows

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
NUMERIC_COLS = ["stay_days", "log_base_price"]

MODEL_PARAMS = dict(
    loss="huber",
    n_estimators=160,
    max_depth=4,
    learning_rate=0.12,
    subsample=0.8,
    min_samples_leaf=15,
    max_features=0.4,
    random_state=42,
)

EXTRA_ROWS, EXTRA_SEED = 24_000, 2026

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
                "threshold": [round(float(v), 7) for v in tree.threshold.tolist()],
                "left": [int(v) for v in tree.children_left.tolist()],
                "right": [int(v) for v in tree.children_right.tolist()],
                "values": [
                    round(float(v), 6) for v in tree.value[:, 0, 0].tolist()
                ],
            }
        )
    return exported


def stay_group(planned_stay: float) -> str:
    """Cost uncertainty is very different with and without admission, so ranges are per group."""
    return "0" if planned_stay == 0 else "1-3" if planned_stay <= 3 else "4+"


def fit_model(X: np.ndarray, target: np.ndarray) -> GradientBoostingRegressor:
    return GradientBoostingRegressor(**MODEL_PARAMS).fit(X, target)


def fold_mae(X, y, log_formula, fit_idx, val_idx, extra_X, extra_target) -> tuple[float, float]:
    m = fit_model(np.vstack([X[fit_idx], extra_X]), np.concatenate([np.log(y[fit_idx]) - log_formula[fit_idx], extra_target]))
    pred = np.exp(log_formula[val_idx] + m.predict(X[val_idx]))
    return (
        float(mean_absolute_error(y[val_idx], pred)),
        float(mean_absolute_error(y[val_idx], np.exp(log_formula[val_idx]))),
    )


def noise_floor_mae(df: pd.DataFrame, y: np.ndarray, treatments: dict, factors: dict) -> float:
    """
    Error of a perfect model: for each test case, replay the simulator many times and
    predict the median. What remains is pure chance (complications, billing noise).
    """
    rng = np.random.default_rng(7)
    errors = []
    for row, actual in zip(df.itertuples(index=False), y):
        draws = [
            simulate_episode(
                rng, treatments[row.treatment_id], row.city, row.city_tier,
                row.hospital_type, row.room_type, row.patient_age_band, factors,
            )[1]
            for _ in range(150)
        ]
        errors.append(abs(actual - float(np.median(draws))))
    return float(np.mean(errors))


def add_known_facts(df: pd.DataFrame, treatments: dict, factors: dict) -> np.ndarray:
    """Adds what is known before admission, and returns the formula price of every row."""
    base_price = df.treatment_id.map(lambda i: float(treatments[i]["basePrice"]))
    df["stay_days"] = df.treatment_id.map(lambda i: int(treatments[i]["typicalStayDays"]))
    df["log_base_price"] = np.log(base_price)
    return (
        base_price
        * df.city.map(factors["cityFactors"])
        * df.hospital_type.map(factors["hospitalTypeFactors"])
        * df.room_type.map(factors["roomFactors"])
    ).to_numpy(dtype=np.float64)


def main() -> None:
    df = pd.read_csv(DATA_CSV)
    treatments = {t["id"]: t for t in json.loads((DATA_DIR / "treatments.json").read_text("utf-8"))}
    factors = json.loads((DATA_DIR / "factors.json").read_text("utf-8"))

    formula = add_known_facts(df, treatments, factors)
    log_formula = np.log(formula)

    X, feature_names, encoding_map = build_feature_matrix(df)
    y = df["total_cost"].to_numpy(dtype=np.float64)
    target = np.log(y) - log_formula
    groups = df["stay_days"].map(stay_group).to_numpy()

    extra = simulate_rows(EXTRA_ROWS, EXTRA_SEED)
    extra_formula = add_known_facts(extra, treatments, factors)
    extra_X, _, _ = build_feature_matrix(extra, encoding_map)
    extra_target = np.log(extra["total_cost"].to_numpy(dtype=np.float64) / extra_formula)
    extra_ids = extra.treatment_id.to_numpy()

    idx_train, idx_test = train_test_split(np.arange(len(df)), test_size=0.2, random_state=42)

    # Robustness, on training rows only: (a) ordinary folds, (b) folds of treatments never seen in training.
    folds = [("cv", idx_train[a], idx_train[b])
             for a, b in KFold(5, shuffle=True, random_state=1).split(idx_train)]
    folds += [("unseen", idx_train[a], idx_train[b])
              for a, b in GroupKFold(5).split(idx_train, groups=df.treatment_id.to_numpy()[idx_train])]
    ids = df.treatment_id.to_numpy()

    def learn_from(kind, held) -> np.ndarray:
        """A treatment "never seen" must be missing from the extra rows too."""
        return ~np.isin(extra_ids, ids[held]) if kind == "unseen" else np.ones(len(extra), dtype=bool)

    keep = [learn_from(k, b) for k, _, b in folds]
    scores = Parallel(n_jobs=5)(
        delayed(fold_mae)(X, y, log_formula, a, b, extra_X[m], extra_target[m]) for (_, a, b), m in zip(folds, keep)
    )
    cv = np.array([s for (k, _, _), s in zip(folds, scores) if k == "cv"])
    unseen = np.array([s for (k, _, _), s in zip(folds, scores) if k == "unseen"])

    # 80% range: residual quantiles from training rows the calibration model did not see.
    idx_fit, idx_cal = train_test_split(idx_train, test_size=0.25, random_state=42)
    cal_resid = target[idx_cal] - fit_model(
        np.vstack([X[idx_fit], extra_X]), np.concatenate([target[idx_fit], extra_target])
    ).predict(X[idx_cal])
    quantiles = {
        g: {
            "q10": round(float(np.quantile(cal_resid[groups[idx_cal] == g], 0.10)), 6),
            "q90": round(float(np.quantile(cal_resid[groups[idx_cal] == g], 0.90)), 6),
        }
        for g in ("0", "1-3", "4+")
    }
    q10, q90 = (float(np.quantile(cal_resid, q)) for q in (0.10, 0.90))
    cal_std = float(np.std(cal_resid, ddof=1))

    model = fit_model(np.vstack([X[idx_train], extra_X]), np.concatenate([target[idx_train], extra_target]))

    # --- Test rows, scored once ---
    y_test, base_test = y[idx_test], formula[idx_test]
    log_pred = log_formula[idx_test] + model.predict(X[idx_test])
    pred = np.exp(log_pred)
    mae, base_mae = (float(mean_absolute_error(y_test, p)) for p in (pred, base_test))
    rmse, base_rmse = (float(np.sqrt(mean_squared_error(y_test, p))) for p in (pred, base_test))
    r2, base_r2 = (float(r2_score(y_test, p)) for p in (pred, base_test))
    r2_log = float(r2_score(np.log(y_test), log_pred))
    floor_mae = noise_floor_mae(df.iloc[idx_test], y_test, treatments, factors)

    g_test = groups[idx_test]
    low = np.exp(log_pred + np.array([quantiles[g]["q10"] for g in g_test]))
    high = np.exp(log_pred + np.array([quantiles[g]["q90"] for g in g_test]))
    inside = (y_test >= low) & (y_test <= high)
    raw_inside = np.abs(np.log(y_test) - log_pred) <= 1.2816 * cal_std

    labels = {
        "0": "Outpatient / Scans (0 days)",
        "1-3": "Routine Inpatient (1-3 days)",
        "4+": "Extended / Complex Stay (4+ days)",
    }
    segments = []
    for g, name in labels.items():
        mask = g_test == g
        b, m = (float(mean_absolute_error(y_test[mask], p[mask])) for p in (base_test, pred))
        segments.append({
            "segment": name, "count": int(mask.sum()),
            "baselineMaeInr": round(b, 2), "mlMaeInr": round(m, 2),
            "coverage80": round(float(inside[mask].mean()), 4),
            "winner": "ML" if m < b else "Formula",
        })

    calibration = {
        "q10": round(q10, 6), "q90": round(q90, 6), "byStay": quantiles,
        "rawGaussianCoverage80": round(float(raw_inside.mean()), 4),
        "calibratedCoverage80": round(float(inside.mean()), 4),
        "avgIntervalWidthInr": round(float(np.mean(high - low)), 2),
        "method": "split_residual_quantiles_by_stay",
    }

    ranked = sorted(zip(feature_names, model.feature_importances_), key=lambda x: x[1], reverse=True)
    grouped = {c: 0.0 for c in CATEGORICAL_COLS + NUMERIC_COLS}
    for name, imp in ranked:
        grouped[name.split("=")[0]] += float(imp)
    grouped = {k: round(v, 6) for k, v in sorted(grouped.items(), key=lambda x: x[1], reverse=True)}
    top = [{"feature": n, "importance": round(float(i), 6)} for n, i in ranked[:15]]

    combos = df.groupby(["treatment_id", "city", "hospital_type", "room_type"]).size()
    sample_pred = log_formula[:20] + model.predict(X[:20])
    samples = [
        {
            "input": {
                **{c: str(getattr(r, c)) for c in CATEGORICAL_COLS},
                "stay_days": int(r.stay_days),
                "base_price": float(treatments[r.treatment_id]["basePrice"]),
            },
            "pythonLogPrediction": round(float(lp), 8),
            "pythonInrPrediction": round(float(np.exp(lp)), 2),
        }
        for r, lp in zip(df.head(20).itertuples(index=False), sample_pred)
    ]
    resid_std = round(float(np.std(np.log(y_test) - log_pred, ddof=1)), 6)

    artifact = {
        "modelType": "hybrid_formula_x_GradientBoostingRegressor",
        "version": "2.1.0",
        "learningRate": float(model.learning_rate),
        "initPrediction": round(float(np.ravel(model.init_.predict(X[:1]))[0]), 8),
        "featureNames": feature_names,
        "encodingMap": encoding_map,
        "trees": export_trees(model),
        "holdoutResidualStd": resid_std,
        "intervalCalibration": calibration,
        "featureImportances": grouped,
        "rawFeatureImportances": top,
        "metrics": {
            "trainRows": len(idx_train) + len(extra), "testRows": len(idx_test),
            "maeInr": round(mae, 2), "rmseInr": round(rmse, 2),
            "r2Inr": round(r2, 4), "r2Log": round(r2_log, 4),
        },
        "comboFrequencies": {"|".join(k): int(v) for k, v in combos.items()},
        "verificationSamples": samples,
    }
    EXPORT_PATH.write_text(json.dumps(artifact, separators=(",", ":")), encoding="utf-8")

    metrics = {
        "modelType": "GradientBoostingRegressor",
        "targetTransform": "log(total_cost / formula price)",
        "champion": "hybrid" if mae < base_mae else "formula",
        "hyperparameters": MODEL_PARAMS,
        "totalRows": len(df) + len(extra), "trainRows": len(idx_train) + len(extra), "testRows": len(idx_test),
        "maeInr": round(mae, 2), "rmseInr": round(rmse, 2),
        "r2Inr": round(r2, 4), "r2Log": round(r2_log, 4),
        "holdoutResidualStd": resid_std,
        "noiseFloorMaeInr": round(floor_mae, 2),
        "crossValidation": {
            "folds": 5,
            "mlMaeInr": round(float(cv[:, 0].mean()), 2),
            "mlMaeStdInr": round(float(cv[:, 0].std(ddof=1)), 2),
            "formulaMaeInr": round(float(cv[:, 1].mean()), 2),
            "foldsWonByMl": int((cv[:, 0] < cv[:, 1]).sum()),
        },
        "unseenTreatments": {
            "folds": 5,
            "mlMaeInr": round(float(unseen[:, 0].mean()), 2),
            "formulaMaeInr": round(float(unseen[:, 1].mean()), 2),
        },
        "intervalCalibration": calibration,
        "baselineComparison": {
            "formula": "basePrice x cityFactor x hospitalTypeFactor x roomFactor",
            "baselineMaeInr": round(base_mae, 2), "baselineRmseInr": round(base_rmse, 2),
            "baselineR2Inr": round(base_r2, 4), "mlMaeInr": round(mae, 2),
            "maeImprovementPct": round((base_mae - mae) / base_mae * 100, 2),
        },
        "segmentComparison": segments,
        "topFeatureImportances": top[:8],
        "groupedFeatureImportances": grouped,
        "simulationAssumptions": SIMULATION_ASSUMPTIONS,
        "syntheticNote": "Trained and tested on synthetic data; not yet checked against real hospital bills.",
    }
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    shown = ("maeInr", "rmseInr", "r2Inr", "noiseFloorMaeInr", "crossValidation",
             "unseenTreatments", "baselineComparison", "segmentComparison", "intervalCalibration")
    print(json.dumps({k: metrics[k] for k in shown}, indent=1))
    print(f"Exported {EXPORT_PATH.name} ({EXPORT_PATH.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
