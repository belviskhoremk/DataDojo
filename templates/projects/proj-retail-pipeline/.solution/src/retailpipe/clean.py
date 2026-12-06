from __future__ import annotations

import polars as pl


def clean_sales(lf: pl.LazyFrame) -> pl.LazyFrame:
    return (lf.filter(~pl.col("Invoice").str.starts_with("C"),
                      pl.col("Quantity") > 0,
                      pl.col("Price") > 0,
                      pl.col("StockCode").str.contains(r"^\d{5}"))
              .unique(maintain_order=True)
              .with_columns(revenue=pl.col("Quantity") * pl.col("Price")))
