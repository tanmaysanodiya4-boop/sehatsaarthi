"""
Generate a realistic synthetic medical treatment-cost dataset (7,000 rows)
calibrated to Tier 2/3 India benchmarks from /data/treatments.json,
/data/factors.json, and /data/hospitals.json.

============================================================================
SIMULATION ASSUMPTIONS (synthetic)
============================================================================
1. Stay Days Distribution:
   - Outpatient/diagnostic items (typicalStayDays == 0) remain 0 days.
   - Inpatient treatments draw stay_days from a treatment- and age-dependent
     discrete distribution: older bands (36-55, 56+) shift toward longer stays.
   - Complication events add +1 to +4 extra stay days.

2. Complication Events (Right-Skewed Heavy Tail):
   - Probability depends on patient age band and procedure complexity:
       * Outpatient (typicalStayDays == 0): 0% complication risk.
       * Base procedure risk: 4% (low stay) up to 14% (cardiac/ortho/neuro/ICU).
       * Age multiplier: 0-17 (0.7x), 18-35 (0.85x), 36-55 (1.2x), 56+ (1.75x).
   - When triggered, adds extra stay days (+1 to +4) AND a right-skewed
     lognormal extra cost (heavy tail, sigma = 0.55) representing ICU escalation,
     repeat diagnostics, or specialist consumables.

3. Interaction Effects (Beyond Simple Multiplicative Formula):
   - Treatment-specific private-hospital premiums: high-acuity procedures
     (angioplasty, knee replacement, stroke, laparoscopy, urology) carry an
     extra +12% to +22% specialist/consumable premium in private hospitals,
     whereas government hospitals remain near fixed subsidized rates.
   - City-tier x hospital-type interaction: Tier 3 private facilities price
     slightly lower (0.86x relative to Tier 2) than Tier 3 government centers (0.98x).
   - Stay-dependent room surcharge: higher room categories (semi-private, private)
     scale both procedure overhead and daily room-bed charges across stay_days.

4. City Cost Differentiation:
   - Uses meaningful city indices from /data/factors.json (Indore 1.15, Bhopal 1.00,
     Jabalpur 0.85) plus realistic commercial-hub private variance in Indore.

5. Unexplained Noise:
   - Multiplicative Gaussian noise (~9% std dev) represents case-to-case clinical
     and billing variability.
============================================================================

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

NUM_ROWS = 7000
RANDOM_SEED = 42

AGE_BANDS = ["0-17", "18-35", "36-55", "56+"]
AGE_WEIGHTS = [0.12, 0.30, 0.35, 0.23]
AGE_UPLIFT = {
    "0-17": 0.94,
    "18-35": 1.00,
    "36-55": 1.07,
    "56+": 1.16,
}
AGE_COMP_MULT = {
    "0-17": 0.70,
    "18-35": 0.85,
    "36-55": 1.20,
    "56+": 1.75,
}
AGE_EXTRA_STAY_MEAN = {
    "0-17": 0.0,
    "18-35": 0.15,
    "36-55": 0.55,
    "56+": 1.15,
}

ROOM_TYPES = ["general", "semi-private", "private"]

# High-acuity procedures that carry specialist/implant premiums in private hospitals
PRIVATE_TREATMENT_PREMIUM = {
    "trt-09": 0.22,  # Angioplasty + stent
    "trt-07": 0.20,  # Knee replacement
    "trt-19": 0.18,  # Acute stroke stabilization
    "trt-18": 0.16,  # NICU 3-day care
    "trt-11": 0.14,  # Fracture fixation
    "trt-04": 0.12,  # Laparoscopic appendectomy
    "trt-12": 0.12,  # Laparoscopic gallbladder
    "trt-14": 0.12,  # Kidney stone laser
    "trt-06": 0.10,  # C-section
    "trt-24": 0.22,  # CABG bypass
    "trt-25": 0.20,  # Heart valve replacement
    "trt-38": 0.20,  # Total hip replacement
    "trt-71": 0.18,  # Craniotomy
    "trt-125": 0.16, # Radiotherapy course
    "trt-131": 0.16, # Polytrauma stabilization
}


def load_seed_data() -> tuple[list[dict], dict, list[dict]]:
    with open(DATA_DIR / "treatments.json", "r", encoding="utf-8") as f:
        treatments = json.load(f)
    with open(DATA_DIR / "factors.json", "r", encoding="utf-8") as f:
        factors = json.load(f)
    with open(DATA_DIR / "hospitals.json", "r", encoding="utf-8") as f:
        hospitals = json.load(f)
    return treatments, factors, hospitals


def simulate_episode(
    rng: np.random.Generator,
    treatment: dict,
    city: str,
    city_tier: str,
    hospital_type: str,
    room_type: str,
    age_band: str,
    factors: dict,
) -> tuple[int, int]:
    """
    Draws one hospital episode and returns (stay_days, total_cost).
    Also used by train.py to measure the noise floor: the error that no model can remove.
    """
    city_factors = factors["cityFactors"]
    hospital_type_factors = factors["hospitalTypeFactors"]
    room_factors = factors["roomFactors"]
    base_stay = int(treatment["typicalStayDays"])
    trt_id = str(treatment["id"])

    # 1. Treatment- and age-dependent stay_days + complication simulation
    complication_occurred = False
    extra_comp_stay = 0
    if base_stay == 0:
        stay_days = 0
    else:
        # Base stay variation around typicalStayDays + age shift
        base_jitter = int(rng.choice([-1, 0, 0, 1, 2]))
        age_shift = int(rng.poisson(AGE_EXTRA_STAY_MEAN[age_band]))
        stay_days = max(1, base_stay + base_jitter + age_shift)

        # Complication probability depends on treatment acuity and age band
        base_comp_prob = 0.13 if trt_id in PRIVATE_TREATMENT_PREMIUM else 0.05
        p_comp = min(0.32, base_comp_prob * AGE_COMP_MULT[age_band])
        if float(rng.random()) < p_comp:
            complication_occurred = True
            extra_comp_stay = 1 + int(rng.integers(0, 4))  # +1 to +4 days
            stay_days += extra_comp_stay

    # 2. Base multipliers
    c_factor = float(city_factors[city])
    h_factor = float(hospital_type_factors[hospital_type])
    r_factor = float(room_factors[room_type])
    age_factor = AGE_UPLIFT[age_band]

    # 3. Interaction effects:
    # (a) City-tier x hospital-type interaction
    if city_tier == "Tier 3":
        tier_hosp_mult = (
            0.86 if hospital_type == "private" else 0.90 if hospital_type == "trust" else 0.98
        )
    else:
        tier_hosp_mult = 1.0

    # (b) Treatment-specific private-hospital specialist/consumable premium
    priv_premium = (
        1.0 + PRIVATE_TREATMENT_PREMIUM.get(trt_id, 0.04)
        if hospital_type == "private"
        else 1.0
    )

    # (c) Room effect: moderate procedure overhead + stay-days-scaled daily room charge
    proc_room_mult = 1.0 + 0.35 * (r_factor - 1.0)
    core_cost = (
        float(treatment["basePrice"])
        * c_factor
        * h_factor
        * tier_hosp_mult
        * priv_premium
        * proc_room_mult
        * age_factor
    )

    # Per-day ward/room differential growing with stay_days
    per_day_room_cost = (
        stay_days * 1650.0 * c_factor * h_factor * (r_factor - 0.55)
        if stay_days > 0
        else 0.0
    )

    # 4. Complication right-skewed heavy-tail cost surge
    comp_cost = 0.0
    if complication_occurred:
        mean_comp = max(4500.0, float(treatment["basePrice"]) * 0.22 * h_factor * c_factor)
        comp_cost = float(
            np.clip(
                rng.lognormal(mean=np.log(mean_comp), sigma=0.55),
                2500.0,
                180000.0,
            )
        )

    # 5. Case-to-case noise (~9%)
    noise_mult = float(np.clip(rng.normal(1.0, 0.09), 0.78, 1.25))

    total_cost = max(
        250,
        round((core_cost + per_day_room_cost + comp_cost) * noise_mult),
    )

    return stay_days, int(total_cost)


def simulate_rows(n: int, seed: int) -> pd.DataFrame:
    """n simulated bills. The same seed always gives the same rows."""
    rng = np.random.default_rng(seed)
    treatments, factors, hospitals = load_seed_data()

    cities = ["Bhopal", "Indore", "Jabalpur"]
    city_weights = [0.34, 0.36, 0.30]

    city_hospitals: dict[str, list[dict]] = {c: [] for c in cities}
    for h in hospitals:
        if h["city"] in city_hospitals:
            city_hospitals[h["city"]].append(h)

    rows: list[dict] = []

    for _ in range(n):
        treatment = treatments[int(rng.integers(0, len(treatments)))]
        city = str(rng.choice(cities, p=city_weights))

        hosp_pool = city_hospitals[city]
        hosp = hosp_pool[int(rng.integers(0, len(hosp_pool)))]
        city_tier = hosp["tier"]
        hospital_type = hosp["type"]

        if hospital_type == "government":
            room_type = str(rng.choice(ROOM_TYPES, p=[0.74, 0.20, 0.06]))
        elif hospital_type == "trust":
            room_type = str(rng.choice(ROOM_TYPES, p=[0.42, 0.40, 0.18]))
        else:
            room_type = str(rng.choice(ROOM_TYPES, p=[0.24, 0.44, 0.32]))

        age_band = str(rng.choice(AGE_BANDS, p=AGE_WEIGHTS))
        trt_id = str(treatment["id"])
        stay_days, total_cost = simulate_episode(
            rng, treatment, city, city_tier, hospital_type, room_type, age_band, factors
        )

        rows.append(
            {
                "treatment_id": trt_id,
                "city": city,
                "city_tier": city_tier,
                "hospital_type": hospital_type,
                "room_type": room_type,
                "stay_days": stay_days,
                "patient_age_band": age_band,
                "total_cost": int(total_cost),
            }
        )

    return pd.DataFrame(rows)


def main() -> None:
    df = simulate_rows(NUM_ROWS, RANDOM_SEED)
    df.to_csv(OUTPUT_CSV, index=False)
    print(f"Generated {len(df)} realistic synthetic rows -> {OUTPUT_CSV}")
    print(df.head(5).to_string(index=False))


if __name__ == "__main__":
    main()
