import math

import numpy as np


def test_srm_pvalue():
    from abdecision.checks import srm_pvalue

    assert srm_pvalue(5000, 5000) == 1.0
    assert srm_pvalue(5000, 5300) < 0.01
    assert 0.3 < srm_pvalue(10_000, 10_100) < 0.6


def test_diff_proportions_known_case():
    from abdecision.stats import diff_proportions

    r = diff_proportions(120, 2000, 100, 2000)
    se = math.sqrt(0.06 * 0.94 / 2000 + 0.05 * 0.95 / 2000)
    assert abs(r["diff"] - 0.01) < 1e-12
    assert abs(r["lo"] - (0.01 - 1.959964 * se)) < 1e-5
    assert abs(r["hi"] - (0.01 + 1.959964 * se)) < 1e-5


def test_bootstrap_is_seeded_and_sensible():
    from abdecision.stats import bootstrap_diff_means

    rng = np.random.default_rng(1)
    a, b = rng.normal(10.5, 2, 800), rng.normal(10, 2, 800)
    r1 = bootstrap_diff_means(a, b, n_boot=1000, seed=3)
    r2 = bootstrap_diff_means(a, b, n_boot=1000, seed=3)
    assert r1 == r2, "use the seed so results are reproducible"
    assert abs(r1["diff"] - (a.mean() - b.mean())) < 1e-12
    assert r1["lo"] < r1["diff"] < r1["hi"]
    assert 0.25 < r1["hi"] - r1["lo"] < 0.5


def test_sample_size():
    from abdecision.power import sample_size_per_group

    n = sample_size_per_group(0.05, 0.01)
    assert 8100 <= n <= 8200
    assert sample_size_per_group(0.05, 0.005) > 3.5 * n
