from __future__ import annotations

import polars as pl


def check_sales(df: pl.DataFrame) -> list[str]:
    problems = []
    for col in ("Invoice", "StockCode", "InvoiceDate"):
        n = df[col].null_count()
        if n:
            problems.append(f"{n} rows with missing {col}")
    n = df.filter(pl.col("Invoice").str.starts_with("C")).height
    if n:
        problems.append(f"{n} cancellation rows")
    for col in ("Quantity", "Price"):
        n = df.filter(pl.col(col) <= 0).height
        if n:
            problems.append(f"{n} rows with non-positive {col}")
    n = df.height - df.unique().height
    if n:
        problems.append(f"{n} duplicated rows")
    if "revenue" in df.columns:
        n = df.filter((pl.col("revenue") - pl.col("Quantity") * pl.col("Price")).abs() > 1e-9).height
        if n:
            problems.append(f"{n} rows where revenue != Quantity * Price")
    return problems
