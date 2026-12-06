import numpy as np
import pandas as pd


def test_features_use_only_the_past():
    from loadcast.features import make_features

    idx = pd.date_range("2014-01-01", periods=24 * 10, freq="h")
    s = pd.Series(np.arange(len(idx), dtype=float), index=idx)
    f = make_features(s)
    assert {"hour", "dow", "lag_48", "lag_168", "y"} <= set(f.columns)
    assert f.index[0] == idx[168]
    assert (f["y"] - f["lag_48"] == 48).all()
    assert (f["y"] - f["lag_168"] == 168).all()


def test_rolling_origins_are_complete_days():
    from loadcast.evaluate import mae, rolling_origin_days

    idx = pd.date_range("2014-01-01", periods=24 * 5 + 7, freq="h")
    days = rolling_origin_days(idx, 3)
    assert days == [pd.Timestamp("2014-01-03"), pd.Timestamp("2014-01-04"), pd.Timestamp("2014-01-05")]
    assert mae([1, 2, 3], [2, 2, 5]) == 1.0


def test_backtest_beats_seasonal_naive(raw_path, tmp_path):
    import json

    from loadcast.pipeline import run

    m = run(raw_path, tmp_path, client="MT_001", n_folds=7)
    assert json.loads((tmp_path / "metrics.json").read_text()) == m
    assert m["mae_model"] < m["mae_snaive"]
    bt = pd.read_csv(tmp_path / "backtest.csv")
    assert len(bt) == 7 * 24
    assert {"time", "y", "model", "snaive"} <= set(bt.columns)
