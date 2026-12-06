import json

import pandas as pd


def test_pipeline_beats_naive_baselines(raw_dir, tmp_path):
    from bikecast.pipeline import run

    metrics = run(raw_dir, tmp_path, test_start="2012-07-01")
    saved = json.loads((tmp_path / "metrics.json").read_text())
    assert saved == metrics
    assert metrics["mae_model"] < metrics["mae_naive1"]
    assert metrics["mae_model"] < metrics["mae_naive7"]
    assert metrics["n_test"] == 184

    preds = pd.read_csv(tmp_path / "predictions.csv")
    assert {"dteday", "cnt", "pred"} <= set(preds.columns)
    assert len(preds) == metrics["n_test"]
    assert (tmp_path / "figures" / "forecast.png").stat().st_size > 5_000


def test_scaling_is_inside_the_pipeline(daily):
    from sklearn.pipeline import Pipeline

    from bikecast.features import make_features
    from bikecast.models import fit_model
    from bikecast.split import time_split

    train, _ = time_split(make_features(daily), "2012-07-01")
    model = fit_model(train)
    assert isinstance(model, Pipeline)
    assert len(model.steps) >= 2, "Put preprocessing (for example scaling) inside the pipeline"
