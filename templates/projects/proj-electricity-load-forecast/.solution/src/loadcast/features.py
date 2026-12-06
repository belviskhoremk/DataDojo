from __future__ import annotations

import pandas as pd


def make_features(series: pd.Series) -> pd.DataFrame:
    s = series.asfreq("h")
    df = pd.DataFrame({
        "hour": s.index.hour,
        "dow": s.index.day_of_week,
        "lag_48": s.shift(48),
        "lag_168": s.shift(168),
        "y": s,
    }, index=s.index)
    return df.dropna()
