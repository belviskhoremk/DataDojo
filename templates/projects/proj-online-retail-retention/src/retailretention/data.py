from __future__ import annotations

from pathlib import Path

import pandas as pd


def load_transactions(path: str | Path) -> pd.DataFrame:
    """Read the CSV: Invoice and StockCode as str, parse InvoiceDate, rename `Customer ID` to `customer_id` (Int64)."""
    raise NotImplementedError("Implement load_transactions")
