import json

import pandas as pd


def test_cohort_retention_tiny_case():
    from retailretention.cohorts import cohort_retention

    s = pd.DataFrame({
        "customer_id": pd.array([1, 1, 2, 3, 3], dtype="Int64"),
        "InvoiceDate": pd.to_datetime(["2024-01-05", "2024-03-02", "2024-01-20", "2024-02-01", "2024-03-15"]),
    })
    r = cohort_retention(s)
    assert list(r.index) == ["2024-01", "2024-02"]
    assert r.loc["2024-01", 0] == 1.0
    assert r.loc["2024-01", 1] == 0.0
    assert r.loc["2024-01", 2] == 0.5
    assert r.loc["2024-02", 1] == 1.0


def test_cohort_values_on_fixture(sales):
    from retailretention.cohorts import cohort_retention

    r = cohort_retention(sales)
    assert (r[0] == 1.0).all()
    vals = r.to_numpy().ravel()
    vals = vals[~pd.isna(vals)]
    assert ((vals >= 0) & (vals <= 1)).all()


def test_pipeline_outputs(raw_dir, tmp_path):
    from retailretention.pipeline import run

    m = run(raw_dir, tmp_path)
    assert json.loads((tmp_path / "metrics.json").read_text()) == m
    assert m["customers"] == 80
    assert 0.2 < m["top20_share"] <= 1
    assert m["rows_raw"] - m["rows_clean"] == sum(m["removed"].values())
    assert (tmp_path / "rfm.csv").exists() and (tmp_path / "retention.csv").exists()
    assert (tmp_path / "figures" / "retention.png").stat().st_size > 5_000
