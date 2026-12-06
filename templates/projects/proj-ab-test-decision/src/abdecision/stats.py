from __future__ import annotations

import numpy as np


def diff_proportions(x1: int, n1: int, x0: int, n0: int, level: float = 0.95) -> dict:
    """Difference p1 - p0 with a normal-approximation interval. Keys: diff, lo, hi."""
    raise NotImplementedError("Implement diff_proportions")


def bootstrap_diff_means(a, b, n_boot: int = 2000, seed: int = 0, level: float = 0.95) -> dict:
    """mean(a) - mean(b) with a percentile bootstrap interval (resample each group). Keys: diff, lo, hi."""
    raise NotImplementedError("Implement bootstrap_diff_means")
