import numpy as np
import pandas as pd


def test_load_cleveland(heart):
    assert heart.shape == (303, 14)
    assert "num" not in heart.columns, "drop `num`: it is the source of the target"
    assert set(heart["disease"].unique()) == {0, 1}
    assert heart["ca"].isna().sum() == 4 and heart["thal"].isna().sum() == 2
    assert abs(heart["disease"].mean() - 139 / 303) < 1e-9


def test_feature_lists_cover_all_columns(heart):
    from heartrisk.model import CATEGORICAL, NUMERIC

    assert set(CATEGORICAL) | set(NUMERIC) == set(heart.columns) - {"disease"}
    assert not set(CATEGORICAL) & set(NUMERIC)
    assert {"cp", "thal"} <= set(CATEGORICAL)


def test_preprocessing_lives_in_the_pipeline():
    from sklearn.compose import ColumnTransformer
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import Pipeline

    from heartrisk.model import build_model

    m = build_model()
    assert isinstance(m, Pipeline)
    assert isinstance(m.steps[0][1], ColumnTransformer)
    assert isinstance(m.steps[-1][1], LogisticRegression)


def test_calibration_table():
    from heartrisk.evaluate import calibration_table

    rng = np.random.default_rng(0)
    p = rng.random(500)
    y = (rng.random(500) < p).astype(int)
    t = calibration_table(y, p, bins=5)
    assert list(t.columns) == ["bin", "n", "mean_pred", "observed"]
    assert t["n"].sum() == 500 and len(t) == 5
    assert (t["mean_pred"] - t["observed"]).abs().max() < 0.12
    assert t["mean_pred"].is_monotonic_increasing
