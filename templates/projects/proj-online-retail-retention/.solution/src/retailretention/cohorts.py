from __future__ import annotations

import pandas as pd


def cohort_retention(sales: pd.DataFrame) -> pd.DataFrame:
    month = sales["InvoiceDate"].dt.to_period("M")
    d = pd.DataFrame({"customer_id": sales["customer_id"], "month": month})
    d["cohort"] = d.groupby("customer_id")["month"].transform("min")
    d["k"] = (d["month"] - d["cohort"]).map(lambda x: x.n)
    active = d.drop_duplicates(["customer_id", "k"]).groupby(["cohort", "k"]).size().unstack(fill_value=0)
    size = active[0]
    table = active.div(size, axis=0)
    # Months that lie beyond the last observed month are unknown, not zero.
    last = d["month"].max()
    for cohort in table.index:
        horizon = (last - cohort).n
        table.loc[cohort, [k for k in table.columns if k > horizon]] = float("nan")
    table.index = table.index.astype(str)
    table.columns = [int(c) for c in table.columns]
    return table
