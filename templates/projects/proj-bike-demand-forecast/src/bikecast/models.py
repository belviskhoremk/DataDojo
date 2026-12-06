from __future__ import annotations

import pandas as pd
from sklearn.pipeline import Pipeline

# Columns the model may use: only information available the evening before
# (plus the weather of the day, standing in for a weather forecast).
FEATURES: list[str] = []


def fit_model(train: pd.DataFrame) -> Pipeline:
    """Fit a scikit-learn Pipeline (preprocessing inside) predicting `cnt` from FEATURES."""
    raise NotImplementedError("Implement fit_model")


def naive_forecast(test: pd.DataFrame, lag: int) -> pd.Series:
    """Predict `cnt` as the value `lag` days earlier (use the lag1 or lag7 column)."""
    raise NotImplementedError("Implement naive_forecast")
