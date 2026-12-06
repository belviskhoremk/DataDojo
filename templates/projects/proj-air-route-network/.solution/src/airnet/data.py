from __future__ import annotations

from pathlib import Path

import pandas as pd

AIRPORT_COLS = ["airport_id", "name", "city", "country", "iata", "icao", "lat", "lon", "alt", "utc_offset",
                "dst", "tz", "type", "source"]
ROUTE_COLS = ["airline", "airline_id", "src", "src_id", "dst", "dst_id", "codeshare", "stops", "equipment"]


def read_airports(path: str | Path) -> pd.DataFrame:
    return pd.read_csv(path, header=None, names=AIRPORT_COLS, na_values=["\\N"], keep_default_na=False)


def read_routes(path: str | Path) -> pd.DataFrame:
    return pd.read_csv(path, header=None, names=ROUTE_COLS, na_values=["\\N"], keep_default_na=False)


def route_edges(routes: pd.DataFrame, airports: pd.DataFrame) -> pd.DataFrame:
    known = set(airports["iata"].dropna())
    r = routes[(routes["stops"] == 0) & routes["src"].isin(known) & routes["dst"].isin(known)]
    return (r.groupby(["src", "dst"])["airline"].nunique().rename("n_airlines").reset_index())
