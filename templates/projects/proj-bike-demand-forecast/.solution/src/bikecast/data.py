from __future__ import annotations

from pathlib import Path

import pandas as pd


def load_daily(path: str | Path) -> pd.DataFrame:
    """Read day.csv, parse `dteday`, add `temp_c` (temp * 41) and sort by date."""
    df = pd.read_csv(path, parse_dates=["dteday"])
    return df.assign(temp_c=df["temp"] * 41).sort_values("dteday").reset_index(drop=True)
