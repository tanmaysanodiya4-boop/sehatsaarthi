"""
Generate a realistic synthetic medical treatment-cost dataset (~3,000 rows)
calibrated to Tier 2/3 India benchmarks from /data/treatments.json,
/data/factors.json, and /data/hospitals.json.

Output: /ml/data.csv
"""

from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
OUTPUT_CSV = Path(__file__).resolve().parent / "data.csv"

NUM_ROWS = 3000
RANDOM_SEED = 42

AGE_BANDS = ["0-17", "18-35", "36-55", "56+"]
AGE_WEIGHTS = [0.12, 0.30, 0.35, 0.23]
AGE_UPLIFT = {
    "0-17": 0.94,
    "18-35": 1.00,
    "36-55": 1.06,
    "56+": 1.15,
}

ROOM_TYPES = ["general", "semi-private", "private"]


def load_seed_data() -> tuple[list[dict], dict, list[dict]]:
    with open(DATA_DIR / "treatments.json", "r", encoding="utf-8") as f:
        treatments = json.load(f)
    with open(DATA_DIR / "factors.json", "r", encoding="utf-8") as f:
        factors = json.load(f)
    with open(DATA_DIR / "hospitals.json", "r", encoding="utf-8") as f:
        hospitals = json.load(f)
    return treatments, factors, hospitals


def main() -> None:
    rng = np.random.default_rng(RANDOM_SEED)
    treatments, factors, hospitals = load_seed_data()

    city_factors: dict[str, float] = factors["cityFactors"]
    tier_factors: dict[str, float] = factors["tierFactors"]
    hospital_type_factors: dict[str, float] = factors["hospitalTypeFactors"]
    room_factors: dict[str, float] = factors["roomFactors"]

    # Build empirical sampling weights from hospitals.json
    cities = ["Bhopal", "Indore", "Jabalpur"]
    city_weights = [0.35, 0.38, 0.27]

    # Pre-index hospital types and tiers per city
    city_hospitals: dict[str, list[dict]] = {c: [] for c in cities}
    for h in hospitals:
        if h["city"] in city_hospitals:
            city_hospitals[h["city"]].append(h)

    rows: list[dict] = []

    for _ in range(NUM_ROWS):
        treatment = treatments[int(rng.integers(0, len(treatments)))]
        city = str(rng.choice(cities, p=city_weights))

        # Sample a representative hospital profile in that city
        hosp_pool = city_hospitals[city]
        hosp = hosp_pool[int(rng.integers(0, len(hosp_pool)))]
        city_tier = hosp["tier"]
        hospital_type = hosp["type"]

        # Room distribution depends realistically on hospital type
        if hospital_type == "government":
            room_type = str(rng.choice(ROOM_TYPES, p=[0.74, 0.20, 0.06]))
        elif hospital_type == "trust":
            room_type = str(rng.choice(ROOM_TYPES, p=[0.42, 0.40, 0.18]))
        else:
            room_type = str(rng.choice(ROOM_TYPES, p=[0.24, 0.44, 0.32]))

        age_band = str(rng.choice(AGE_BANDS, p=AGE_WEIGHTS))

        base_stay = int(treatment["typicalStayDays"])
        if base_stay == 0:
            stay_days = 0
        else:
            # Older patients have slightly higher odds of +1/+2 stay days
            stay_shift_probs = (
                [0.18, 0.56, 0.20, 0.06]
                if age_band in ("0-17", "18-35")
                else [0.10, 0.46, 0.30, 0.14]
            )
            delta = int(rng.choice([-1, 0, 1, 2], p=stay_shift_probs))
            stay_days = max(1, base_stay + delta)

        c_factor = city_factors[city]
        t_factor = tier_factors.get(city_tier, 1.0)
        h_factor = hospital_type_factors[hospital_type]
        r_factor = room_factors[room_type]
        age_factor = AGE_UPLIFT[age_band]

        # Base multiplicative pricing model
        core_cost = (
            float(treatment["basePrice"])
            * c_factor
            * t_factor
            * h_factor
            * r_factor
            * age_factor
        )

        # Modest stay-day variance cost for inpatient admissions
        extra_stay_days = stay_days - base_stay
        per_diem_adjustment = extra_stay_days * (1600.0 * c_factor * h_factor * r_factor)

        # Realistic 8-12% noise (sigma = 0.095 -> ~9.5% std dev)
        noise_multiplier = float(np.clip(rng.normal(1.0, 0.095), 0.76, 1.28))

        total_cost = max(250, round((core_cost + per_diem_adjustment) * noise_multiplier))

        rows.append(
            {
                "treatment_id": treatment["id"],
                "city": city,
                "city_tier": city_tier,
                "hospital_type": hospital_type,
                "room_type": room_type,
                "stay_days": stay_days,
                "patient_age_band": age_band,
                "total_cost": int(total_cost),
            }
        )

    df = pd.DataFrame(rows)
    df.to_csv(OUTPUT_CSV, index=False)
    print(f"Generated {len(df)} synthetic rows -> {OUTPUT_CSV}")
    print(df.head(5).to_string(index=False))


if __name__ == "__main__":
    main()
