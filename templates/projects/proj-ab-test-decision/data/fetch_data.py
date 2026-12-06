"""Generate the experiment data into data/raw/experiment.csv.

This experiment is simulated (there is no public dataset of real user-level checkout experiments with an
open license). The simulation is seeded, so everyone gets the same data. The true effects are written in
`TRUE_EFFECTS` below: analyse the data first, then compare your conclusions with them.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

RAW = Path(__file__).resolve().parent / "raw"
SEED = 20260412
N_USERS = 40_000
DAYS = 28
TRUE_EFFECTS = {
    "conversion_lift_week1_points": 0.9,   # novelty: larger at the start
    "conversion_lift_later_points": 0.4,
    "order_value_change_pct": -3.0,        # free shipping threshold nudges smaller baskets
}


def simulate(seed: int = SEED, n: int = N_USERS) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    day = rng.integers(0, DAYS, n)
    variant = rng.choice(["control", "treatment"], n)
    device = rng.choice(["mobile", "desktop"], n, p=[0.62, 0.38])
    returning = rng.random(n) < 0.4
    base = np.where(device == "desktop", 0.055, 0.035) + np.where(returning, 0.012, 0.0)
    lift = np.where(day < 7, TRUE_EFFECTS["conversion_lift_week1_points"], TRUE_EFFECTS["conversion_lift_later_points"]) / 100
    p = base + np.where(variant == "treatment", lift, 0.0)
    converted = rng.random(n) < p
    aov = rng.lognormal(mean=4.1, sigma=0.5, size=n)
    aov = np.where(variant == "treatment", aov * (1 + TRUE_EFFECTS["order_value_change_pct"] / 100), aov)
    revenue = np.where(converted, np.round(aov, 2), 0.0)
    start = pd.Timestamp("2026-04-06")
    return pd.DataFrame({
        "user_id": [f"v{200000 + i}" for i in rng.permutation(n)],
        "date": (start + pd.to_timedelta(day, unit="D")).strftime("%Y-%m-%d"),
        "variant": variant,
        "device": device,
        "returning": returning,
        "converted": converted.astype(int),
        "revenue": revenue,
    }).sort_values(["date", "user_id"]).reset_index(drop=True)


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / "experiment.csv"
    simulate().to_csv(out, index=False)
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
