from __future__ import annotations

from scipy import stats


def srm_pvalue(n_control: int, n_treatment: int, expected_share: float = 0.5) -> float:
    total = n_control + n_treatment
    expected = [total * (1 - expected_share), total * expected_share]
    return float(stats.chisquare([n_control, n_treatment], f_exp=expected).pvalue)
