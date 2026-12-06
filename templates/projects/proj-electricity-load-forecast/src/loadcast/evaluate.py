from __future__ import annotations

import pandas as pd


def rolling_origin_days(index: pd.DatetimeIndex, n_folds: int) -> list[pd.Timestamp]:
    """The midnights that start the last `n_folds` complete days of `index`, oldest first. Each fold trains
    on everything before its midnight and forecasts the 24 hours that follow."""
    raise NotImplementedError("Implement rolling_origin_days")


def mae(y_true, y_pred) -> float:
    raise NotImplementedError("Implement mae")
