from pathlib import Path

import pytest

RAW = Path(__file__).parent / "fixtures" / "raw"


@pytest.fixture
def raw_dir() -> Path:
    return RAW


@pytest.fixture
def heart():
    from heartrisk.data import load_cleveland

    return load_cleveland(RAW / "processed.cleveland.data")
