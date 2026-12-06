from __future__ import annotations

from pathlib import Path

import pandas as pd

AIRPORT_COLS = ["airport_id", "name", "city", "country", "iata", "icao", "lat", "lon", "alt", "utc_offset",
                "dst", "tz", "type", "source"]
ROUTE_COLS = ["airline", "airline_id", "src", "src_id", "dst", "dst_id", "codeshare", "stops", "equipment"]


def read_airports(path: str | Path) -> pd.DataFrame:
    """Read airports.dat (no header, `\\N` means missing) with the columns AIRPORT_COLS."""
    raise NotImplementedError("Implement read_airports")


def read_routes(path: str | Path) -> pd.DataFrame:
    """Read routes.dat (no header, `\\N` means missing) with the columns ROUTE_COLS."""
    raise NotImplementedError("Implement read_routes")


def route_edges(routes: pd.DataFrame, airports: pd.DataFrame) -> pd.DataFrame:
    """One row per directed airport pair (`src`, `dst`, IATA codes) served non-stop, with `n_airlines`
    (distinct airlines). Drop routes with stops, and routes whose airports are not in `airports`
    (matched on IATA code)."""
    raise NotImplementedError("Implement route_edges")
