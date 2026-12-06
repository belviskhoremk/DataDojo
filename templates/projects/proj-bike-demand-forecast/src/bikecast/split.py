from __future__ import annotations

import pandas as pd


def time_split(df: pd.DataFrame, test_start: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Return (train, test): dates before `test_start`, and from `test_start` on."""
    raise NotImplementedError("Implement time_split")
