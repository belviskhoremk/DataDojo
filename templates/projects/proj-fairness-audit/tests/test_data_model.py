def test_load_train_and_test_formats(raw_dir):
    from audit.data import COLUMNS, load_adult

    tr, te = load_adult(raw_dir / "adult.data"), load_adult(raw_dir / "adult.test")
    assert len(tr) == 1500 and len(te) == 800
    assert list(tr.columns[: len(COLUMNS)]) == COLUMNS
    assert set(te["income"]) == {">50K", "<=50K"}, "strip the trailing dot in adult.test"
    assert tr["workclass"].isna().any(), "`?` must become missing"
    assert tr["sex"].isin(["Male", "Female"]).all(), "strip spaces"
    assert tr["y"].between(0, 1).all() and 0.05 < tr["y"].mean() < 0.6


def test_model_does_not_use_protected_attributes(raw_dir):
    from sklearn.pipeline import Pipeline

    from audit.data import load_adult
    from audit.model import build_model

    tr = load_adult(raw_dir / "adult.data")
    m = build_model().fit(tr, tr["y"])
    assert isinstance(m, Pipeline)
    names = " ".join(m[0].get_feature_names_out())
    assert "sex" not in names and "race" not in names
