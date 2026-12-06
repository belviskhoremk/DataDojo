from __future__ import annotations

import pandas as pd

RULES = {
    "no_customer": lambda d: d["customer_id"].isna(),
    "cancelled": lambda d: d["Invoice"].str.startswith("C"),
    "non_positive_quantity": lambda d: d["Quantity"] <= 0,
    "non_positive_price": lambda d: d["Price"] <= 0,
}


def clean_sales(df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, int]]:
    removed: dict[str, int] = {}
    out = df
    for name, rule in RULES.items():
        drop = rule(out).fillna(False).astype(bool)
        removed[name] = int(drop.sum())
        out = out.loc[~drop]
    return out.assign(revenue=out["Quantity"] * out["Price"]).reset_index(drop=True), removed
