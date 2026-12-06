from __future__ import annotations

from pathlib import Path

import pandas as pd


def read_load(path: str | Path, clients: list[str] | None = None) -> pd.DataFrame:
    usecols = None if clients is None else (lambda c: c in clients or c.startswith("Unnamed") or c == "")
    df = pd.read_csv(path, sep=";", decimal=",", index_col=0, parse_dates=True, usecols=usecols)
    df.index.name = "time"
    return df.astype(float)


def to_hourly_kwh(load: pd.DataFrame) -> pd.DataFrame:
    start = load.index - pd.Timedelta(minutes=15)
    return (load / 4).groupby(start.floor("h")).sum().rename_axis("time")
