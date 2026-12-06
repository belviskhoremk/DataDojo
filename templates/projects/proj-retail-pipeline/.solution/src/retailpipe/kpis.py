from __future__ import annotations

from pathlib import Path

import duckdb
import pandas as pd

SQL = """
SELECT strftime(InvoiceDate, '%Y-%m') AS month,
       sum(revenue) AS revenue,
       count(DISTINCT Invoice) AS orders,
       count(DISTINCT customer_id) AS customers,
       sum(revenue) / count(DISTINCT Invoice) AS aov
FROM read_parquet(?)
GROUP BY 1
ORDER BY 1
"""


def monthly_kpis(parquet_path: str | Path) -> pd.DataFrame:
    with duckdb.connect() as con:
        return con.execute(SQL, [str(parquet_path)]).df()
