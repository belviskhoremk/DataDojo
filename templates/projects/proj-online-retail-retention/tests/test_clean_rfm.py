import pandas as pd


def test_load_types(tx):
    assert "customer_id" in tx.columns and "Customer ID" not in tx.columns
    assert pd.api.types.is_datetime64_any_dtype(tx["InvoiceDate"])
    assert str(tx["customer_id"].dtype) == "Int64"
    assert tx["Invoice"].map(type).eq(str).all()


def test_clean_rules_and_counts(tx):
    from retailretention.clean import clean_sales

    sales, removed = clean_sales(tx)
    assert list(removed) == ["no_customer", "cancelled", "non_positive_quantity", "non_positive_price"]
    assert sum(removed.values()) == len(tx) - len(sales)
    assert removed["no_customer"] == int(tx["customer_id"].isna().sum())
    assert sales["customer_id"].notna().all()
    assert not sales["Invoice"].str.startswith("C").any()
    assert (sales["Quantity"] > 0).all() and (sales["Price"] > 0).all()
    assert ((sales["Quantity"] * sales["Price"] - sales["revenue"]).abs() < 1e-9).all()


def test_rfm_invariants(sales):
    from retailretention.rfm import rfm_table

    snapshot = sales["InvoiceDate"].max().normalize() + pd.Timedelta(days=1)
    rfm = rfm_table(sales, snapshot)
    assert list(rfm.columns) == ["customer_id", "recency", "frequency", "monetary"]
    assert rfm["customer_id"].is_unique and len(rfm) == sales["customer_id"].nunique()
    assert (rfm["recency"] >= 0).all() and (rfm["frequency"] >= 1).all()
    assert abs(rfm["monetary"].sum() - sales["revenue"].sum()) < 1e-6


def test_rfm_on_a_tiny_case():
    from retailretention.rfm import rfm_table

    s = pd.DataFrame({
        "customer_id": pd.array([1, 1, 2], dtype="Int64"),
        "Invoice": ["a", "b", "c"],
        "InvoiceDate": pd.to_datetime(["2024-01-01", "2024-01-10", "2024-01-05"]),
        "revenue": [10.0, 5.0, 7.0],
    })
    r = rfm_table(s, pd.Timestamp("2024-01-11")).set_index("customer_id")
    assert r.loc[1, "recency"] == 1 and r.loc[1, "frequency"] == 2 and r.loc[1, "monetary"] == 15.0
    assert r.loc[2, "recency"] == 6
