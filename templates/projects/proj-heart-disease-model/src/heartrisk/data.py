from __future__ import annotations

from pathlib import Path

import pandas as pd

COLUMNS = ["age", "sex", "cp", "trestbps", "chol", "fbs", "restecg", "thalach",
           "exang", "oldpeak", "slope", "ca", "thal", "num"]


def load_cleveland(path: str | Path) -> pd.DataFrame:
    """Read processed.cleveland.data with COLUMNS, `?` as missing; add `disease` (num > 0, int); drop `num`."""
    raise NotImplementedError("Implement load_cleveland")
