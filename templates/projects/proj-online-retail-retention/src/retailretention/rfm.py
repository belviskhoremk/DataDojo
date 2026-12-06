from __future__ import annotations

import pandas as pd


def rfm_table(sales: pd.DataFrame, snapshot: pd.Timestamp) -> pd.DataFrame:
    """One row per customer: customer_id, recency (days), frequency (distinct invoices), monetary."""
    raise NotImplementedError("Implement rfm_table")
