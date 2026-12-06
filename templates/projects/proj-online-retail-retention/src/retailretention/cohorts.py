from __future__ import annotations

import pandas as pd


def cohort_retention(sales: pd.DataFrame) -> pd.DataFrame:
    """Share of each first-purchase month cohort that buys k months later.

    Index: cohort month as a "YYYY-MM" string; columns: integers 0, 1, 2, ...; month 0 is always 1.0.
    Missing combinations (the future) stay NaN.
    """
    raise NotImplementedError("Implement cohort_retention")
