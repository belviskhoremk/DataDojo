import numpy as np


def test_pipeline_has_vectoriser_inside():
    from sklearn.pipeline import Pipeline

    from spamfilter.model import build_pipeline

    p = build_pipeline()
    assert isinstance(p, Pipeline)
    assert type(p.steps[0][1]).__name__ == "TfidfVectorizer"


def test_error_counts_and_threshold():
    from spamfilter.model import choose_threshold, error_counts

    y = np.array([0, 0, 0, 1, 1, 1])
    proba = np.array([0.1, 0.4, 0.62, 0.55, 0.8, 0.95])
    assert error_counts(y, proba, 0.5) == {"false_blocks": 1, "missed_spam": 0, "caught_spam": 3, "kept_ham": 2}
    assert choose_threshold(y, proba) == 0.65
    assert choose_threshold(y, proba, max_false_blocks=1) == 0.45
    assert choose_threshold(np.array([0]), np.array([0.99])) == 1.0


def test_run_writes_honest_metrics(raw_path, tmp_path):
    import json

    from spamfilter.pipeline import run

    m = run(raw_path, tmp_path)
    assert json.loads((tmp_path / "metrics.json").read_text()) == m
    assert m["n_train"] + m["n_val"] + m["n_test"] <= 1500
    assert m["recall"] > 0.6
    assert m["false_blocks"] <= 2
    feats = (tmp_path / "top_features.csv").read_text()
    assert "num" in feats
