from pathlib import Path

import pytest


@pytest.fixture
def raw_dir() -> Path:
    return Path(__file__).parent / "fixtures"
