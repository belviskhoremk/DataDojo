from __future__ import annotations

from pathlib import Path

import pandas as pd


def load_transactions(path: str | Path) -> pd.DataFrame:
    df = pd.read_csv(path, dtype={"Invoice": str, "StockCode": str}, parse_dates=["InvoiceDate"])
    df = df.rename(columns={"Customer ID": "customer_id"})
    df["customer_id"] = df["customer_id"].astype("Int64")
    return df
