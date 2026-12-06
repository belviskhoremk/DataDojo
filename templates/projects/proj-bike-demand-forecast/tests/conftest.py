from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture
def raw_dir() -> Path:
    return FIXTURES / "raw"


@pytest.fixture
def daily(raw_dir):
    from bikecast.data import load_daily

    return load_daily(raw_dir / "day.csv")
