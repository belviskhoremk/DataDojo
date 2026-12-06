from __future__ import annotations

import pandas as pd


def make_features(df: pd.DataFrame) -> pd.DataFrame:
    """Add lag1, lag7 and roll7 (mean of the 7 previous days), computed from the past only.

    Drop the first rows where a feature is missing. Do not create features from same-day
    `cnt`, `casual` or `registered`.
    """
    raise NotImplementedError("Implement make_features")
