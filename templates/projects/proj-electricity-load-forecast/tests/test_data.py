import pandas as pd


def test_read_load_parses_decimal_commas(raw_path):
    from loadcast.data import read_load

    df = read_load(raw_path)
    assert list(df.columns) == ["MT_001", "MT_002", "MT_003"]
    assert isinstance(df.index, pd.DatetimeIndex)
    assert df.index[0] == pd.Timestamp("2014-01-06 00:15")
    assert df.dtypes.eq(float).all()
    assert list(read_load(raw_path, ["MT_002"]).columns) == ["MT_002"]


def test_hourly_energy_uses_interval_end_stamps():
    from loadcast.data import to_hourly_kwh

    idx = pd.date_range("2014-01-01 00:15", periods=8, freq="15min")
    load = pd.DataFrame({"MT_X": [4.0, 4.0, 4.0, 8.0, 0.0, 0.0, 0.0, 4.0]}, index=idx)
    h = to_hourly_kwh(load)
    assert list(h.index) == [pd.Timestamp("2014-01-01 00:00"), pd.Timestamp("2014-01-01 01:00")]
    assert h["MT_X"].tolist() == [5.0, 1.0]
