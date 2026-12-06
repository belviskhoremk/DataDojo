from __future__ import annotations

import numpy as np
import pandas as pd


def group_metrics(y_true, y_pred, group) -> pd.DataFrame:
    d = pd.DataFrame({"y": np.asarray(y_true), "p": np.asarray(y_pred), "g": np.asarray(group)})
    rows = {}
    for g, s in d.groupby("g"):
        pos, neg, sel = s["y"] == 1, s["y"] == 0, s["p"] == 1
        rows[g] = {
            "n": len(s),
            "base_rate": pos.mean(),
            "selection_rate": sel.mean(),
            "tpr": s.loc[pos, "p"].mean() if pos.any() else np.nan,
            "fpr": s.loc[neg, "p"].mean() if neg.any() else np.nan,
            "ppv": s.loc[sel, "y"].mean() if sel.any() else np.nan,
        }
    return pd.DataFrame.from_dict(rows, orient="index").rename_axis("group").sort_index()


def impact_ratio(rates: pd.DataFrame) -> float:
    return float(rates["selection_rate"].min() / rates["selection_rate"].max())


def bootstrap_gap(y_true, y_pred, group, metric: str, a: str, b: str, n_boot: int = 500, seed: int = 0):
    rng = np.random.default_rng(seed)
    y, p, g = np.asarray(y_true), np.asarray(y_pred), np.asarray(group)
    gaps = []
    for _ in range(n_boot):
        i = rng.integers(0, len(y), len(y))
        r = group_metrics(y[i], p[i], g[i])
        gaps.append(r.loc[a, metric] - r.loc[b, metric])
    return tuple(float(x) for x in np.nanpercentile(gaps, [2.5, 97.5]))
