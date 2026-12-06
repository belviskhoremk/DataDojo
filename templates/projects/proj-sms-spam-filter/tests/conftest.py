from pathlib import Path

import pytest

FIXTURE = Path(__file__).parent / "fixtures" / "SMSSpamCollection"


@pytest.fixture
def raw_path() -> Path:
    return FIXTURE
