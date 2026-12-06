from __future__ import annotations

from pathlib import Path

import polars as pl


def csv_to_parquet(csv_path: str | Path, parquet_path: str | Path) -> pl.DataFrame:
    df = (pl.read_csv(csv_path, schema_overrides={"Invoice": pl.Utf8, "StockCode": pl.Utf8, "Customer ID": pl.Float64})
          .rename({"Customer ID": "customer_id"})
          .with_columns(pl.col("customer_id").cast(pl.Int64),
                        pl.col("InvoiceDate").str.to_datetime("%Y-%m-%d %H:%M:%S")))
    Path(parquet_path).parent.mkdir(parents=True, exist_ok=True)
    df.write_parquet(parquet_path)
    return df
