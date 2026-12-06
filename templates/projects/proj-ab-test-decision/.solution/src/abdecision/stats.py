from __future__ import annotations

import numpy as np
from scipy import stats


def diff_proportions(x1: int, n1: int, x0: int, n0: int, level: float = 0.95) -> dict:
    p1, p0 = x1 / n1, x0 / n0
    se = np.sqrt(p1 * (1 - p1) / n1 + p0 * (1 - p0) / n0)
    z = stats.norm.ppf(0.5 + level / 2)
    d = p1 - p0
    return {"diff": float(d), "lo": float(d - z * se), "hi": float(d + z * se)}


def bootstrap_diff_means(a, b, n_boot: int = 2000, seed: int = 0, level: float = 0.95) -> dict:
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    rng = np.random.default_rng(seed)
    boots = np.empty(n_boot)
    for i in range(n_boot):
        boots[i] = rng.choice(a, a.size).mean() - rng.choice(b, b.size).mean()
    alpha = 1 - level
    lo, hi = np.quantile(boots, [alpha / 2, 1 - alpha / 2])
    return {"diff": float(a.mean() - b.mean()), "lo": float(lo), "hi": float(hi)}
