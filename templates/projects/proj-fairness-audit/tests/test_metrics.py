import numpy as np


def test_group_metrics_by_hand():
    from audit.metrics import group_metrics, impact_ratio

    y = [1, 1, 0, 0, 1, 0, 0, 0]
    p = [1, 0, 1, 0, 1, 1, 0, 0]
    g = ["a", "a", "a", "a", "b", "b", "b", "b"]
    r = group_metrics(y, p, g)
    assert list(r.index) == ["a", "b"]
    assert r.loc["a", "tpr"] == 0.5 and r.loc["a", "fpr"] == 0.5 and r.loc["a", "ppv"] == 0.5
    assert r.loc["b", "base_rate"] == 0.25 and r.loc["b", "selection_rate"] == 0.5
    assert np.isclose(r.loc["b", "fpr"], 1 / 3)
    assert impact_ratio(r) == 1.0


def test_bootstrap_interval_contains_estimate():
    from audit.metrics import bootstrap_gap, group_metrics

    rng = np.random.default_rng(1)
    y = rng.integers(0, 2, 400)
    p = np.where(rng.random(400) < 0.8, y, 1 - y)
    g = np.where(rng.random(400) < 0.5, "a", "b")
    lo, hi = bootstrap_gap(y, p, g, "tpr", "a", "b", n_boot=200, seed=0)
    r = group_metrics(y, p, g)
    gap = r.loc["a", "tpr"] - r.loc["b", "tpr"]
    assert lo < gap < hi and hi - lo < 0.3


def test_run(raw_dir, tmp_path):
    import json

    from audit.pipeline import run

    s = run(raw_dir, tmp_path)
    assert json.loads((tmp_path / "summary.json").read_text()) == s
    assert s["accuracy"] > 0.7
    assert 0 < s["impact_ratio_sex"] <= 1
    lo, hi = s["tpr_gap_sex_ci"]
    assert lo <= s["tpr_gap_sex"] <= hi
    assert (tmp_path / "group_metrics_race.csv").exists()
