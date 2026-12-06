from __future__ import annotations

import pandas as pd


def rfm_table(sales: pd.DataFrame, snapshot: pd.Timestamp) -> pd.DataFrame:
    g = (sales.groupby("customer_id", as_index=False)
         .agg(last=("InvoiceDate", "max"), frequency=("Invoice", "nunique"), monetary=("revenue", "sum")))
    g["recency"] = (snapshot - g["last"]).dt.days
    return g[["customer_id", "recency", "frequency", "monetary"]].sort_values("customer_id").reset_index(drop=True)
