from __future__ import annotations


def srm_pvalue(n_control: int, n_treatment: int, expected_share: float = 0.5) -> float:
    """Chi-squared goodness-of-fit p-value of the observed split against the planned share."""
    raise NotImplementedError("Implement srm_pvalue")
