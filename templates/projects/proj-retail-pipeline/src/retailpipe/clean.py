from __future__ import annotations

import polars as pl


def clean_sales(lf: pl.LazyFrame) -> pl.LazyFrame:
    """Valid product sales: drop cancellations (Invoice starting with C), non-positive Quantity or Price,
    StockCodes that do not start with five digits (postage, fees, manual lines) and exact duplicate rows;
    add `revenue = Quantity * Price`. Keep it lazy."""
    raise NotImplementedError("Implement clean_sales")
