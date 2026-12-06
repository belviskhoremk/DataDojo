from __future__ import annotations

import numpy as np
import pandas as pd


def rolling_origin_days(index: pd.DatetimeIndex, n_folds: int) -> list[pd.Timestamp]:
    days = pd.Series(1, index=index).groupby(index.normalize()).size()
    complete = days[days == 24].index
    return list(complete[-n_folds:])


def mae(y_true, y_pred) -> float:
    return float(np.mean(np.abs(np.asarray(y_true, float) - np.asarray(y_pred, float))))
