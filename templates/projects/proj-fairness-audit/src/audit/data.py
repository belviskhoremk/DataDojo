from __future__ import annotations

from pathlib import Path

import pandas as pd

COLUMNS = ["age", "workclass", "fnlwgt", "education", "education_num", "marital_status", "occupation",
           "relationship", "race", "sex", "capital_gain", "capital_loss", "hours_per_week", "native_country",
           "income"]


def load_adult(path: str | Path) -> pd.DataFrame:
    """Read adult.data or adult.test (no header, comma and space separated, `?` for missing).

    adult.test starts with a non-data line (`|1x3 Cross validator`) and its labels end with a dot
    (`>50K.`). Return COLUMNS plus `y` (1 if income is above 50K), with text values stripped and `?` as NA.
    """
    raise NotImplementedError("Implement load_adult")
