from __future__ import annotations


def sample_size_per_group(p0: float, mde: float, alpha: float = 0.05, power: float = 0.8) -> int:
    """Users per group to detect p1 = p0 + mde with a two-sided two-proportion z-test (round up)."""
    raise NotImplementedError("Implement sample_size_per_group")
