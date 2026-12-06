from __future__ import annotations

import pandas as pd


def make_features(series: pd.Series) -> pd.DataFrame:
    """Features for a forecast made at midnight for every hour of the next day.

    Columns: `hour`, `dow` (Monday = 0), `lag_48` (same hour two days before: the latest same-hour value
    known at midnight the day before) and `lag_168` (same hour one week before), plus the target `y`.
    Drop rows with missing lags. Never use values from later than the forecast origin.
    """
    raise NotImplementedError("Implement make_features")
