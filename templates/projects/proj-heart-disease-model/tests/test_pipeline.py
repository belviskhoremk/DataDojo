import json


def test_pipeline_outputs_and_quality(raw_dir, tmp_path):
    from heartrisk.pipeline import run

    m = run(raw_dir, tmp_path, seed=42)
    assert json.loads((tmp_path / "metrics.json").read_text()) == m
    assert m["n_test"] == 76 and m["n_train"] == 227
    assert 0.8 < m["cv_auc_mean"] < 0.97
    assert m["cv_auc_sd"] > 0
    assert m["test_brier"] < m["baseline_brier"], "the model must beat predicting the prevalence"
    for f in ["roc.png", "calibration.png"]:
        assert (tmp_path / "figures" / f).stat().st_size > 5_000
    coefs = (tmp_path / "coefficients.csv").read_text().splitlines()
    assert coefs[0] == "feature,coef" and len(coefs) > 14
