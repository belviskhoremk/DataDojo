import pandas as pd


def test_kpis_match_pandas(csv_path, tmp_path):
    from retailpipe.pipeline import run

    out = run(csv_path, tmp_path)
    kpis = pd.read_csv(tmp_path / "monthly_kpis.csv")
    assert out["months"] == len(kpis) and out["rows_clean"] < out["rows_raw"]
    raw = pd.read_csv(csv_path, dtype={"Invoice": str, "StockCode": str}, parse_dates=["InvoiceDate"])
    s = raw[~raw["Invoice"].str.startswith("C") & (raw["Quantity"] > 0) & (raw["Price"] > 0)
            & raw["StockCode"].str.match(r"^\d{5}")].drop_duplicates()
    s = s.assign(revenue=s["Quantity"] * s["Price"], month=s["InvoiceDate"].dt.strftime("%Y-%m"))
    exp = s.groupby("month").agg(revenue=("revenue", "sum"), orders=("Invoice", "nunique"),
                                 customers=("Customer ID", "nunique")).reset_index()
    assert list(kpis["month"]) == list(exp["month"])
    assert (kpis["revenue"] - exp["revenue"]).abs().max() < 1e-6
    assert list(kpis["orders"]) == list(exp["orders"])
    assert list(kpis["customers"]) == list(exp["customers"])
