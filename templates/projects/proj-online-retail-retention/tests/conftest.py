from pathlib import Path

import pytest

RAW = Path(__file__).parent / "fixtures" / "raw"


@pytest.fixture
def raw_dir() -> Path:
    return RAW


@pytest.fixture
def tx():
    from retailretention.data import load_transactions

    return load_transactions(RAW / "online_retail_II.csv")


@pytest.fixture
def sales(tx):
    from retailretention.clean import clean_sales

    return clean_sales(tx)[0]
