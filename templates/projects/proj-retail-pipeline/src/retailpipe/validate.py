from __future__ import annotations

import polars as pl


def check_sales(df: pl.DataFrame) -> list[str]:
    """Return a list of human-readable problems (empty if none):
    missing Invoice, StockCode or InvoiceDate; cancellations; non-positive Quantity or Price;
    exact duplicate rows; revenue not equal to Quantity * Price."""
    raise NotImplementedError("Implement check_sales")
