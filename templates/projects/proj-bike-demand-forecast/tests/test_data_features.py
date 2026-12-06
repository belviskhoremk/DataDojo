import pandas as pd

from bikecast.features import make_features
from bikecast.split import time_split


def test_load_daily_types_and_order(daily):
    assert len(daily) == 731
    assert pd.api.types.is_datetime64_any_dtype(daily["dteday"])
    assert daily["dteday"].is_monotonic_increasing
    assert abs(daily["temp_c"].max() - 41 * daily["temp"].max()) < 1e-9


def test_features_use_only_the_past(daily):
    f = make_features(daily)
    assert {"lag1", "lag7", "roll7"} <= set(f.columns)
    assert f[["lag1", "lag7", "roll7"]].notna().all().all()
    by_date = daily.set_index("dteday")["cnt"]
    row = f.iloc[10]
    day = row["dteday"]
    assert row["lag1"] == by_date[day - pd.Timedelta(days=1)]
    assert row["lag7"] == by_date[day - pd.Timedelta(days=7)]
    past = by_date[day - pd.Timedelta(days=7): day - pd.Timedelta(days=1)]
    assert abs(row["roll7"] - past.mean()) < 1e-9, "roll7 must exclude the current day"


def test_no_target_leakage_in_features(daily):
    from bikecast.models import FEATURES

    assert FEATURES, "Define the model features in models.FEATURES"
    assert not {"cnt", "casual", "registered", "instant"} & set(FEATURES)


def test_time_split_has_no_overlap(daily):
    train, test = time_split(make_features(daily), "2012-07-01")
    assert train["dteday"].max() < pd.Timestamp("2012-07-01") <= test["dteday"].min()
    assert len(train) + len(test) == len(make_features(daily))
