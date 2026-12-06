from __future__ import annotations

from pathlib import Path

import pandas as pd


def monthly_kpis(parquet_path: str | Path) -> pd.DataFrame:
    """With one DuckDB SQL query on the clean Parquet file, return one row per month (`month` as
    'YYYY-MM', sorted) with `revenue`, `orders` (distinct invoices), `customers` (distinct known
    customers) and `aov` (revenue / orders)."""
    raise NotImplementedError("Implement monthly_kpis")
