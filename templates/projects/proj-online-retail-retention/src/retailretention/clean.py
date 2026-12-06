from __future__ import annotations

import pandas as pd


def clean_sales(df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, int]]:
    """Apply the rules in order and count removed rows per rule.

    Rules: no_customer, cancelled (Invoice starts with "C"), non_positive_quantity, non_positive_price.
    Return (sales with a `revenue` column, {rule: rows removed}).
    """
    raise NotImplementedError("Implement clean_sales")
