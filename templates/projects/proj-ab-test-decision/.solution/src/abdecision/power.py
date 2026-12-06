from __future__ import annotations

import math

from scipy import stats


def sample_size_per_group(p0: float, mde: float, alpha: float = 0.05, power: float = 0.8) -> int:
    p1 = p0 + mde
    pbar = (p0 + p1) / 2
    za, zb = stats.norm.ppf(1 - alpha / 2), stats.norm.ppf(power)
    num = (za * math.sqrt(2 * pbar * (1 - pbar)) + zb * math.sqrt(p0 * (1 - p0) + p1 * (1 - p1))) ** 2
    return math.ceil(num / mde**2)
