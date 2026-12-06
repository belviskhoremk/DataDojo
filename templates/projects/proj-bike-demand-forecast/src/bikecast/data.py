from __future__ import annotations

from pathlib import Path

import pandas as pd


def load_daily(path: str | Path) -> pd.DataFrame:
    """Read day.csv, parse `dteday`, add `temp_c` (temp * 41) and sort by date."""
    raise NotImplementedError("Implement load_daily")
