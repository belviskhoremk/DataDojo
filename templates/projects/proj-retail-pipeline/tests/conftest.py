from pathlib import Path

import pytest


@pytest.fixture
def csv_path() -> Path:
    return Path(__file__).parent / "fixtures" / "online_retail_sample.csv"
