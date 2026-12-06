from pathlib import Path

import pytest


@pytest.fixture
def raw_path() -> Path:
    return Path(__file__).parent / "fixtures" / "LD_sample.txt"
