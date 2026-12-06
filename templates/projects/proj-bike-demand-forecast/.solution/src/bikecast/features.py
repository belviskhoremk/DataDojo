from __future__ import annotations

import pandas as pd


def make_features(df: pd.DataFrame) -> pd.DataFrame:
    """Add lag1, lag7 and roll7 (mean of the 7 previous days), computed from the past only."""
    out = df.sort_values("dteday").copy()
    past = out["cnt"].shift(1)
    out["lag1"] = past
    out["lag7"] = out["cnt"].shift(7)
    out["roll7"] = past.rolling(7).mean()
    return out.dropna(subset=["lag1", "lag7", "roll7"]).reset_index(drop=True)
