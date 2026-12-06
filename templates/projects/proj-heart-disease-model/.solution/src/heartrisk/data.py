from __future__ import annotations

from pathlib import Path

import pandas as pd

COLUMNS = ["age", "sex", "cp", "trestbps", "chol", "fbs", "restecg", "thalach",
           "exang", "oldpeak", "slope", "ca", "thal", "num"]


def load_cleveland(path: str | Path) -> pd.DataFrame:
    """Read processed.cleveland.data with COLUMNS, `?` as missing; add `disease`; drop `num`."""
    df = pd.read_csv(path, header=None, names=COLUMNS, na_values="?")
    return df.assign(disease=(df["num"] > 0).astype(int)).drop(columns="num")
