import polars as pl


def test_parquet_keeps_codes_as_text(csv_path, tmp_path):
    from retailpipe.ingest import csv_to_parquet

    df = csv_to_parquet(csv_path, tmp_path / "raw.parquet")
    back = pl.read_parquet(tmp_path / "raw.parquet")
    assert back.schema["Invoice"] == pl.Utf8
    assert back.schema["StockCode"] == pl.Utf8
    assert back.schema["customer_id"] == pl.Int64
    assert back.schema["InvoiceDate"] == pl.Datetime("us") or back.schema["InvoiceDate"].is_temporal()
    assert back.height == df.height
    assert back["Invoice"].str.starts_with("C").any()


def test_clean_rules(csv_path, tmp_path):
    from retailpipe.clean import clean_sales
    from retailpipe.ingest import csv_to_parquet

    csv_to_parquet(csv_path, tmp_path / "raw.parquet")
    lf = clean_sales(pl.scan_parquet(tmp_path / "raw.parquet"))
    assert isinstance(lf, pl.LazyFrame)
    df = lf.collect()
    assert not df["Invoice"].str.starts_with("C").any()
    assert (df["Quantity"] > 0).all() and (df["Price"] > 0).all()
    assert df["StockCode"].str.contains(r"^\d{5}").all()
    assert df.height == df.unique().height
    assert "revenue" in df.columns


def test_validation_catches_problems():
    from retailpipe.validate import check_sales

    ok = pl.DataFrame({"Invoice": ["1", "2"], "StockCode": ["10001", "10002"],
                       "InvoiceDate": ["2010-01-01", "2010-01-02"], "Quantity": [1, 2], "Price": [2.0, 3.0],
                       "revenue": [2.0, 6.0]})
    assert check_sales(ok) == []
    bad = pl.concat([ok, ok.head(1)]).with_columns(
        pl.when(pl.int_range(pl.len()) == 1).then(pl.lit("C2")).otherwise(pl.col("Invoice")).alias("Invoice"))
    problems = " ".join(check_sales(bad))
    assert "cancellation" in problems and "duplicat" in problems
    wrong = ok.with_columns(revenue=pl.lit(1.0))
    assert any("revenue" in p for p in check_sales(wrong))
