from __future__ import annotations

import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import StandardScaler

FEATURES: list[str] = ["lag1", "lag7", "roll7", "temp_c", "hum", "windspeed", "workingday", "weathersit", "holiday"]


def fit_model(train: pd.DataFrame) -> Pipeline:
    """Fit a scaled ridge regression predicting `cnt` from FEATURES."""
    model = make_pipeline(StandardScaler(), Ridge(alpha=1.0))
    return model.fit(train[FEATURES], train["cnt"])


def naive_forecast(test: pd.DataFrame, lag: int) -> pd.Series:
    """Predict `cnt` as the value `lag` days earlier."""
    return test[f"lag{lag}"]
