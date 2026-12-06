from __future__ import annotations

from pathlib import Path

import pandas as pd


def read_load(path: str | Path, clients: list[str] | None = None) -> pd.DataFrame:
    """Read the semicolon-separated file (decimal comma) into a DataFrame of floats, one column per
    client (MT_001, ...), indexed by a DatetimeIndex. Keep only `clients` if given."""
    raise NotImplementedError("Implement read_load")


def to_hourly_kwh(load: pd.DataFrame) -> pd.DataFrame:
    """Convert 15-minute readings in kW to hourly energy in kWh.

    Each reading is the mean power over the 15 minutes that END at its timestamp (00:15 covers 00:00 to
    00:15), so energy is kW / 4, and the hour labelled 00:00 holds the readings stamped 00:15, 00:30,
    00:45 and 01:00. Return a DataFrame indexed by the start of each hour.
    """
    raise NotImplementedError("Implement to_hourly_kwh")
