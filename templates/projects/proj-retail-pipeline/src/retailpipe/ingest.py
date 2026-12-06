from __future__ import annotations

from pathlib import Path

import polars as pl


def csv_to_parquet(csv_path: str | Path, parquet_path: str | Path) -> pl.DataFrame:
    """Read the raw CSV with an explicit schema and write it to Parquet unchanged otherwise.

    `Invoice` and `StockCode` are text (codes such as 489434 and 85123A, and cancellations C489449),
    `Customer ID` is renamed `customer_id` and stored as a nullable integer, `InvoiceDate` is a datetime.
    Return the DataFrame that was written.
    """
    raise NotImplementedError("Implement csv_to_parquet")
